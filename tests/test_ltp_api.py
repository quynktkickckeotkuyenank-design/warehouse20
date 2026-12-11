"""Kiểm thử tích hợp API Light-to-Pick qua Flask test_client + DB tạm (không đụng dữ liệu thật)."""
import os, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.environ.setdefault("ALLOW_DEV", "1")
os.environ.setdefault("INSECURE_COOKIE", "1")
os.environ.setdefault("SECRET_KEY", "test-secret-key")
os.environ.setdefault("ADMIN_USER", "admin")
os.environ.setdefault("ADMIN_PASSWORD", "testpass123")
os.environ.setdefault("LTP_BRIDGE_TOKEN", "bridge-secret")
os.environ["DB_PATH"] = os.path.join(tempfile.mkdtemp(prefix="ltp-test-"), "warehouse.db")

import app as warehouse
from integrations import store

STATE = {"ORD": [
    {"c": "DH001", "who": "Lan", "st": "Đã xác nhận", "it": {"HK001": 1, "HK027": 2}},
    {"c": "DH002", "who": "Minh", "st": "Chờ quản lý duyệt", "it": {"HK002": 1}},
    {"c": "DH003", "who": "Hoa", "st": "Đã xác nhận", "it": {"HK003": 1}},
]}
HEAD = {"X-Bridge-Token": "bridge-secret"}

class LtpApiTests(unittest.TestCase):
    def setUp(self):
        store.put("app_state", STATE)
        store.put("ltp_session", {})
        store.put("ltp_bridge", {})
        self.c = warehouse.app.test_client()
        r = self.c.post("/api/login", json={"username": "admin", "password": "testpass123"})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.csrf = self.c.get("/api/ltp/status").get_json()["csrf"]

    def post(self, path, body=None, csrf=True):
        h = {"X-CSRF": self.csrf} if csrf else {}
        return self.c.post(path, json=body or {}, headers=h)

    def test_status_requires_login(self):
        anon = warehouse.app.test_client()
        self.assertEqual(anon.get("/api/ltp/status").status_code, 401)

    def test_start_validation_and_bridge_desired(self):
        self.assertEqual(self.post("/api/ltp/start", {"order_code": "DH404"}).status_code, 404)
        self.assertEqual(self.post("/api/ltp/start", {"order_code": "DH002"}).status_code, 409)  # chưa duyệt
        self.assertEqual(self.c.post("/api/ltp/start", json={"order_code": "DH001"}).status_code, 403)  # thiếu CSRF
        r = self.post("/api/ltp/start", {"order_code": "DH001"})
        self.assertEqual(r.status_code, 200, r.get_json())
        self.assertEqual(r.get_json()["progress"]["mapped_total"], 1)
        self.assertEqual(self.post("/api/ltp/start", {"order_code": "DH003"}).status_code, 409)  # đang có phiên khác
        self.assertEqual(self.c.get("/api/ltp/bridge/desired").status_code, 401)                 # thiếu token
        self.assertEqual(self.c.get("/api/ltp/bridge/desired", headers={"X-Bridge-Token": "sai"}).status_code, 401)
        d = self.c.get("/api/ltp/bridge/desired", headers=HEAD).get_json()
        self.assertEqual(d["command"], "START_PICKING")
        self.assertEqual([(i["led_id"], i["state"]) for i in d["items"]], [(1, "ON")])

    def test_physical_event_dedup_then_web_virtual_completes(self):
        self.post("/api/ltp/start", {"order_code": "DH001"})
        ev = {"event": "PICK_CONFIRMED", "sku": "HK001", "led_id": 1, "order_id": "DH001",
              "session_id": self.c.get("/api/ltp/status").get_json()["session"]["session_id"], "quantity": 1}
        r = self.c.post("/api/ltp/bridge/event", json=ev, headers=HEAD).get_json()
        self.assertTrue(r["accepted"])
        r2 = self.c.post("/api/ltp/bridge/event", json=ev, headers=HEAD).get_json()
        self.assertFalse(r2["accepted"])
        self.assertEqual(r2["reason"], "already_picked")   # bấm/gửi trùng không tính nữa
        stale = dict(ev, sku="HK027", led_id=99, order_id="DH000")
        self.assertEqual(self.c.post("/api/ltp/bridge/event", json=stale, headers=HEAD).get_json()["reason"], "stale_order")
        r3 = self.post("/api/ltp/pick", {"sku": "HK027"}).get_json()   # SKU ảo HK027 không có đèn: xác nhận trên web
        self.assertEqual(r3["session"]["status"], "COMPLETED")
        self.assertEqual(r3["progress"], {"picked": 2, "total": 2, "mapped_total": 1,
                                           "mapped_picked": 1, "virtual_total": 1})
        self.assertEqual(store.get("ltp_last_completed")["order_id"], "DH001")

    def test_heartbeat_drives_connected_status(self):
        self.assertTrue(self.c.post("/api/ltp/bridge/heartbeat",
                                    json={"arduino_connected": True, "port": "COM7"}, headers=HEAD).get_json()["ok"])
        s = self.c.get("/api/ltp/status").get_json()
        self.assertTrue(s["bridge_connected"])
        self.assertTrue(s["arduino_connected"])
        self.post("/api/ltp/start", {"order_code": "DH001"})
        self.assertTrue(self.post("/api/ltp/stop").get_json()["ok"])
        d = self.c.get("/api/ltp/bridge/desired", headers=HEAD).get_json()
        self.assertEqual(d["command"], "CLEAR")   # STOP -> bridge sẽ tắt hết đèn

if __name__ == "__main__":
    unittest.main()
