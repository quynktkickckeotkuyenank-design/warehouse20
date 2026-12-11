"""Kiểm thử Light-to-Pick: mapping, máy trạng thái phiên (chống trùng/sai đơn) và Local Bridge."""
import importlib.util, json, os, sys, unittest
from types import SimpleNamespace

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import light_to_pick as ltp

ORDER = {"c": "DH001", "st": "Đã xác nhận", "it": {"HK001": 2, "HK027": 3, "HK016": 1}}

class FakeSerial:
    """Giả lập cổng Serial ở tầng test (không nằm trong code bridge): hàng chờ dòng Arduino gửi về."""
    def __init__(self):
        self.written, self.inbox, self.port, self.closed = [], [], "COM99", False
    def write(self, data):
        self.written.append(data.decode("utf-8"))
    def readline(self):
        return (self.inbox.pop(0).encode("utf-8") + b"\n") if self.inbox else b""
    def close(self):
        self.closed = True
    def sent_jsons(self):
        return [json.loads(x) for x in self.written if x.strip().startswith("{")]

class FakeClient:
    def __init__(self, desired):
        self.desired_data, self.events, self.heartbeats = desired, [], []
    def heartbeat(self, arduino_connected, port):
        self.heartbeats.append((arduino_connected, port))
        return {"ok": True}
    def desired(self):
        return self.desired_data
    def event(self, payload):
        self.events.append(payload)
        for it in self.desired_data.get("items", []):   # máy chủ đã ghi PICKED -> desired tắt LED đó
            if it.get("led_id") == payload.get("led_id"):
                it["state"] = "OFF"
        return {"ok": True, "accepted": True, "reason": "picked"}

