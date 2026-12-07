"""Máy chủ Flask: phục vụ web/ và API.
Luồng: Zalo -> /webhook/zalo -> bot (integrations/bot.py) trả lời đúng chat_id -> đơn "Chờ quản lý duyệt" -> quản lý Duyệt trên web -> gửi mẫu xác nhận."""
import hmac, json, os, re, secrets, time
from functools import wraps
from flask import Flask, jsonify, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash
from integrations import appsheet, auto_reply, bot, store, zalo_bot

ROOT = os.path.dirname(os.path.abspath(__file__))
if not os.environ.get("SECRET_KEY") and os.environ.get("ALLOW_DEV") != "1":
    raise RuntimeError("Hãy đặt biến môi trường SECRET_KEY (chuỗi ngẫu nhiên dài) trong file WSGI trước khi chạy.")
app = Flask(__name__, static_folder=os.path.join(ROOT, "web"), static_url_path="")
app.secret_key = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=os.environ.get("INSECURE_COOKIE") != "1")
# Vai trò: manager = quản lý (từ ADMIN_USER trong file WSGI), staff = admin do quản lý thêm ở link riêng
MANAGER_PATH = (os.environ.get("MANAGER_PATH") or "quan-ly").strip("/ ")
if not re.fullmatch(r"[A-Za-z0-9_-]{3,60}", MANAGER_PATH) or MANAGER_PATH in ("api", "webhook", "css", "js"):
    raise RuntimeError("MANAGER_PATH chỉ gồm chữ, số, - hoặc _ (3-60 ký tự).")

def env_user():
    return os.environ.get("ADMIN_USER", "admin").strip().lower()

def me():
    return {"u": session.get("user", ""), "r": session.get("role", "")}

def err(msg, code=400):
    return jsonify(ok=False, error=msg), code

def client_ip():
    xf = request.headers.get("X-Forwarded-For", "")
    return (xf.split(",")[-1].strip() if xf else "") or request.remote_addr or "?"   # phần tử cuối do proxy của máy chủ thêm

def auth(role=None):
    """Cần đăng nhập; role="manager" thì chỉ quản lý được dùng. POST phải có mã CSRF."""
    def deco(f):
        @wraps(f)
        def w(*a, **k):
            if not session.get("user"): return err("Chưa đăng nhập", 401)
            if session["user"] != env_user() and not store.user_get(session["user"]):      # admin bị khóa thì mất quyền ngay
                session.clear(); return err("Tài khoản đã bị khóa hoặc không còn", 401)
            if role and session.get("role") != role: return err("Chỉ quản lý mới dùng được chức năng này", 403)
            if request.method == "POST" and not hmac.compare_digest(request.headers.get("X-CSRF", ""), session.get("csrf", "")): return err("Thiếu mã CSRF", 403)
            return f(*a, **k)
        return w
    return deco

@app.get("/")
def index():
    return app.send_static_file("index.html")

@app.get("/" + MANAGER_PATH)
def manager_page():
    """Trang riêng của quản lý (file nằm ngoài web/ nên không ai mở được bằng tên file). Quyền thật nằm ở API: chỉ quản lý mới gọi được."""
    r = send_from_directory(os.path.join(ROOT, "manager"), "manager.html")
    r.headers["Cache-Control"] = "no-store"; r.headers["X-Robots-Tag"] = "noindex"
    return r

# ---------- Đăng nhập, tài khoản, vai trò ----------
@app.post("/api/login")
def login():
    j = request.get_json(silent=True) or {}
    user, pw, ip = str(j.get("username", "")).strip().lower(), str(j.get("password", "")), client_ip()
    ku, ki = "u:" + user, "ip:" + ip
    if store.fail_count(ku) >= 5 or store.fail_count(ki) >= 20: return err("Thử sai quá nhiều lần, đợi 5 phút", 429)
    role = None
    eu, env_pw = env_user(), os.environ.get("ADMIN_PASSWORD", "")
    if env_pw and hmac.compare_digest(user.encode(), eu.encode()) and hmac.compare_digest(pw.encode(), env_pw.encode()): role = "manager"
    else:
        u = store.user_get(user)
        if u and check_password_hash(u["pw"], pw): role = u["role"]
    if not role:
        store.add_fail(ku, ki)
        return err("Sai tên đăng nhập hoặc mật khẩu", 401)
    store.clear_fails(ku)
    session.clear(); session.update(user=user, role=role, csrf=secrets.token_hex(16))
    store.audit(user, "đăng nhập")
    return jsonify(ok=True, role=role)

@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)

@app.get("/api/users")
@auth("manager")
def users_list():
    return jsonify(ok=True, users=store.users())

