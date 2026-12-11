"""Light-to-Pick: ánh xạ SKU <-> LED/nút trên mô hình vật lý + máy trạng thái phiên lấy hàng.

Thuần hàm Python (không Flask/DB/phần cứng) để kiểm thử được bằng unittest:
- app.py lưu phiên qua store (kv "ltp_session"), xác thực mọi sự kiện tại đây.
- local_bridge/agent.py đọc desired_leds() rồi dịch sang lệnh JSON gửi Arduino (WS2811).
Mô hình vật lý hiện có 20 vị trí; WMS vẫn giữ nguyên ~100 SKU — SKU không có trong
mapping chỉ lấy hàng ảo trên web (status NO_LED), không bật đèn nào.
Muốn mở rộng mô hình chỉ cần tăng LED_COUNT + nạp lại firmware với cùng số LED,
hoặc thêm SKU -> led_id vào EXTRA_SKU_TO_LED cho các vị trí mới.
"""
import secrets, time
from integrations import auto_reply

LED_COUNT = 20
EXTRA_SKU_TO_LED = {}   # sku -> led_id (1-based), để dành khi gắn thêm vị trí vật lý

def _catalog():
    return [p for p in auto_reply.catalog() if isinstance(p, (list, tuple)) and len(p) > 2]

def _warehouse_location(p):
    """p theo định dạng web/js/00-core.js: [sku, tên, ?, khu(1-5), tầng, vị trí, tồn, đvt, kg, nhóm]."""
    try:
        zone = "ABCDE"[int(p[3]) - 1]
        return {"code": "%s-%s-%s" % (zone, p[4], p[5]),
                "text": "Khu %s · Tầng %s · Vị trí %s" % (zone, p[4], p[5])}
    except Exception:
        return {"code": "", "text": ""}

def mapping_rows():
    """20 dòng ánh xạ SKU đầu danh mục <-> LED01..LED20 <-> BUTTON01..BUTTON20 trên mô hình."""
    by_sku = {p[0]: p for p in _catalog()}
    rows, used = [], set()
    for idx, p in enumerate(_catalog()[:LED_COUNT]):
        led_id = idx + 1
        rows.append(_row(idx, led_id, p[0], by_sku.get(p[0])))
        used.add(led_id)
    for sku, led_id in EXTRA_SKU_TO_LED.items():   # vị trí mở rộng (nếu có) nối tiếp sau LED_COUNT
        if isinstance(led_id, int) and led_id > LED_COUNT and sku in by_sku and led_id not in used:
            rows.append(_row(led_id - 1, led_id, sku, by_sku.get(sku)))
            used.add(led_id)
    return rows

def _row(idx, led_id, sku, p):
    rack, tier, pos = idx // 10 + 1, (idx % 10) // 5 + 1, idx % 5 + 1
    loc = _warehouse_location(p) if p else {"code": "", "text": ""}
    return {
        "sku": sku,
        "name": (p[1] if p and len(p) > 1 else ""),
        "warehouse_location": loc["text"],
        "location_code": loc["code"],
        "led_id": led_id,
        "led_address": "LED%02d" % led_id,
        "arduino_address": "WS2811#%d" % (led_id - 1),   # chỉ số 0-based trên chuỗi nối tiếp
        "data_pin": 6,
        "button_id": led_id,
        "button_address": "BUTTON%02d" % led_id,
        "rack": rack,
        "tier": tier,
        "row": idx // 5 + 1,            # hàng kệ 1..4 (2 kệ x 2 tầng)
        "rack_position": pos,           # ô 1..5 trong hàng
        "model_location": "Kệ %d · Tầng %d · Ô %d" % (rack, tier, pos),
        "status": "MAPPED",
    }

def led_for_sku(sku):
    return next((r for r in mapping_rows() if r["sku"] == sku), None)

