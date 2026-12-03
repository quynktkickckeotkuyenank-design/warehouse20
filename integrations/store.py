"""Lưu cấu hình (token/key) và tin nhắn Zalo vào SQLite phía máy chủ. Không bao giờ trả khóa đầy đủ về trình duyệt."""
import json, os, sqlite3, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.environ.get("DB_PATH") or os.path.join(ROOT, "data", "warehouse.db")
SCHEMA = """
CREATE TABLE IF NOT EXISTS config(name TEXT PRIMARY KEY, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY AUTOINCREMENT, mid TEXT UNIQUE, chat_id TEXT, name TEXT, text TEXT, ts REAL);
CREATE TABLE IF NOT EXISTS synced(code TEXT PRIMARY KEY, ts REAL);
"""

def conn():
    os.makedirs(os.path.dirname(DB), exist_ok=True)
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    c.executescript(SCHEMA)
    have = {r[1] for r in c.execute("PRAGMA table_info(msgs)")}
    for col in ("reply TEXT", "reply_ok INTEGER"):
        if col.split()[0] not in have: c.execute("ALTER TABLE msgs ADD COLUMN " + col)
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