def load_agent():
    spec = importlib.util.spec_from_file_location("ltp_agent", os.path.join(ROOT, "local_bridge", "agent.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

class MappingTests(unittest.TestCase):
    def test_20_positions_in_order(self):
        rows = ltp.mapping_rows()
        self.assertEqual(len(rows), 20)
        self.assertEqual([r["led_id"] for r in rows], list(range(1, 21)))
        self.assertEqual(rows[0]["sku"], "HK001")
        self.assertEqual(rows[19]["sku"], "HK020")
        self.assertEqual(rows[0]["button_id"], 1)
        self.assertEqual(rows[6]["led_address"], "LED07")
        self.assertEqual(rows[6]["arduino_address"], "WS2811#6")

    def test_unmapped_sku_has_no_led_but_stays_virtual(self):
        self.assertIsNone(ltp.led_for_sku("HK021"))   # SKU thứ 21 của WMS: không nằm trên mô hình 20 ô
        self.assertIsNone(ltp.led_for_sku("HK999"))
        self.assertEqual(ltp.led_for_sku("HK016")["led_id"], 16)

class SessionTests(unittest.TestCase):
    def session(self):
        return ltp.build_session(dict(ORDER, it=dict(ORDER["it"])), "admin", now=1000.0, session_id="s1")

    def test_build_mixed_mapped_and_virtual(self):
        s = self.session()
        by = {i["sku"]: i for i in s["items"]}
        self.assertEqual(by["HK001"]["led_id"], 1)
        self.assertEqual(by["HK001"]["quantity"], 2)
        self.assertFalse(by["HK027"]["mapped"])
        self.assertIsNone(by["HK027"]["led_id"])
        self.assertEqual(ltp.progress(s), {"picked": 0, "total": 3, "mapped_total": 2,
                                           "mapped_picked": 0, "virtual_total": 1})

    def test_build_empty_order_rejected(self):
        with self.assertRaises(ValueError):
            ltp.build_session({"c": "DHX", "it": {}}, "admin")

    def test_physical_pick_then_duplicate_rejected(self):
        s = self.session()
        ok, reason, item = ltp.apply_pick(s, sku="HK001", led_id=1, order_id="DH001", session_id="s1", now=1010.0)
        self.assertTrue(ok)
        self.assertEqual(item["picked_at"], 1010.0)
        ok2, reason2, _ = ltp.apply_pick(s, sku="HK001", led_id=1, order_id="DH001", session_id="s1", now=1020.0)
        self.assertFalse(ok2)
        self.assertEqual(reason2, "already_picked")
        self.assertEqual(item["picked_at"], 1010.0)   # không bị ghi đè
        
    def test_stale_order_and_led_mismatch_rejected(self):
        s = self.session()
        self.assertEqual(ltp.apply_pick(s, sku="HK016", led_id=16, order_id="DH999", session_id="s1")[1], "stale_order")
        self.assertEqual(ltp.apply_pick(s, sku="HK016", led_id=1, order_id="DH001", session_id="s1")[1], "led_mismatch")
        self.assertEqual(ltp.apply_pick(s, sku="HK001", led_id=1, order_id="DH001", session_id="sCu")[1], "stale_session")
        self.assertEqual(s["items"][0]["status"], "WAITING")   # chưa món nào bị đổi oan

    def test_completion_and_desired_leds(self):
        s = self.session()
        d = ltp.desired_leds(s)
        self.assertEqual(d["command"], "START_PICKING")
        self.assertEqual({i["led_id"]: i["state"] for i in d["items"]}, {1: "ON", 16: "ON"})
        ltp.apply_pick(s, sku="HK001", led_id=1, order_id="DH001", session_id="s1", now=1010.0)
        ltp.apply_pick(s, sku="HK027", source="web", by="admin", now=1020.0)   # SKU ảo xác nhận trên web
        self.assertEqual({i["led_id"]: i["state"] for i in ltp.desired_leds(s)["items"]}, {1: "OFF", 16: "ON"})
        ltp.apply_pick(s, sku="HK016", led_id=16, order_id="DH001", session_id="s1", now=1030.0)
        self.assertEqual(s["status"], "COMPLETED")
        self.assertEqual(s["completed_at"], 1030.0)
        self.assertEqual(ltp.desired_leds(s)["command"], "CLEAR")   # xong -> tắt hết đèn

class BridgeSyncTests(unittest.TestCase):
    def make_bridge(self):
        agent = load_agent()
        fake = FakeSerial()
        desired = {"command": "START_PICKING", "session_id": "s1", "order_id": "DH001", "items": [
            {"sku": "HK001", "led_id": 1, "quantity": 2, "state": "ON"},
            {"sku": "HK003", "led_id": 3, "quantity": 1, "state": "ON"},
            {"sku": "HK002", "led_id": 2, "quantity": 1, "state": "OFF"}]}
        client = FakeClient(desired)
        bridge = agent.Bridge(client, serial_factory=lambda port, baud: fake)
        fake.inbox += ["READY", '{"event":"READY","led_count":20,"firmware":"den_ke-2.0"}']
        return agent, bridge, fake, client

    def test_begin_pick_commit_sequence(self):
        _, bridge, fake, _ = self.make_bridge()
        for _ in range(6):
            bridge.step()
        cmds = [c.get("command") for c in fake.sent_jsons()]
        self.assertIn("BEGIN", cmds)
        self.assertIn("COMMIT", cmds)
        picks = [c for c in fake.sent_jsons() if c.get("command") == "PICK"]
        self.assertEqual([(p["led_id"], p["sku"], p["quantity"]) for p in picks], [(1, "HK001", 2), (3, "HK003", 1)])
        self.assertLess(cmds.index("BEGIN"), cmds.index("PICK"))

    def test_pick_confirmed_forwarded_and_resynced(self):
        _, bridge, fake, client = self.make_bridge()
        for _ in range(4):
            bridge.step()
        fake.inbox.append('{"event":"PICK_CONFIRMED","session_id":"s1","order_id":"DH001","sku":"HK001","led_id":1,"quantity":2,"status":"PICKED"}')
        bridge.step()
        self.assertEqual(len(client.events), 1)
        self.assertEqual(client.events[0]["sku"], "HK001")
        self.assertEqual(client.events[0]["led_id"], 1)
        for _ in range(3):
            bridge.step()
        cmds = [c.get("command") for c in fake.sent_jsons()]
        self.assertEqual(cmds.count("BEGIN"), 2)   # sau xác nhận: đồng bộ lại từ desired (đã có OFF cho LED1)

    def test_clear_when_no_session(self):
        _, bridge, fake, client = self.make_bridge()
        for _ in range(3):
            bridge.step()
        client.desired_data = {"command": "CLEAR", "session_id": None, "order_id": None, "items": []}
        bridge.step()
        self.assertIn("CLEAR", [c.get("command") for c in fake.sent_jsons()])

    def test_pick_port_prefers_arduino(self):
        agent = load_agent()
        ports = [SimpleNamespace(device="COM3", vid=0x1A86, description="USB-SERIAL CH340"),
                 SimpleNamespace(device="COM7", vid=0x2341, description="Arduino Uno")]
        self.assertEqual(agent.pick_port(ports), "COM7")
        self.assertIsNone(agent.pick_port([]))

if __name__ == "__main__":
    unittest.main()
