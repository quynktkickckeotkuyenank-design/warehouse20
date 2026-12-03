"""KẾT NỐI ZALO BOT THẬT (https://bot.zaloplatforms.com)

Luồng nhận tin : khách nhắn Zalo -> Zalo gọi POST /webhook/zalo (kèm header X-Bot-Api-Secret-Token)
                 -> lưu vào DB -> trang web admin hỏi /api/zalo/tin mỗi vài giây và hiện lên.
Luồng gửi tin  : admin gõ trên web -> POST /api/zalo/tra-loi -> gọi sendMessage của Zalo
                 -> chỉ ghi "đã gửi" khi Zalo trả ok=true (nếu lỗi thì hiện lỗi thật).
Token Bot chỉ lưu trong DB trên máy chủ, KHÔNG BAO GIỜ gửi ngược về trình duyệt.
"""
import json
import re
import secrets
import urllib.error
import urllib.request

from flask import Blueprint, jsonify, request

import luu_tru as db
from bao_ve import can_admin, loi

bp = Blueprint("zalo", __name__)
API = "https://bot-api.zaloplatforms.com/bot{token}/{method}"


# ------------------------------------------------------------------ gọi Zalo
def goi_zalo(method, payload=None, timeout=20):
    """Trả về (ok, du_lieu_hoac_loi_tieng_viet). Không bao giờ để lộ token trong thông báo lỗi."""
    token = db.cau_hinh_lay("zalo_token")
    if not token:
        return False, "Chưa nhập Token của Bot ở mục Tích hợp."
    req = urllib.request.Request(
        API.format(token=token, method=method),
        data=json.dumps(payload or {}).encode("utf-8"),
        headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            d = json.loads(r.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as e:
        try:
            d = json.loads(e.read().decode("utf-8", "replace"))
        except Exception:
            return False, "Zalo trả lỗi HTTP %s." % e.code
        if e.code in (401, 403, 404):
            return False, "Zalo từ chối Token (HTTP %s). Hãy kiểm tra lại Token của Bot." % e.code
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        return False, ("Không kết nối được tới Zalo từ máy chủ này (%s). "
                       "Nếu dùng PythonAnywhere gói miễn phí thì đây là giới hạn của gói, xem HUONG_DAN.md mục 6."
                       % type(e).__name__)
    except ValueError:
        return False, "Zalo trả về dữ liệu không đọc được."
    if isinstance(d, dict) and d.get("ok"):
        return True, d.get("result")
    mo_ta = (d.get("description") or d.get("message") or "không rõ lý do") if isinstance(d, dict) else "không rõ lý do"
    return False, "Zalo báo lỗi: %s" % str(mo_ta)[:200]


def _che(token):
    return ("••••" + token[-4:]) if token and len(token) >= 8 else ""


def _base_url():
    return db.cau_hinh_lay("zalo_base_url")


def _webhook_url():
    b = _base_url()
    return (b + "/webhook/zalo") if b else ""


def chuan_hoa_base(s):
    s = (s or "").strip().rstrip("/")
    s = re.sub(r"/webhook/zalo$", "", s)
    if not re.fullmatch(r"https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(:\d{2,5})?(/[A-Za-z0-9._~/-]*)?", s):
        raise db.LoiNghiepVu("Địa chỉ web phải bắt đầu bằng https:// và là tên miền thật, ví dụ https://tenban.pythonanywhere.com")
    return s


# ------------------------------------------------------------------ lưu tin
def _luu_den(chat_id, ten, text, ma, luc_ms=None):
    """Lưu tin khách gửi tới. Trả về id, hoặc None nếu đã có (Zalo gửi trùng)."""
    chat_id = str(chat_id)[:64]
    ten = db.sach_ten(ten) or "Khách Zalo"
    text = str(text or "")[:2000]
    luc = db.bay_gio()
    with db.kn() as c:
        with db.ghi(c):
            if c.execute("SELECT 1 FROM zalo_tin_nhan WHERE ma_tin=?", (ma,)).fetchone():
                return None
            i = c.execute("INSERT INTO zalo_tin_nhan(chat_id,ma_tin,huong,noi_dung,luc,tt) VALUES(?,?,?,?,?,'DA_NHAN')",
                          (chat_id, ma, "DEN", text, luc)).lastrowid
            c.execute("INSERT INTO zalo_hoi_thoai(chat_id,ten,cuoi_luc,cuoi_noi_dung,chua_doc) VALUES(?,?,?,?,1) "
                      "ON CONFLICT(chat_id) DO UPDATE SET ten=excluded.ten, cuoi_luc=excluded.cuoi_luc, "
                      "cuoi_noi_dung=excluded.cuoi_noi_dung, chua_doc=chua_doc+1",
                      (chat_id, ten, luc, text[:60]))
            return i


def xu_ly_cap_nhat(body):
    """Đọc một sự kiện Zalo (từ webhook hoặc getUpdates). Trả về số tin mới được lưu."""
    if not isinstance(body, dict):
        return 0
    r = body.get("result", body)
    if not isinstance(r, dict):
        return 0
    m = r.get("message")
    if not isinstance(m, dict):
        return 0
    text = m.get("text")
    chat = (m.get("chat") or {}).get("id")
    if not text or not chat:
        return 0  # ảnh, sticker... chưa hỗ trợ
    nguoi = m.get("from") or {}
    ma = "in-" + str(m.get("message_id") or "%s-%s" % (chat, m.get("date")))
    return 1 if _luu_den(chat, nguoi.get("display_name"), text, ma[:100]) else 0


# ------------------------------------------------------------------ webhook công khai (Zalo gọi vào)
@bp.post("/webhook/zalo")
def webhook():
    mong_doi = db.cau_hinh_lay("zalo_secret")
    gui = request.headers.get("X-Bot-Api-Secret-Token", "")
    if not mong_doi or not secrets.compare_digest(gui, mong_doi):
        return "", 403
    if request.content_length and request.content_length > 100_000:
        return "", 413
    xu_ly_cap_nhat(request.get_json(silent=True))
    return jsonify(ok=True)  # luôn trả 200 nhanh để Zalo không gửi lại


# ------------------------------------------------------------------ cấu hình (admin)
@bp.get("/api/zalo/cau-hinh")
@can_admin
def lay_cau_hinh():
    t = db.cau_hinh_lay("zalo_token")
    return jsonify(co_token=bool(t), token_che=_che(t), base_url=_base_url(), webhook_url=_webhook_url(),
                   dang_dat_webhook=db.cau_hinh_lay("zalo_webhook") == "1", ten_bot=db.cau_hinh_lay("zalo_ten_bot"))


@bp.post("/api/zalo/cau-hinh")
@can_admin
def luu_cau_hinh():
    d = request.get_json(silent=True) or {}
    kv = {}
    if "token" in d and str(d["token"]).strip():
        t = str(d["token"]).strip()
        if not re.fullmatch(r"[A-Za-z0-9:_-]{20,200}", t):
            raise db.LoiNghiepVu("Token không đúng định dạng (chỉ gồm chữ, số, dấu hai chấm, gạch ngang, gạch dưới).")
        kv["zalo_token"] = t
        kv["zalo_webhook"] = "0"
    if "base_url" in d:
        kv["zalo_base_url"] = chuan_hoa_base(d["base_url"]) if str(d["base_url"]).strip() else ""
        kv["zalo_webhook"] = "0"
    if kv:
        db.cau_hinh_ghi(**kv)
    return lay_cau_hinh()


@bp.post("/api/zalo/kiem-tra")
@can_admin
def kiem_tra():
    ok, kq = goi_zalo("getMe")
    if not ok:
        return loi(kq, 502)
    ten = db.sach_ten((kq or {}).get("display_name") or (kq or {}).get("account_name") or "")
    db.cau_hinh_ghi(zalo_ten_bot=ten)
    return jsonify(ok=True, ten=ten)


@bp.post("/api/zalo/dat-webhook")
@can_admin
def dat_webhook():
    url = _webhook_url()
    if not url:
        raise db.LoiNghiepVu("Hãy nhập địa chỉ web công khai của bạn trước (ô Địa chỉ web).")
    bi_mat = db.cau_hinh_lay("zalo_secret") or secrets.token_hex(24)
    db.cau_hinh_ghi(zalo_secret=bi_mat)
    ok, kq = goi_zalo("setWebhook", {"url": url, "secret_token": bi_mat})
    if not ok:
        return loi(kq, 502)
    db.cau_hinh_ghi(zalo_webhook="1")
    return jsonify(ok=True, webhook_url=url)


@bp.post("/api/zalo/go-webhook")
@can_admin
def go_webhook():
    ok, kq = goi_zalo("deleteWebhook")
    if not ok:
        return loi(kq, 502)
    db.cau_hinh_ghi(zalo_webhook="0")
    return jsonify(ok=True)


@bp.post("/api/zalo/keo-tin")
@can_admin
def keo_tin():
    """Cách dự phòng khi chưa đặt webhook: máy chủ chủ động hỏi Zalo có tin mới không (getUpdates)."""
    if db.cau_hinh_lay("zalo_webhook") == "1":
        raise db.LoiNghiepVu("Đang dùng webhook nên không kéo tin thủ công được. Bấm 'Gỡ webhook' nếu muốn kéo tin.")
    ok, kq = goi_zalo("getUpdates", {"timeout": 1}, timeout=25)
    if not ok:
        return loi(kq, 502)
    ds = kq if isinstance(kq, list) else ([kq] if isinstance(kq, dict) and kq else [])
    return jsonify(ok=True, moi=sum(xu_ly_cap_nhat(u) for u in ds))


# ------------------------------------------------------------------ hộp thư cho giao diện web
def _hang(r):
    return {"id": r["id"], "ma": r["ma_tin"], "c": r["chat_id"], "h": r["huong"], "t": r["noi_dung"], "luc": r["luc"],
            "tt": r["tt"], "loi": r["loi"] or ""}


@bp.get("/api/zalo/tin")
@can_admin
def danh_sach_tin():
    sau = request.args.get("sau", "0")
    sau = int(sau) if sau.isdigit() else 0
    with db.kn() as c:
        if sau == 0:
            rows = c.execute("SELECT * FROM (SELECT * FROM zalo_tin_nhan ORDER BY id DESC LIMIT 800) ORDER BY id").fetchall()
        else:
            rows = c.execute("SELECT * FROM zalo_tin_nhan WHERE id>? ORDER BY id LIMIT 500", (sau,)).fetchall()
        # tin gửi đi đổi trạng thái sau khi gửi: luôn trả lại các tin gửi gần đây để giao diện cập nhật
        gan = [] if sau == 0 else c.execute(
            "SELECT * FROM zalo_tin_nhan WHERE id<=? AND huong!='DEN' ORDER BY id DESC LIMIT 30", (sau,)).fetchall()
        ht = c.execute("SELECT chat_id,ten,cuoi_luc,cuoi_noi_dung,chua_doc FROM zalo_hoi_thoai ORDER BY cuoi_luc DESC LIMIT 200").fetchall()
        xu_ly = int(db.cau_hinh_lay("zalo_xu_ly", "0") or 0)
    return jsonify(tin=[_hang(r) for r in rows], cap_nhat=[_hang(r) for r in gan],
                   hoi_thoai=[{"c": h["chat_id"], "ten": h["ten"], "luc": h["cuoi_luc"], "t": h["cuoi_noi_dung"],
                               "chua_doc": h["chua_doc"]} for h in ht], da_xu_ly=xu_ly)


@bp.post("/api/zalo/xu-ly")
@can_admin
def danh_dau_xu_ly():
    """Giành quyền xử lý tin đến số N (để mở 2 tab admin cũng không tạo trùng đơn). Trả ok=true nếu tab này được xử lý."""
    n = (request.get_json(silent=True) or {}).get("id")
    if not isinstance(n, int) or n < 1:
        return loi("Thiếu số tin.")
    with db.kn() as c:
        with db.ghi(c):
            r = c.execute("SELECT gia_tri FROM cau_hinh WHERE khoa='zalo_xu_ly'").fetchone()
            cur = int(r["gia_tri"]) if r and r["gia_tri"] else 0
            if n <= cur:
                return jsonify(ok=False)
            c.execute("INSERT INTO cau_hinh(khoa,gia_tri) VALUES('zalo_xu_ly',?) "
                      "ON CONFLICT(khoa) DO UPDATE SET gia_tri=excluded.gia_tri", (str(n),))
    return jsonify(ok=True)


@bp.post("/api/zalo/doc")
@can_admin
def da_doc():
    cid = str((request.get_json(silent=True) or {}).get("c", ""))[:64]
    with db.kn() as c:
        with db.ghi(c):
            c.execute("UPDATE zalo_hoi_thoai SET chua_doc=0 WHERE chat_id=?", (cid,))
    return jsonify(ok=True)


@bp.post("/api/zalo/tra-loi")
@can_admin
def tra_loi():
    d = request.get_json(silent=True) or {}
    chat = str(d.get("c", ""))[:64]
    text = str(d.get("t", "")).strip()
    nonce = re.sub(r"[^A-Za-z0-9]", "", str(d.get("nonce", "")))[:40]
    tu = "DI_B" if d.get("tu") == "bot" else "DI_A"
    if not chat or not text or not nonce:
        raise db.LoiNghiepVu("Thiếu người nhận, nội dung hoặc mã tin.")
    if len(text) > 2000:
        raise db.LoiNghiepVu("Tin quá dài (tối đa 2000 ký tự).")
    ma = "out-" + nonce
    with db.kn() as c:
        with db.ghi(c):
            if not c.execute("SELECT 1 FROM zalo_hoi_thoai WHERE chat_id=?", (chat,)).fetchone():
                raise db.LoiNghiepVu("Chưa có cuộc trò chuyện này (khách phải nhắn cho bot trước).")
            cu = c.execute("SELECT * FROM zalo_tin_nhan WHERE ma_tin=?", (ma,)).fetchone()
            if cu:  # bấm gửi 2 lần: không gửi lại
                return jsonify(tin=_hang(cu), trung=True)
            i = c.execute("INSERT INTO zalo_tin_nhan(chat_id,ma_tin,huong,noi_dung,luc,tt) VALUES(?,?,?,?,?,'DANG_GUI')",
                          (chat, ma, tu, text, db.bay_gio())).lastrowid
    ok, kq = goi_zalo("sendMessage", {"chat_id": chat, "text": text})
    with db.kn() as c:
        with db.ghi(c):
            c.execute("UPDATE zalo_tin_nhan SET tt=?, loi=? WHERE id=?",
                      ("DA_GUI" if ok else "GUI_LOI", None if ok else str(kq)[:300], i))
        r = c.execute("SELECT * FROM zalo_tin_nhan WHERE id=?", (i,)).fetchone()
    return jsonify(tin=_hang(r))
