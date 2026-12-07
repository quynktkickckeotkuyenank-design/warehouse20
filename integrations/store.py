"""Lưu cấu hình (token/key) và tin nhắn Zalo vào SQLite phía máy chủ. Không bao giờ trả khóa đầy đủ về trình duyệt."""
import json, os, sqlite3, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.environ.get("DB_PATH") or os.path.join(ROOT, "data", "warehouse.db")
SCHEMA = """
CREATE TABLE IF NOT EXISTS config(name TEXT PRIMARY KEY, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY AUTOINCREMENT, mid TEXT UNIQUE, chat_id TEXT, name TEXT, text TEXT, ts REAL);
CREATE TABLE IF NOT EXISTS synced(code TEXT PRIMARY KEY, ts REAL);
CREATE TABLE IF NOT EXISTS convs(chat_id TEXT PRIMARY KEY, name TEXT, state TEXT DEFAULT 'idle', draft TEXT DEFAULT '{}', fails INTEGER DEFAULT 0, updated REAL);
CREATE TABLE IF NOT EXISTS chat_log(id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id TEXT, dir TEXT, text TEXT, ts REAL, ok INTEGER DEFAULT 1, by TEXT);
CREATE TABLE IF NOT EXISTS seen(mid TEXT PRIMARY KEY, ts REAL);
CREATE TABLE IF NOT EXISTS zl_orders(id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id TEXT, who TEXT, phone TEXT, addr TEXT, items TEXT, status TEXT, created REAL, updated REAL);
CREATE TABLE IF NOT EXISTS users(username TEXT PRIMARY KEY, pw TEXT, role TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL, user TEXT, action TEXT);
CREATE TABLE IF NOT EXISTS fails(k TEXT, ts REAL);
CREATE TABLE IF NOT EXISTS aliases(alias TEXT PRIMARY KEY, sku TEXT);
CREATE TABLE IF NOT EXISTS customers(chat_id TEXT PRIMARY KEY, name TEXT DEFAULT '', phone TEXT DEFAULT '', addr TEXT DEFAULT '', note TEXT DEFAULT '', manual INTEGER DEFAULT 0, updated REAL, updated_by TEXT DEFAULT '');
"""

def conn():
    os.makedirs(os.path.dirname(DB), exist_ok=True)
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    c.executescript(SCHEMA)
    have = {r[1] for r in c.execute("PRAGMA table_info(msgs)")}
    for col in ("reply TEXT", "reply_ok INTEGER"):
        if col.split()[0] not in have: c.execute("ALTER TABLE msgs ADD COLUMN " + col)
    for tb, col in (("users", "created REAL"), ("users", "created_by TEXT"), ("zl_orders", "approved_by TEXT")):
        if col.split()[0] not in {r[1] for r in c.execute("PRAGMA table_info(%s)" % tb)}: c.execute("ALTER TABLE %s ADD COLUMN %s" % (tb, col))
    try: os.chmod(DB, 0o600)
    except OSError: pass
    return c

def get(name):
    with conn() as c:
        r = c.execute("SELECT body FROM config WHERE name=?", (name,)).fetchone()
    return json.loads(r["body"]) if r else {}

def put(name, data):
    with conn() as c:
        c.execute("INSERT INTO config(name,body) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET body=excluded.body", (name, json.dumps(data)))

def mask(v):
    return "" if not v else "••••" + str(v)[-4:]

def zalo():
    d = get("zalo")
    return {"token": os.environ.get("ZALO_BOT_TOKEN") or d.get("token", ""), "secret": d.get("secret", "")}

def appsheet():
    d = get("appsheet")
    return {"app_id": os.environ.get("APPSHEET_APP_ID") or d.get("app_id", ""), "key": os.environ.get("APPSHEET_API_KEY") or d.get("key", ""),
            "table": d.get("table", "Orders"), "region": d.get("region", "global"), "cols": d.get("cols") or {}}