@app.post("/api/users")
@auth("manager")
def users_add():
    j = request.get_json(silent=True) or {}
    name, pw = str(j.get("username", "")).strip().lower(), str(j.get("password", ""))
    if not (name.isascii() and name.isalnum()) or len(name) > 30 or len(pw) < 8: return err("Cần tên (chữ và số, không dấu) và mật khẩu từ 8 ký tự")
    if name == env_user() or not store.user_add(name, generate_password_hash(pw), "staff", session["user"]): return err("Tên đăng nhập đã tồn tại")
    store.audit(session["user"], f"thêm admin {name}")
    return jsonify(ok=True)

def _admin_target(j):
    name = str(j.get("username", "")).strip().lower()
    u = store.user_get(name) or next((x for x in store.users() if x["username"] == name), None)
    return (name, u) if u and name != env_user() else (name, None)

@app.post("/api/users/active")
@auth("manager")
def users_active():
    j = request.get_json(silent=True) or {}
    name, u = _admin_target(j)
    if not u: return err("Không thấy tài khoản này")
    on = bool(j.get("active")); store.user_set_active(name, on)
    store.audit(session["user"], ("mở khóa " if on else "khóa ") + f"admin {name}")
    return jsonify(ok=True)

@app.post("/api/users/password")
@auth("manager")
def users_password():
    j = request.get_json(silent=True) or {}
    name, u = _admin_target(j); pw = str(j.get("password", ""))
    if not u or len(pw) < 8: return err("Cần chọn admin và mật khẩu mới từ 8 ký tự")
    store.user_set_pw(name, generate_password_hash(pw)); store.audit(session["user"], f"đặt lại mật khẩu admin {name}")
    return jsonify(ok=True)

@app.get("/api/audit")
@auth("manager")
def audit_get():
    return jsonify(ok=True, log=store.audit_list())

@app.get("/api/status")
def status():
    if not session.get("user"): return jsonify(authed=False)
    z, a = store.zalo(), store.appsheet()
    return jsonify(authed=True, user=session["user"], role=session["role"], csrf=session["csrf"], manager_path=MANAGER_PATH if session["role"] == "manager" else "",
                   zalo={"configured": bool(z["token"]), "token": store.mask(z["token"]), "hook": bool(z["secret"])},
                   appsheet={"configured": bool(a["app_id"] and a["key"]), "app_id": store.mask(a["app_id"]), "key": store.mask(a["key"]), "table": a["table"], "region": a["region"], "cols": a["cols"]})

# ---------- Cấu hình Zalo (quản lý) ----------
@app.post("/api/zalo/config")
@auth("manager")
def zalo_config():
    token = str((request.get_json(silent=True) or {}).get("token", "")).strip()
    try: me = zalo_bot.call(token, "getMe")
    except zalo_bot.ZaloError as e: return err("Token chưa dùng được: " + str(e))
    d = store.get("zalo"); d["token"] = token; store.put("zalo", d)
    store.audit(session["user"], "lưu token Zalo")
    return jsonify(ok=True, bot=me.get("account_name"))

@app.post("/api/zalo/test")
@auth("manager")
def zalo_test():
    try:
        t = store.zalo()["token"]; me = zalo_bot.call(t, "getMe"); wh = zalo_bot.call(t, "getWebhookInfo")
    except zalo_bot.ZaloError as e: return err(str(e))
    return jsonify(ok=True, bot=me.get("account_name"), webhook=wh.get("url") or "(chưa đặt)")

@app.post("/api/zalo/webhook")
@auth("manager")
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

def send_and_log(chat, text, by):
    """Gửi tới đúng chat_id; ghi nhật ký kèm kết quả thật (ok=0 nếu Zalo từ chối)."""
    try: zalo_bot.call(store.zalo()["token"], "sendMessage", {"chat_id": str(chat), "text": text[:2000]}); ok = 1
    except zalo_bot.ZaloError: ok = 0
    store.log(str(chat), "bot" if by == "bot" else "admin", text, ok, by)
    return ok

@app.post("/webhook/zalo")
def zalo_webhook():
    secret = store.zalo()["secret"]
    if not secret or not hmac.compare_digest(request.headers.get("X-Bot-Api-Secret-Token", ""), secret): return jsonify(message="Unauthorized"), 403
    u = zalo_bot.parse_update(request.get_json(silent=True))
    if u and u["chat_id"] and store.first_seen(str(u["mid"] or secrets.token_hex(8))):     # mỗi tin chỉ xử lý một lần
        chat = str(u["chat_id"])
        store.conv(chat, u["name"]); store.log(chat, "in", u["text"][:2000])
        for r in bot.handle(chat, u["name"], u["text"]): send_and_log(chat, r, "bot")
        store.purge()
    return jsonify(message="Success")

# ---------- Hộp thư và đơn Zalo ----------
@app.get("/api/zl/inbox")
@auth()
def zl_inbox():
    return jsonify(ok=True, **store.inbox())

