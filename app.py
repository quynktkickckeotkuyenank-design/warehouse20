"""Máy chủ Flask: phục vụ thư mục web/ và API tích hợp Zalo Bot + AppSheet.
Luồng: Zalo -> POST /webhook/zalo -> SQLite -> web hỏi /api/zalo/messages -> tạo đơn -> web gọi /api/zalo/send để trả lời."""
import hmac, json, os, secrets, time
from functools import wraps
from flask import Flask, jsonify, request, session
from integrations import appsheet, auto_reply, store, zalo_bot

ROOT = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__, static_folder=os.path.join(ROOT, "web"), static_url_path="")
app.secret_key = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=os.environ.get("INSECURE_COOKIE") != "1")
FAILS = {}

def err(msg, code=400):
    return jsonify(ok=False, error=msg), code

def admin(f):
    @wraps(f)
    def w(*a, **k):
        if not session.get("admin"): return err("Chưa đăng nhập", 401)
        if request.method == "POST" and not hmac.compare_digest(request.headers.get("X-CSRF", ""), session.get("csrf", "")): return err("Thiếu mã CSRF", 403)
        return f(*a, **k)
    return w

@app.get("/")
def index():
    return app.send_static_file("index.html")

@app.post("/api/login")
def login():
    ip, now = request.remote_addr, time.time()
    L = [t for t in FAILS.get(ip, []) if now - t < 300]
    if len(L) >= 5: return err("Thử sai quá nhiều lần, đợi 5 phút", 429)
    pw = os.environ.get("ADMIN_PASSWORD", "")
    if not pw: return err("Máy chủ chưa đặt ADMIN_PASSWORD", 500)
    j = request.get_json(silent=True) or {}
    user = os.environ.get("ADMIN_USER", "admin")
    ok_user = hmac.compare_digest(str(j.get("username", "")).strip().lower().encode(), user.strip().lower().encode())
    ok_pw = hmac.compare_digest(str(j.get("password", "")).encode(), pw.encode())
    if ok_user and ok_pw:
        session["admin"], session["csrf"] = True, secrets.token_hex(16)
        return jsonify(ok=True)
    FAILS[ip] = L + [now]
    return err("Sai tên đăng nhập hoặc mật khẩu", 401)

@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)

@app.get("/api/status")
def status():
    if not session.get("admin"): return jsonify(authed=False)
    z, a = store.zalo(), store.appsheet()
    return jsonify(authed=True, csrf=session["csrf"], zalo={"configured": bool(z["token"]), "token": store.mask(z["token"]), "hook": bool(z["secret"])},
                   appsheet={"configured": bool(a["app_id"] and a["key"]), "app_id": store.mask(a["app_id"]), "key": store.mask(a["key"]), "table": a["table"], "region": a["region"], "cols": a["cols"]})

# ---------- Zalo ----------
@app.post("/api/zalo/config")
@admin
def zalo_config():
    token = str((request.get_json(silent=True) or {}).get("token", "")).strip()
    try: me = zalo_bot.call(token, "getMe")
    except zalo_bot.ZaloError as e: return err("Token chưa dùng được: " + str(e))
    d = store.get("zalo"); d["token"] = token; store.put("zalo", d)
    return jsonify(ok=True, bot=me.get("account_name"))

@app.post("/api/zalo/test")
@admin
def zalo_test():
    try:
        t = store.zalo()["token"]; me = zalo_bot.call(t, "getMe"); wh = zalo_bot.call(t, "getWebhookInfo")
    except zalo_bot.ZaloError as e: return err(str(e))
    return jsonify(ok=True, bot=me.get("account_name"), webhook=wh.get("url") or "(chưa đặt)")

@app.post("/api/zalo/webhook")
@admin
def zalo_webhook_set():
    act = (request.get_json(silent=True) or {}).get("action")
    t, d = store.zalo()["token"], store.get("zalo")
    try:
        if act == "delete":
            zalo_bot.call(t, "deleteWebhook"); d["secret"] = ""; store.put("zalo", d); return jsonify(ok=True, note="Đã gỡ webhook")
        url = request.host_url.replace("http://", "https://", 1) + "webhook/zalo"
        d["secret"] = secrets.token_urlsafe(32); store.put("zalo", d)
        r = zalo_bot.call(t, "setWebhook", {"url": url, "secret_token": d["secret"]})
    except zalo_bot.ZaloError as e: return err(str(e))
    return jsonify(ok=True, url=url, verify=(r or {}).get("verification", {}).get("outcome"))

