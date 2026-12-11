#!/usr/bin/env python3
"""Local Bridge: nối Flask (WMS) với Arduino qua USB Serial trên chính laptop có mô hình đèn.

Luồng:  Web/Flask (ltp_session trên máy chủ) -> agent đọc /api/ltp/bridge/desired mỗi giây
        -> dịch thành lệnh JSON từng dòng gửi Arduino (BEGIN/PICK/OFF/CLEAR, xem arduino/den_ke/den_ke.ino)
        <- Arduino gửi PICK_CONFIRMED khi bấm nút -> agent POST /api/ltp/bridge/event về máy chủ
        -> web tự cập nhật WAITING -> PICKED (poll /api/ltp/status).

Chạy trên Render/PythonAnywhere cũng được vì agent chủ động gọi ra URL máy chủ
(kèm X-Bridge-Token) — máy chủ không cần chạm tới USB. Cấu hình: config.json cạnh file này
(xem config.example.json), hoặc biến môi trường / tham số dòng lệnh. Cần: pip install pyserial.
"""
import argparse, json, os, platform, sys, time, urllib.error, urllib.request

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")   # bảng điều khiển Windows mặc định cp1252 không in được tiếng Việt
except Exception:
    pass

def log(msg):
    print("[bridge] " + str(msg), flush=True)

def load_config(path=None):
    here = os.path.dirname(os.path.abspath(__file__))
    path = path or os.path.join(here, "config.json")
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}