@app.post("/api/zalo/send")
@auth()
def zalo_send():
    j = request.get_json(silent=True) or {}
    text = str(j.get("text", ""))[:2000]
    if not j.get("chat_id") or not text.strip(): return err("Thiếu chat_id hoặc nội dung")
    if not store.zalo()["token"]: return err("Chưa cấu hình Zalo")
    ok = send_and_log(j["chat_id"], text, session["user"])
    if ok: store.save_conv(str(j["chat_id"]), state="staff")    # nhân viên đã vào cuộc, bot im lặng
    return jsonify(ok=bool(ok), error="" if ok else "Zalo chưa nhận tin, thử lại")

@app.get("/api/zl/orders")
@auth()
def zl_orders():
    return jsonify(ok=True, orders=store.orders())

@app.post("/api/zl/orders/<int:oid>/<act>")
@auth()
def zl_order_act(oid, act):
    o = store.get_order(oid)
    if not o: return err("Không thấy đơn", 404)
    if act in ("approve", "reject"):
        if session["role"] != "manager": return err("Chỉ quản lý mới duyệt hoặc từ chối đơn", 403)
        new = "Đã xác nhận" if act == "approve" else "Đã từ chối"
        if not store.set_status(oid, new, "Chờ quản lý duyệt", session["user"]): return err("Đơn không còn ở trạng thái chờ duyệt")
        store.audit(session["user"], f"{act} {o['code']}")
        store.save_conv(o["chat_id"], state="idle", draft={})
        sent = send_and_log(o["chat_id"], bot.T["approved" if act == "approve" else "rejected"].format(code=o["code"]), "bot")
        return jsonify(ok=True, sent=bool(sent))
    if act == "edit":
        if o["status"] == "Đã từ chối": return err("Đơn đã bị từ chối, không sửa được")
        j = request.get_json(silent=True) or {}
        who, phone, addr = str(j.get("who", "")).strip()[:80], str(j.get("phone", "")).strip()[:30], str(j.get("addr", "")).strip()[:200]
        skus = {p[0] for p in auto_reply.catalog()}
        items = j.get("items")
        if not who: return err("Thiếu tên người mua")
        if not isinstance(items, dict) or not items or len(items) > 100: return err("Đơn cần ít nhất một mặt hàng")
        clean = {}
        for k, v in items.items():
            if k not in skus or isinstance(v, bool) or not isinstance(v, int) or not 0 < v <= 100000: return err("Mặt hàng hoặc số lượng không hợp lệ")
            clean[k] = v
        store.update_order(oid, who, phone, addr, clean)
        store.touch_customer(o["chat_id"], who, phone, addr, force=True, by=session["user"])      # sửa đơn thì hồ sơ khách cũng theo
        store.audit(session["user"], f"sửa đơn {o['code']}")
        return jsonify(ok=True)
    if act == "done":
        if not store.set_status(oid, "Đã hoàn thành", "Đã xác nhận"): return err("Đơn chưa ở trạng thái đã xác nhận")
        store.audit(session["user"], f"hoàn thành {o['code']}")
        return jsonify(ok=True)
    return err("Thao tác không hợp lệ")


# ---------- Lịch sử khách Zalo: tin nhắn, đơn đã mua, hồ sơ (sửa được, đồng bộ với đơn) ----------
@app.get("/api/zl/customers")
@auth()
def zl_customers():
    return jsonify(ok=True, customers=store.customer_list())

@app.get("/api/zl/customer/<chat>")
@auth()
def zl_customer(chat):
    d = store.customer_detail(chat)
    return jsonify(ok=True, **d) if d else err("Không thấy khách này", 404)

@app.post("/api/zl/customer/<chat>/edit")
@auth()
def zl_customer_edit(chat):
    if not store.customer_detail(chat): return err("Không thấy khách này", 404)
    j = request.get_json(silent=True) or {}
    name, phone, addr, note = (str(j.get(k, "")).strip() for k in ("name", "phone", "addr", "note"))
    if not name: return err("Thiếu tên khách")
    if phone and not re.fullmatch(r"\+?[0-9 .\-]{8,15}", phone): return err("Số điện thoại chưa đúng")
    changed = store.customer_save(chat, name[:80], phone[:30], addr[:200], note[:500], bool(j.get("sync")), session["user"])
    store.audit(session["user"], f"sửa hồ sơ khách {name[:40]}" + (f", đồng bộ đơn {', '.join(changed)}" if changed else ""))
    return jsonify(ok=True, changed=changed)

@app.get("/api/aliases")
@auth()
def aliases_list():
    return jsonify(ok=True, aliases=store.aliases())