def build_session(order, user, now=None, session_id=None):
    """Tạo phiên PICKING từ một đơn WMS (dict ở app_state: c/it/st). Ném ValueError nếu đơn rỗng/sai."""
    items = order.get("it") if isinstance(order, dict) else None
    if not isinstance(items, dict) or not items:
        raise ValueError("Đơn không có mặt hàng nào")
    by_sku = {p[0]: p for p in _catalog()}
    out = []
    for sku, qty in items.items():
        try:
            qty = int(qty)
        except (TypeError, ValueError):
            raise ValueError("Số lượng của %s không hợp lệ" % sku)
        if isinstance(qty, bool) or not 0 < qty <= 100000:
            raise ValueError("Số lượng của %s không hợp lệ" % sku)
        led = led_for_sku(sku)
        p = by_sku.get(sku) or []
        loc = _warehouse_location(p) if p else {"code": "", "text": ""}
        out.append({
            "sku": sku,
            "name": p[1] if len(p) > 1 else "",
            "quantity": qty,
            "warehouse_location": loc["text"],
            "location_code": loc["code"],
            "led_id": led["led_id"] if led else None,
            "led_address": led["led_address"] if led else None,
            "arduino_address": led["arduino_address"] if led else None,
            "button_id": led["button_id"] if led else None,
            "model_location": led["model_location"] if led else None,
            "mapped": bool(led),
            "status": "WAITING",        # WAITING -> PICKED (không chuyển ngược)
            "picked_at": None,
            "confirmed_by": None,
            "source": None,             # "physical" (nút) | "web" (xác nhận trên web)
        })
    if not out:
        raise ValueError("Đơn không có mặt hàng nào")
    return {
        "session_id": session_id or secrets.token_hex(8),
        "order_id": order.get("c", ""),
        "status": "PICKING",
        "started_at": now if now is not None else time.time(),
        "started_by": user,
        "completed_at": None,
        "items": out,
    }

def apply_pick(session, sku=None, led_id=None, order_id=None, session_id=None, source="physical", by="bridge", now=None):
    """Xác nhận đã lấy 1 SKU. Trả (accepted, reason, item). Từ chối thì KHÔNG đổi trạng thái.

    Chống trùng & nhầm đơn: sai order/session -> stale_*; LED không khớp SKU -> led_mismatch;
    đã PICKED rồi -> already_picked; phiên đã đóng -> session_closed.
    """
    if not session:
        return False, "no_session", None
    if order_id and order_id != session.get("order_id"):
        return False, "stale_order", None
    if session_id and session_id != session.get("session_id"):
        return False, "stale_session", None
    item = next((i for i in session.get("items", []) if sku and i.get("sku") == sku), None)
    if item is None and led_id is not None:
        item = next((i for i in session.get("items", []) if i.get("led_id") == led_id), None)
    if item is None:
        return False, "item_not_in_session", None
    if led_id is not None and item.get("led_id") != led_id:
        return False, "led_mismatch", item
    if item.get("status") == "PICKED":
        return False, "already_picked", item
    if session.get("status") != "PICKING":
        return False, "session_closed", item
    item["status"] = "PICKED"
    item["picked_at"] = now if now is not None else time.time()
    item["confirmed_by"] = by
    item["source"] = source
    if all(i.get("status") == "PICKED" for i in session.get("items", [])):
        session["status"] = "COMPLETED"
        session["completed_at"] = item["picked_at"]
    return True, "picked", item

def desired_leds(session):
    """Trạng thái đèn mong muốn gửi cho Local Bridge (chỉ item có mapping vật lý)."""
    if not session or session.get("status") != "PICKING":
        return {"command": "CLEAR", "session_id": None, "order_id": None, "items": []}
    items = [{
        "sku": i["sku"], "led_id": i["led_id"], "button_id": i.get("button_id"),
        "quantity": i["quantity"],
        "state": "ON" if i.get("status") == "WAITING" else "OFF",
        "status": i.get("status"),
        "location": i.get("location_code") or i.get("warehouse_location") or "",
    } for i in session.get("items", []) if i.get("led_id")]
    return {"command": "START_PICKING", "session_id": session.get("session_id"),
            "order_id": session.get("order_id"), "items": items}

def progress(session):
    items = (session or {}).get("items", []) if session else []
    return {
        "picked": sum(1 for i in items if i.get("status") == "PICKED"),
        "total": len(items),
        "mapped_total": sum(1 for i in items if i.get("mapped")),
        "mapped_picked": sum(1 for i in items if i.get("mapped") and i.get("status") == "PICKED"),
        "virtual_total": sum(1 for i in items if not i.get("mapped")),
    }