def add_msg(mid, chat_id, name, text, reply=""):
    """Trả True nếu là tin mới (webhook gửi trùng thì trả False)."""
    with conn() as c:
        n = c.execute("INSERT OR IGNORE INTO msgs(mid,chat_id,name,text,ts,reply) VALUES(?,?,?,?,?,?)", (mid, chat_id, name, text, time.time(), reply)).rowcount
        c.execute("DELETE FROM msgs WHERE id < (SELECT MAX(id) FROM msgs) - 500")
    return n > 0

def mark_reply(mid, ok):
    with conn() as c:
        c.execute("UPDATE msgs SET reply_ok=? WHERE mid=?", (1 if ok else 0, mid))

def msgs_after(i):
    with conn() as c:
        return [dict(r) for r in c.execute("SELECT id,chat_id,name,text,reply,reply_ok FROM msgs WHERE id>? ORDER BY id LIMIT 50", (i,))]

def synced_codes(codes):
    with conn() as c:
        return {r["code"] for r in c.execute("SELECT code FROM synced WHERE code IN (%s)" % ",".join("?" * len(codes)), codes)} if codes else set()

def mark_synced(codes):
    with conn() as c:
        c.executemany("INSERT OR IGNORE INTO synced(code,ts) VALUES(?,?)", [(x, time.time()) for x in codes])


# ---------- Hội thoại, đơn Zalo, tài khoản, nhật ký ----------
def _q(sql, args=(), one=False):
    with conn() as c:
        cur = c.execute(sql, args)
        rows = [dict(r) for r in cur.fetchall()] if cur.description else []
    return (rows[0] if rows else None) if one else rows

def conv(chat, name=""):
    r = _q("SELECT * FROM convs WHERE chat_id=?", (chat,), True)
    if not r:
        _q("INSERT OR IGNORE INTO convs(chat_id,name,updated) VALUES(?,?,?)", (chat, name, time.time()))
        r = _q("SELECT * FROM convs WHERE chat_id=?", (chat,), True)
    elif name and name != r["name"]:
        _q("UPDATE convs SET name=? WHERE chat_id=?", (name, chat)); r["name"] = name
    r["draft"] = json.loads(r["draft"] or "{}")
    return r

def save_conv(chat, **kw):
    if "draft" in kw: kw["draft"] = json.dumps(kw["draft"])
    kw["updated"] = time.time()
    _q("UPDATE convs SET " + ",".join(k + "=?" for k in kw) + " WHERE chat_id=?", (*kw.values(), chat))

def log(chat, direction, text, ok=1, by=""):
    _q("INSERT INTO chat_log(chat_id,dir,text,ts,ok,by) VALUES(?,?,?,?,?,?)", (chat, direction, text, time.time(), ok, by))
    _q("UPDATE convs SET updated=? WHERE chat_id=?", (time.time(), chat))

def inbox():
    return {"convs": _q("SELECT chat_id,name,state,updated FROM convs ORDER BY updated DESC LIMIT 100"),
            "log": _q("SELECT id,chat_id,dir,text,ts,ok,by FROM (SELECT * FROM chat_log ORDER BY id DESC LIMIT 400) ORDER BY id")}

def first_seen(mid):
    with conn() as c:
        return c.execute("INSERT OR IGNORE INTO seen(mid,ts) VALUES(?,?)", (mid, time.time())).rowcount > 0

def add_order(chat, who, phone, addr, items):
    with conn() as c:
        oid = c.execute("INSERT INTO zl_orders(chat_id,who,phone,addr,items,status,created,updated) VALUES(?,?,?,?,?,?,?,?)",
                        (chat, who, phone, addr, json.dumps(items), "Chờ quản lý duyệt", time.time(), time.time())).lastrowid
    touch_customer(chat, who, phone, addr)
    return oid, "ZL%04d" % oid

def orders():
    rows = _q("SELECT * FROM zl_orders ORDER BY id DESC LIMIT 300")
    for r in rows: r["items"] = json.loads(r["items"]); r["code"] = "ZL%04d" % r["id"]
    return rows

def get_order(oid):
    r = _q("SELECT * FROM zl_orders WHERE id=?", (oid,), True)
    if r: r["items"] = json.loads(r["items"]); r["code"] = "ZL%04d" % r["id"]
    return r