class WmsClient:
    """HTTP khách của backend Light-to-Pick (chỉ stdlib, không cần requests)."""
    def __init__(self, base_url, token, timeout=5):
        self.base = str(base_url).rstrip("/")
        self.token = token or ""
        self.timeout = timeout

    def _req(self, method, path, body=None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(self.base + path, data=data, method=method, headers={
            "Content-Type": "application/json", "X-Bridge-Token": self.token})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                return json.loads(r.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as e:
            detail = ""
            try:
                detail = (json.loads(e.read().decode("utf-8") or "{}") or {}).get("error", "")
            except Exception:
                pass
            raise RuntimeError("%s %s -> HTTP %s %s" % (method, path, e.code, detail)).strip()
        except (urllib.error.URLError, OSError, ValueError) as e:
            raise RuntimeError("%s %s lỗi kết nối: %s" % (method, path, e))

    def heartbeat(self, arduino_connected, port):
        return self._req("POST", "/api/ltp/bridge/heartbeat", {
            "arduino_connected": bool(arduino_connected), "port": port or "",
            "bridge_id": platform.node() or "laptop"})

    def desired(self):
        return self._req("GET", "/api/ltp/bridge/desired")

    def event(self, payload):
        return self._req("POST", "/api/ltp/bridge/event", payload)

def pick_port(ports):
    """Chọn cổng COM giống Arduino nhất từ danh sách pyserial (device/vid/description)."""
    best, best_score = None, 0
    for p in ports or []:
        desc = (getattr(p, "description", "") or "").upper()
        vid = getattr(p, "vid", None)
        score = 0
        if vid == 0x2341: score = max(score, 100)        # Arduino SA
        elif "ARDUINO" in desc: score = max(score, 90)
        elif vid == 0x1A86 or "CH340" in desc or "CH341" in desc: score = max(score, 80)
        elif vid == 0x10C4 or "CP210" in desc: score = max(score, 60)
        elif vid == 0x0403 or "FTDI" in desc: score = max(score, 50)
        elif "USB-SERIAL" in desc or "USB SERIAL" in desc: score = max(score, 40)
        if score > best_score:
            best, best_score = getattr(p, "device", None), score
    return best

class Bridge:
    def __init__(self, client, port=None, baud=9600, poll=1.0, heartbeat_every=3.0, serial_factory=None):
        self.client = client
        self.port = port
        self.baud = baud
        self.poll = poll
        self.heartbeat_every = heartbeat_every
        self.serial_factory = serial_factory   # tiêm vào khi test (mặc định dùng pyserial)
        self.ser = None
        self.port_used = None
        self.arduino_ready = False
        self.sent = {}          # led_id -> (sku, quantity) đang ra lệnh bật
        self.sent_session = None
        self.last_desired = None
        self._last_heartbeat = 0.0
        self._next_connect_at = 0.0
        self._last_error = ""

    # ----- Serial -----
    def _open_serial(self):
        if self.serial_factory is not None:
            return self.serial_factory(self.port, self.baud)
        try:
            import serial
            from serial.tools import list_ports
        except ImportError:
            raise RuntimeError("thiếu pyserial — chạy: python -m pip install -r local_bridge/requirements.txt")
        port = self.port or pick_port(list_ports.comports())
        if not port:
            raise RuntimeError("không thấy cổng COM nào giống Arduino (cắm cáp USB chưa? xem config/--port)")
        return serial.Serial(port, self.baud, timeout=0.3)

    def _connect(self):
        try:
            self.ser = self._open_serial()
        except Exception as e:
            self.ser = None
            self._next_connect_at = time.monotonic() + 3
            self._say_error("Arduino: " + str(e))
            return
        self.port_used = self.port or getattr(self.ser, "port", "?")
        self.arduino_ready = False
        self.sent, self.sent_session = {}, None
        self._last_error = ""
        log("Đã mở cổng %s @ %s baud — chờ READY từ Arduino" % (self.port_used, self.baud))
        self.heartbeat(force=True)

    def _close(self, why=""):
        try:
            if self.ser is not None:
                self.ser.close()
        except Exception:
            pass
        self.ser, self.arduino_ready = None, False
        self.sent, self.sent_session = {}, None
        self._next_connect_at = time.monotonic() + 2
        if why:
            log("Mất kết nối Arduino (%s) — sẽ tự nối lại và đồng bộ đèn" % why)

    def send(self, obj):
        if self.ser is None:
            return
        line = obj if isinstance(obj, str) else json.dumps(obj, separators=(",", ":"), ensure_ascii=False)
        try:
            self.ser.write((line + "\n").encode("utf-8"))
        except Exception as e:
            self._close(str(e))

    def _read_lines(self):
        if self.ser is None:
            return
        while True:   # xả hết các dòng đang chờ (readline rỗng = hết, timeout 0.3s của pyserial)
            try:
                raw = self.ser.readline()
            except Exception as e:
                self._close(str(e))
                return
            if not raw:
                return
            if isinstance(raw, bytes):
                raw = raw.decode("utf-8", "replace")
            for line in str(raw).splitlines():
                self._handle_line(line.strip())

    # ----- Arduino -> Bridge -----
    def _handle_line(self, line):
        if not line:
            return
        if not line.startswith("{"):
            if line == "READY":
                self.arduino_ready = True
            else:
                log("Arduino: " + line)
            return
        try:
            obj = json.loads(line)
        except ValueError:
            log("Arduino gửi dòng không phải JSON, bỏ qua: " + line[:120])
            return
        ev = obj.get("event")
        if ev == "READY":
            self.arduino_ready = True
            log("Arduino sẵn sàng: %s LED, firmware %s" % (obj.get("led_count"), obj.get("firmware")))
            self.sent, self.sent_session = {}, None   # buộc đồng bộ lại toàn bộ đèn ở vòng desired tới
            self.send({"command": "SYNC"})
            self.heartbeat(force=True)
        elif ev == "PICK_CONFIRMED":
            payload = dict(obj)
            if not payload.get("order_id") and self.last_desired:
                payload["order_id"] = self.last_desired.get("order_id")
            if not payload.get("session_id") and self.last_desired:
                payload["session_id"] = self.last_desired.get("session_id")
            try:
                r = self.client.event(payload)
                log("PICK_CONFIRMED %s LED%s đơn %s -> máy chủ: accepted=%s (%s)" % (
                    payload.get("sku"), payload.get("led_id"), payload.get("order_id"),
                    r.get("accepted"), r.get("reason")))
            except Exception as e:
                log("Gửi xác nhận về máy chủ lỗi: %s (sẽ đồng bộ lại trạng thái đèn)" % e)
            # Dù được nhận hay bị từ chối (trùng/sai đơn) cũng đồng bộ lại từ desired của máy chủ:
            self.sent, self.sent_session = {}, None
        elif ev == "STATE":
            log("Arduino STATE: phiên %s, %d LED có trạng thái" % (obj.get("order_id") or "-",
                                                                  len(obj.get("leds") or [])))
        elif ev == "ERROR":
            log("Arduino ERROR: " + str(obj.get("error")))

    # ----- Bridge -> Arduino (dịch desired của máy chủ) -----
    def send_desired(self, desired):
        cmd = (desired or {}).get("command")
        sess = (desired or {}).get("session_id")
        if cmd != "START_PICKING" or not sess:
            if self.sent_session is not None or self.sent:
                self.send({"command": "CLEAR"})
                self.sent, self.sent_session = {}, None
            return
        changed = False
        if sess != self.sent_session:
            self.send({"command": "BEGIN", "session_id": sess, "order_id": desired.get("order_id")})
            self.sent, self.sent_session = {}, sess
            changed = True
        wanted = {it["led_id"]: (it.get("sku", ""), int(it.get("quantity") or 1))
                  for it in (desired.get("items") or []) if it.get("state") == "ON" and it.get("led_id")}
        for led in sorted(set(self.sent) - set(wanted)):
            self.send({"command": "OFF", "led_id": led})
            del self.sent[led]
            changed = True
        for led in sorted(wanted):
            if self.sent.get(led) != wanted[led]:
                sku, qty = wanted[led]
                self.send({"command": "PICK", "session_id": sess, "order_id": desired.get("order_id"),
                           "led_id": led, "sku": sku, "quantity": qty})
                self.sent[led] = wanted[led]
                changed = True
        if changed:
            self.send({"command": "COMMIT"})

    # ----- Vòng lặp -----
    def heartbeat(self, force=False):
        now = time.monotonic()
        if not force and now - self._last_heartbeat < self.heartbeat_every:
            return
        self._last_heartbeat = now
        try:
            self.client.heartbeat(bool(self.ser is not None and self.arduino_ready), self.port_used or self.port or "")
        except Exception as e:
            self._say_error("Máy chủ: " + str(e))

    def _say_error(self, msg):
        if msg != self._last_error:
            self._last_error = msg
            log("Lỗi: " + msg)

    def step(self):
        """Một vòng lặp (đọc Arduino -> heartbeat -> lấy desired -> ra đèn). Test gọi trực tiếp được."""
        if self.ser is None and time.monotonic() >= self._next_connect_at:
            self._connect()
        if self.ser is not None:
            self._read_lines()
        self.heartbeat()
        try:
            desired = self.client.desired()
        except Exception as e:
            self._say_error("Máy chủ: " + str(e))
            return
        self._last_error = ""
        self.last_desired = desired
        if self.ser is not None:
            self.send_desired(desired)

    def run(self):
        log("Bridge chạy. Đang kết nối… (Ctrl+C để dừng)")
        try:
            while True:
                self.step()
                time.sleep(self.poll)
        except KeyboardInterrupt:
            log("Đã dừng bridge.")
            self._close()

def main(argv=None):
    cfg = load_config()
    p = argparse.ArgumentParser(description="Local Bridge: WMS <-> Arduino (USB Serial)")
    p.add_argument("--config", default=None, help="file config JSON (mặc định config.json cạnh agent.py)")
    p.add_argument("--wms-url", default=os.environ.get("WMS_URL") or cfg.get("wms_url") or "http://localhost:5000")
    p.add_argument("--token", default=os.environ.get("BRIDGE_TOKEN") or cfg.get("bridge_token") or "",
                   help="khớp LTP_BRIDGE_TOKEN trên máy chủ")
    p.add_argument("--port", default=os.environ.get("ARDUINO_PORT") or cfg.get("arduino_port") or None,
                   help="cổng COM của Arduino (để trống = tự dò)")
    p.add_argument("--baud", type=int, default=int(cfg.get("baud") or 9600))
    p.add_argument("--poll", type=float, default=float(cfg.get("poll_seconds") or 1.0))
    a = p.parse_args(argv)
    if os.path.exists(a.config or ""):
        cfg = load_config(a.config)
        a.wms_url = os.environ.get("WMS_URL") or cfg.get("wms_url") or a.wms_url
        a.token = os.environ.get("BRIDGE_TOKEN") or cfg.get("bridge_token") or a.token
        a.port = os.environ.get("ARDUINO_PORT") or cfg.get("arduino_port") or a.port
    if not a.token:
        p.error("chưa có bridge token: đặt BRIDGE_TOKEN, hoặc \"bridge_token\" trong config.json (trùng LTP_BRIDGE_TOKEN trên máy chủ)")
    log("WMS=%s  COM=%s (tự dò nếu trống)  baud=%s" % (a.wms_url, a.port or "auto", a.baud))
    Bridge(WmsClient(a.wms_url, a.token), port=a.port, baud=a.baud, poll=a.poll).run()
    return 0

if __name__ == "__main__":
    sys.exit(main())
