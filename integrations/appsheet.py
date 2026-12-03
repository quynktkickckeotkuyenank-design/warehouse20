"""AppSheet API v2: POST https://<vùng>/api/v2/apps/<AppId>/tables/<Bảng>/Action, khóa nằm ở header ApplicationAccessKey."""
import re, urllib.parse, requests
from . import net

REGIONS = {"global": "www.appsheet.com", "eu": "eu.appsheet.com", "asia": "asia-southeast.appsheet.com"}
DEFAULT_COLS = {"code": "OrderCode", "customer": "Customer", "phone": "Phone", "address": "Address", "items": "Items", "status": "Status", "source": "Source", "date": "Date"}

class AppSheetError(Exception):
    pass

def _call(cfg, body):
    if not re.fullmatch(r"[0-9a-fA-F-]{36}", cfg.get("app_id") or "") or cfg.get("region") not in REGIONS or not cfg.get("key") or not cfg.get("table"):
        raise AppSheetError("Thiếu hoặc sai App ID, khóa, bảng hoặc vùng")
    url = f"https://{REGIONS[cfg['region']]}/api/v2/apps/{cfg['app_id']}/tables/{urllib.parse.quote(cfg['table'], safe='')}/Action"
    try:
        r = requests.post(url, json=body, headers={"ApplicationAccessKey": cfg["key"]}, timeout=20)
    except Exception as e:
        raise AppSheetError(net.explain(e, cfg["key"]))
    if r.status_code >= 400:
        raise AppSheetError(f"AppSheet trả lỗi {r.status_code}. {net.http_hint(r.status_code)} Chi tiết: {r.text[:120]}".replace(cfg["key"], "***"))
    try: return r.json()
    except ValueError: return {}

def test(cfg):
    t = cfg["table"]; ident = t if re.fullmatch(r"\w+", t) else '"%s"' % t.replace('"', "")
    d = _call(cfg, {"Action": "Find", "Properties": {"Locale": "vi-VN", "Selector": f"Top(Filter({ident}, true), 1)"}, "Rows": []})
    rows = d.get("Rows") if isinstance(d, dict) else d
    return len(rows or [])

def add_orders(cfg, orders):
    cols = {**DEFAULT_COLS, **(cfg.get("cols") or {})}
    rows = [{cols["code"]: o["code"], cols["customer"]: o.get("customer", ""), cols["phone"]: o.get("phone", ""), cols["address"]: o.get("address", ""),
             cols["items"]: o.get("items", ""), cols["status"]: o.get("status", ""), cols["source"]: o.get("source", ""), cols["date"]: o.get("date", "")} for o in orders]
    _call(cfg, {"Action": "Add", "Properties": {"Locale": "vi-VN"}, "Rows": rows})
    return len(rows)