def update_order(oid, who, phone, addr, items):
    with conn() as c:
        return c.execute("UPDATE zl_orders SET who=?,phone=?,addr=?,items=?,updated=? WHERE id=?",
                         (who, phone, addr, json.dumps(items), time.time(), oid)).rowcount > 0

def set_status(oid, new, expect, by=""):
    with conn() as c:
        return c.execute("UPDATE zl_orders SET status=?,updated=?,approved_by=CASE WHEN ?!='' THEN ? ELSE approved_by END WHERE id=? AND status=?", (new, time.time(), by, by, oid, expect)).rowcount > 0


# ---------- Hồ sơ khách Zalo (lịch sử, sửa thông tin, đồng bộ với đơn) ----------
OPEN_ST = ("Chờ quản lý duyệt", "Đã xác nhận")      # đơn còn đang xử lý: đổi thông tin khách thì đổi theo

def touch_customer(chat, who="", phone="", addr="", force=False, by=""):
    """Ghi thông tin khách từ đơn. Hồ sơ đã được người sửa tay (manual=1) thì đơn bot tạo sau không ghi đè; force=True là người vừa sửa tay."""
    with conn() as c:
        r = c.execute("SELECT * FROM customers WHERE chat_id=?", (chat,)).fetchone()
        now = time.time()
        if not r:
            c.execute("INSERT INTO customers(chat_id,name,phone,addr,manual,updated,updated_by) VALUES(?,?,?,?,?,?,?)", (chat, who or "", phone or "", addr or "", 1 if force else 0, now, by))
        elif force or not r["manual"]:
            c.execute("UPDATE customers SET name=COALESCE(NULLIF(?,''),name),phone=COALESCE(NULLIF(?,''),phone),addr=COALESCE(NULLIF(?,''),addr),manual=?,updated=?,updated_by=? WHERE chat_id=?",
                      (who or "", phone or "", addr or "", 1 if force else r["manual"], now, by or r["updated_by"], chat))

def customer_list():
    """Mỗi khách một dòng: tên, SĐT, số đơn, tin nhắn gần nhất."""
    rows = _q("""SELECT v.chat_id, v.name, v.state, v.updated,
                        COALESCE(NULLIF(cu.name,''), v.name) AS cname, COALESCE(cu.phone,'') AS phone, COALESCE(cu.addr,'') AS addr,
                        (SELECT COUNT(*) FROM zl_orders o WHERE o.chat_id=v.chat_id) AS n_orders,
                        (SELECT COUNT(*) FROM chat_log l WHERE l.chat_id=v.chat_id AND l.dir='in') AS n_msgs,
                        (SELECT text FROM chat_log l WHERE l.chat_id=v.chat_id AND l.dir='in' ORDER BY l.id DESC LIMIT 1) AS last_text
                 FROM convs v LEFT JOIN customers cu ON cu.chat_id=v.chat_id ORDER BY v.updated DESC LIMIT 300""")
    return rows

def customer_detail(chat):
    cv = _q("SELECT chat_id,name,state,updated FROM convs WHERE chat_id=?", (chat,), True)
    if not cv: return None
    cu = _q("SELECT * FROM customers WHERE chat_id=?", (chat,), True) or {}
    orders = [dict(o, items=json.loads(o["items"]), code="ZL%04d" % o["id"]) for o in _q("SELECT * FROM zl_orders WHERE chat_id=? ORDER BY id DESC", (chat,))]
    last = orders[0] if orders else {}
    prof = {"name": cu.get("name") or last.get("who") or cv["name"] or "", "phone": cu.get("phone") or last.get("phone") or "",
            "addr": cu.get("addr") or last.get("addr") or "", "note": cu.get("note") or "", "manual": bool(cu.get("manual")),
            "updated": cu.get("updated"), "updated_by": cu.get("updated_by") or ""}
    log = _q("SELECT id,dir,text,ts,ok,by FROM chat_log WHERE chat_id=? ORDER BY id DESC LIMIT 500", (chat,))[::-1]
    return {"conv": cv, "profile": prof, "orders": orders, "log": log}