@app.post("/api/aliases")
@auth()
def aliases_add():
    j = request.get_json(silent=True) or {}
    alias, sku = auto_reply.norm(str(j.get("alias", ""))), str(j.get("sku", "")).strip().upper()
    if len(alias) < 2 or not any(p[0] == sku for p in auto_reply.catalog()): return err("Cần từ khách hay gọi (từ 2 ký tự) và SKU có trong danh mục")
    store.alias_add(alias, sku); store.audit(session["user"], f"thêm từ đồng nghĩa {alias} -> {sku}")
    return jsonify(ok=True)

# ---------- Trạng thái ứng dụng (kho, phiếu, đơn nhập tay) ----------
@app.get("/api/state")
@auth()
def state_get():
    return jsonify(ok=True, csrf=session["csrf"], role=session["role"], user=session["user"], state=store.get("app_state") or None)

def stamp(old, new):
    """Gắn người nhập ở máy chủ (trình duyệt không giả được): mục mới -> người đang đăng nhập; mục cũ giữ người nhập ban đầu."""
    for key, idk in (("ORD", "c"), ("PNS", "code"), ("PXS", "code")):
        before = {x.get(idk): x for x in (old.get(key) or []) if isinstance(x, dict)}
        for x in new.get(key) or []:
            if not isinstance(x, dict): continue
            old = before.get(x.get(idk)) or {}
            ed = x.get("ed")                                               # dấu "đã sửa": tên người sửa do máy chủ gắn, trình duyệt không giả được
            if isinstance(ed, dict) and ed.get("t") != (old.get("ed") or {}).get("t"):
                x["ed"] = {"u": session.get("user", ""), "r": session.get("role", ""), "t": str(ed.get("t", ""))[:20]}
                if not x.get("sid"): store.audit(session["user"], f"sửa {'đơn' if key == 'ORD' else 'phiếu'} {x.get(idk)}")
            elif old.get("ed"): x["ed"] = old["ed"]
            else: x.pop("ed", None)
            if x.get("sid"): continue                                      # đơn Zalo do bot tạo, người duyệt lưu ở bảng riêng
            if x.get(idk) in before:
                if before[x[idk]].get("by"): x["by"] = before[x[idk]]["by"]
                else: x.pop("by", None)
            else:
                x["by"] = me(); store.audit(session["user"], f"tạo {'đơn' if key == 'ORD' else 'phiếu'} {x.get(idk)}")

@app.post("/api/state")
@auth()
def state_put():
    s = (request.get_json(silent=True) or {}).get("state")
    if s is None and session["role"] != "manager": return err("Chỉ quản lý mới xóa dữ liệu", 403)
    if s is not None and (not isinstance(s, dict) or len(json.dumps(s)) > 3_000_000): return err("Dữ liệu không hợp lệ")
    if s: stamp(store.get("app_state") or {}, s)
    store.put("app_state", s or {})
    return jsonify(ok=True)

# ---------- Sao lưu / khôi phục dữ liệu kho (quản lý) ----------
@app.get("/api/backup")
@auth("manager")
def backup_get():
    store.audit(session["user"], "tải bản sao lưu")
    return jsonify(app="warehouse20", version=1, ts=time.time(), state=store.get("app_state") or {}, aliases=store.aliases())

@app.post("/api/restore")
@auth("manager")
def backup_restore():
    j = request.get_json(silent=True) or {}
    s = j.get("state")
    if j.get("app") != "warehouse20" or not isinstance(s, dict) or not s.get("v") or len(json.dumps(s)) > 3_000_000: return err("File sao lưu không hợp lệ")
    store.put("app_state", s)
    store.audit(session["user"], "khôi phục dữ liệu từ bản sao lưu")
    return jsonify(ok=True)

# ---------- AppSheet (quản lý) ----------
@app.post("/api/appsheet/config")
@auth("manager")
def as_config():
    j = request.get_json(silent=True) or {}
    old = store.get("appsheet")
    d = {"app_id": str(j.get("app_id") or old.get("app_id", "")).strip(), "key": str(j.get("key") or old.get("key", "")).strip(), "table": str(j.get("table", "Orders")).strip(),
         "region": j.get("region", "global"), "cols": {k: str(v) for k, v in (j.get("cols") or {}).items() if k in appsheet.DEFAULT_COLS and v}}
    try: n = appsheet.test({**d})
    except appsheet.AppSheetError as e: return err(str(e))
    store.put("appsheet", d); store.audit(session["user"], "lưu cấu hình AppSheet")
    return jsonify(ok=True, rows=n)

@app.post("/api/appsheet/test")
@auth("manager")
def as_test():
    try: return jsonify(ok=True, rows=appsheet.test(store.appsheet()))
    except appsheet.AppSheetError as e: return err(str(e))

@app.post("/api/appsheet/push")
@auth("manager")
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
