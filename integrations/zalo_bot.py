"""Zalo Bot Platform (API chính thức): https://bot-api.zaloplatforms.com/bot<TOKEN>/<method>
Chỉ gọi tới đúng host này và các method trong danh sách cho phép (chống SSRF)."""
import re, requests
from . import net

HOST = "https://bot-api.zaloplatforms.com"
METHODS = {"getMe", "sendMessage", "setWebhook", "deleteWebhook", "getWebhookInfo", "testWebhook"}

class ZaloError(Exception):
    pass

def call(token, method, payload=None):
    if method not in METHODS or not re.fullmatch(r"[\w:.\-]{10,200}", token or ""):
        raise ZaloError("Token hoặc phương thức không hợp lệ")
    try:
        d = requests.post(f"{HOST}/bot{token}/{method}", json=payload or {}, timeout=10).json()
    except Exception as e:
        raise ZaloError(net.explain(e, token))
    if not d.get("ok"):
        raise ZaloError(str(d.get("description") or d).replace(token, "***")[:200])
    return d.get("result")

def parse_update(body):
    """Webhook: {"ok":true,"result":{"event_name":"message.text.received","message":{...}}}. Trả None nếu không phải tin nhắn chữ."""
    r = (body or {}).get("result") or {}
    m = r.get("message") or {}
    if r.get("event_name") != "message.text.received" or not m.get("text"):
        return None
    return {"mid": m.get("message_id"), "chat_id": (m.get("chat") or {}).get("id"), "name": (m.get("from") or {}).get("display_name", ""), "text": m["text"]}