def customer_save(chat, name, phone, addr, note, sync, by):
    """Lưu hồ sơ. sync=True: cập nhật luôn các đơn chưa hoàn thành và bản nháp của bot. Trả về danh sách mã đơn đã đổi."""
    now = time.time()
    with conn() as c:
        c.execute("INSERT INTO customers(chat_id,name,phone,addr,note,manual,updated,updated_by) VALUES(?,?,?,?,?,1,?,?) "
                  "ON CONFLICT(chat_id) DO UPDATE SET name=excluded.name,phone=excluded.phone,addr=excluded.addr,note=excluded.note,manual=1,updated=excluded.updated,updated_by=excluded.updated_by",
                  (chat, name, phone, addr, note, now, by))
        changed = []
        if sync:
            for o in c.execute("SELECT id FROM zl_orders WHERE chat_id=? AND status IN (%s)" % ",".join("?" * len(OPEN_ST)), (chat, *OPEN_ST)).fetchall():
                c.execute("UPDATE zl_orders SET who=?,phone=?,addr=?,updated=? WHERE id=?", (name, phone, addr, now, o["id"]))
                changed.append("ZL%04d" % o["id"])
            cv = c.execute("SELECT draft FROM convs WHERE chat_id=?", (chat,)).fetchone()
            if cv:
                d = json.loads(cv["draft"] or "{}")
                if d.get("items") or d.get("phone") or d.get("addr"):      # bot đang giữ bản nháp: dùng thông tin mới cho đơn sau
                    d.update(who=name, phone=phone, addr=addr)
                    c.execute("UPDATE convs SET draft=? WHERE chat_id=?", (json.dumps(d), chat))
    return changed

def audit(user, action):
    _q("INSERT INTO audit(ts,user,action) VALUES(?,?,?)", (time.time(), user, action))

def fail_count(key, win=300):
    return _q("SELECT COUNT(*) n FROM fails WHERE k=? AND ts>?", (key, time.time() - win), True)["n"]

def add_fail(*keys):
    for k in keys: _q("INSERT INTO fails(k,ts) VALUES(?,?)", (k, time.time()))

def clear_fails(*keys):
    for k in keys: _q("DELETE FROM fails WHERE k=?", (k,))

def user_get(name):
    return _q("SELECT * FROM users WHERE username=? AND active=1", (name,), True)

def user_add(name, pw_hash, role, by=""):
    with conn() as c:
        return c.execute("INSERT OR IGNORE INTO users(username,pw,role,created,created_by) VALUES(?,?,?,?,?)", (name, pw_hash, role, time.time(), by)).rowcount > 0

def users():
    return _q("SELECT username,role,active,created,created_by FROM users ORDER BY username")

def user_set_active(name, active):
    return _q("UPDATE users SET active=? WHERE username=?", (1 if active else 0, name)) is not None

def user_set_pw(name, pw_hash):
    _q("UPDATE users SET pw=? WHERE username=?", (pw_hash, name))

def audit_list(n=200):
    return _q("SELECT ts,user,action FROM audit ORDER BY id DESC LIMIT ?", (n,))

def aliases():
    return {r["alias"]: r["sku"] for r in _q("SELECT alias,sku FROM aliases")}

def alias_add(alias, sku):
    _q("INSERT INTO aliases(alias,sku) VALUES(?,?) ON CONFLICT(alias) DO UPDATE SET sku=excluded.sku", (alias, sku))

def purge(days=90):
    """Xóa nhật ký chat cũ; xóa SĐT/địa chỉ của đơn đã đóng quá hạn (giữ mã đơn và món hàng)."""
    cut = time.time() - days * 86400
    _q("DELETE FROM chat_log WHERE ts<?", (cut,)); _q("DELETE FROM seen WHERE ts<?", (cut,)); _q("DELETE FROM fails WHERE ts<?", (time.time() - 86400,))
    _q("UPDATE zl_orders SET phone='',addr='' WHERE updated<? AND status IN ('Đã hoàn thành','Đã từ chối') AND (phone!='' OR addr!='')", (cut,))
    _q("UPDATE customers SET phone='',addr='' WHERE updated<? AND (phone!='' OR addr!='')", (cut,))
