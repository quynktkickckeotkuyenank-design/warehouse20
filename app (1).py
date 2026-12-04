"""Máy chủ Flask: phục vụ thư mục web/ và API tích hợp Zalo Bot + AppSheet.
Luồng: Zalo -> POST /webhook/zalo -> SQLite -> web hỏi /api/zalo/messages -> tạo đơn -> web gọi /api/zalo/send để trả lời."""
import hmac, os, secrets, time
from functools import wraps
from flask import Flask, jsonify, request, session
from integrations import appsheet, store, zalo_bot

ROOT = os.path.dirname(os.path.abspath(__file__))
# Domain website WMS đang triển khai trên PythonAnywhere.
# Có thể ghi đè bằng biến môi trường PUBLIC_BASE_URL nếu đổi domain sau này.
PUBLIC_BASE_URL = os.environ.get("PUBLIC_BASE_URL", "https://winie.pythonanywhere.com").rstrip("/")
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
    if hmac.compare_digest(str((request.get_json(silent=True) or {}).get("password", "")), pw):
        session["admin"], session["csrf"] = True, secrets.token_hex(16)
        return jsonify(ok=True)
    FAILS[ip] = L + [now]
    return err("Sai mật khẩu", 401)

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
        url = f"{PUBLIC_BASE_URL}/webhook/zalo"
        d["secret"] = secrets.token_urlsafe(32); store.put("zalo", d)
        r = zalo_bot.call(t, "setWebhook", {"url": url, "secret_token": d["secret"]})
    except zalo_bot.ZaloError as e: return err(str(e))
    return jsonify(ok=True, url=url, verify=(r or {}).get("verification", {}).get("outcome"))

def handle_zalo_command(chat_id, message_text):
    """Xử lý lệnh cơ bản; dùng chung token và webhook hiện có của WMS."""
    raw = (message_text or "").strip()
    if not raw.startswith("/"):
        return False

    command, _, argument = raw.partition(" ")
    command = command.split("@", 1)[0].lower()
    replies = {
        "/start": "Xin chào! Mình là trợ lý kho hàng. Bạn cần tư vấn sản phẩm hoặc đặt hàng, hãy nhắn nội dung cho mình nhé.",
        "/help": "Lệnh hỗ trợ:\n/start - Bắt đầu trò chuyện\n/help - Xem hướng dẫn\n/echo nội dung - Bot nhắc lại nội dung của bạn",
    }

    if command == "/echo":
        reply = f"Bạn vừa nói: {argument}" if argument.strip() else "Hãy nhập nội dung phía sau lệnh /echo nhé."
    elif command in replies:
        reply = replies[command]
    else:
        return False

    zalo_bot.call(store.zalo()["token"], "sendMessage", {
        "chat_id": str(chat_id),
        "text": reply,
    })
    return True


@app.post("/webhook/zalo")
def zalo_webhook():
    secret = store.zalo()["secret"]
    if not secret or not hmac.compare_digest(request.headers.get("X-Bot-Api-Secret-Token", ""), secret):
        return jsonify(message="Unauthorized"), 403

    u = zalo_bot.parse_update(request.get_json(silent=True))
    if u and u.get("chat_id"):
        # Lưu tin nhắn trước để hộp thư WMS vẫn ghi nhận đầy đủ.
        message_text = str(u.get("text") or "")
        store.add_msg(u.get("mid") or secrets.token_hex(8), u["chat_id"], u.get("name", "Khách Zalo"), message_text)

        # Lệnh đã nhận diện sẽ được bot trả lời tự động. Tin nhắn khác vẫn nằm
        # trong hộp thư để luồng xử lý đơn/nhân viên hiện tại tiếp tục đảm nhiệm.
        try:
            handle_zalo_command(u["chat_id"], message_text)
        except zalo_bot.ZaloError:
            app.logger.exception("Không gửi được phản hồi lệnh Zalo")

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