@app.post("/webhook/zalo")
def zalo_webhook():
    secret = store.zalo()["secret"]
    if not secret or not hmac.compare_digest(request.headers.get("X-Bot-Api-Secret-Token", ""), secret): return jsonify(message="Unauthorized"), 403
    u = zalo_bot.parse_update(request.get_json(silent=True))
    if u and u["chat_id"]:
        mid, rep = u["mid"] or secrets.token_hex(8), auto_reply.reply(u["text"])
        if store.add_msg(mid, u["chat_id"], u["name"], u["text"], rep or "") and rep:
            try: zalo_bot.call(store.zalo()["token"], "sendMessage", {"chat_id": str(u["chat_id"]), "text": rep}); store.mark_reply(mid, True)
            except zalo_bot.ZaloError: store.mark_reply(mid, False)
    return jsonify(message="Success")

@app.get("/api/zalo/messages")
@admin
def zalo_messages():
    return jsonify(ok=True, msgs=store.msgs_after(request.args.get("after", 0, type=int)))

@app.post("/api/zalo/send")
@admin
def zalo_send():
    j = request.get_json(silent=True) or {}
    text = str(j.get("text", ""))[:2000]
    if not j.get("chat_id") or not text: return err("Thiếu chat_id hoặc nội dung")
    try: zalo_bot.call(store.zalo()["token"], "sendMessage", {"chat_id": str(j["chat_id"]), "text": text})
    except zalo_bot.ZaloError as e: return err(str(e))
    return jsonify(ok=True)

# ---------- Trạng thái ứng dụng (đơn, kho, phiếu, tin nhắn) ----------
@app.get("/api/state")
@admin
def state_get():
    return jsonify(ok=True, csrf=session["csrf"], state=store.get("app_state") or None)

@app.post("/api/state")
@admin
def state_put():
    s = (request.get_json(silent=True) or {}).get("state")
    if s is not None and (not isinstance(s, dict) or len(json.dumps(s)) > 3_000_000): return err("Dữ liệu không hợp lệ")
    store.put("app_state", s or {})
    return jsonify(ok=True)

# ---------- AppSheet ----------
@app.post("/api/appsheet/config")
@admin
def as_config():
    j = request.get_json(silent=True) or {}
    old = store.get("appsheet")
    d = {"app_id": str(j.get("app_id") or old.get("app_id", "")).strip(), "key": str(j.get("key") or old.get("key", "")).strip(), "table": str(j.get("table", "Orders")).strip(),
         "region": j.get("region", "global"), "cols": {k: str(v) for k, v in (j.get("cols") or {}).items() if k in appsheet.DEFAULT_COLS and v}}
    try: n = appsheet.test({**d})
    except appsheet.AppSheetError as e: return err(str(e))
    store.put("appsheet", d)
    return jsonify(ok=True, rows=n)

@app.post("/api/appsheet/test")
@admin
def as_test():
    try: return jsonify(ok=True, rows=appsheet.test(store.appsheet()))
    except appsheet.AppSheetError as e: return err(str(e))

@app.post("/api/appsheet/push")
@admin
def as_push():
    orders = [o for o in (request.get_json(silent=True) or {}).get("orders", []) if isinstance(o, dict) and o.get("code")]
    done = store.synced_codes([o["code"] for o in orders])
    new = [o for o in orders if o["code"] not in done]
    if not new: return jsonify(ok=True, added=0, skipped=len(orders))
    try: n = appsheet.add_orders(store.appsheet(), new)
    except appsheet.AppSheetError as e: return err(str(e))
    store.mark_synced([o["code"] for o in new])
    return jsonify(ok=True, added=n, skipped=len(orders) - n)

if __name__ == "__main__":
    app.run(port=5000)
