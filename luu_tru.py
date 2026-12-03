"""LƯU TRỮ (SQLite): tài khoản, việc đã giao cho picker, dấu tích đã lấy.
File này CHỈ lo dữ liệu. Không có giao diện ở đây.
- Mật khẩu được băm (không lưu mật khẩu thật).
- Đăng nhập sai nhiều lần sẽ bị khóa tạm thời.
"""
import json
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from werkzeug.security import check_password_hash, generate_password_hash

DB = os.environ.get("SW_DB") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "instance", "sw.db")
VN = timezone(timedelta(hours=7))


class LoiNghiepVu(Exception):
    """Lỗi người dùng nhìn thấy được (nội dung là câu tiếng Việt)."""


def bay_gio():
    return datetime.now(VN).strftime("%Y-%m-%d %H:%M:%S")


@contextmanager
def kn():
    os.makedirs(os.path.dirname(DB), exist_ok=True)
    c = sqlite3.connect(DB, timeout=15, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    try:
        yield c
    finally:
        c.close()


@contextmanager
def ghi(c):
    c.execute("BEGIN IMMEDIATE")
    try:
        yield
        c.execute("COMMIT")
    except BaseException:
        c.execute("ROLLBACK")
        raise


SCHEMA = """
CREATE TABLE IF NOT EXISTS nguoi_dung(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ten_dn TEXT UNIQUE NOT NULL,
  ho_ten TEXT NOT NULL,
  vai_tro TEXT NOT NULL CHECK(vai_tro IN ('admin','picker')),
  mat_khau_bam TEXT NOT NULL,
  hoat_dong INTEGER NOT NULL DEFAULT 1,
  mau INTEGER NOT NULL DEFAULT 0,
  tao_luc TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS viec(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  picker_id INTEGER NOT NULL REFERENCES nguoi_dung(id),
  s_json TEXT NOT NULL,
  don TEXT,
  trang_thai TEXT NOT NULL DEFAULT 'DANG_LAM',   -- DANG_LAM / XONG / HUY / THAY_THE
  tao_luc TEXT NOT NULL,
  tao_boi INTEGER,
  xong_luc TEXT
);
CREATE TABLE IF NOT EXISTS viec_tick(
  viec_id INTEGER NOT NULL REFERENCES viec(id),
  sku TEXT NOT NULL,
  luc TEXT NOT NULL,
  PRIMARY KEY(viec_id, sku)
);
CREATE TABLE IF NOT EXISTS dang_nhap_loi(
  id INTEGER PRIMARY KEY AUTOINCREMENT, ten_dn TEXT NOT NULL, luc TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cau_hinh(khoa TEXT PRIMARY KEY, gia_tri TEXT);
CREATE TABLE IF NOT EXISTS trang_thai(id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL, luc TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS zalo_hoi_thoai(
  chat_id TEXT PRIMARY KEY, ten TEXT, cuoi_luc TEXT, cuoi_noi_dung TEXT, chua_doc INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS zalo_tin_nhan(
  id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id TEXT NOT NULL, ma_tin TEXT UNIQUE,
  huong TEXT NOT NULL,                       -- DEN (khách gửi) / DI (admin trả lời)
  noi_dung TEXT, luc TEXT NOT NULL,
  tt TEXT, loi TEXT);                        -- tt: DA_NHAN / DANG_GUI / DA_GUI / GUI_LOI
CREATE INDEX IF NOT EXISTS ix_zalo_chat ON zalo_tin_nhan(chat_id, id);
CREATE TABLE IF NOT EXISTS appsheet_don(
  ma TEXT PRIMARY KEY, json TEXT NOT NULL, bam TEXT NOT NULL, nhan_luc TEXT NOT NULL, cap_nhat_luc TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS appsheet_nhat_ky(
  id INTEGER PRIMARY KEY AUTOINCREMENT, luc TEXT NOT NULL, ket_qua TEXT NOT NULL,   -- OK / LOI
  so_ban_ghi INTEGER DEFAULT 0, so_don INTEGER DEFAULT 0, so_moi INTEGER DEFAULT 0,
  so_cap_nhat INTEGER DEFAULT 0, so_trung INTEGER DEFAULT 0, so_loi INTEGER DEFAULT 0, chi_tiet TEXT);
CREATE INDEX IF NOT EXISTS ix_viec_picker ON viec(picker_id, id);
"""


def khoi_tao():
    with kn() as c:
        c.executescript(SCHEMA)


def sach_ten(s):
    return re.sub(r"[<>&\"'`\\]", "", str(s or "")).strip()[:20]


# ------------------------------------------------------------------ tài khoản
def tao_nguoi_dung(ten_dn, ho_ten, vai_tro, mat_khau, mau=0):
    ten_dn = (ten_dn or "").strip().lower()
    if not re.fullmatch(r"[a-z0-9._-]{3,30}", ten_dn):
        raise LoiNghiepVu("Tên đăng nhập gồm 3–30 ký tự: chữ thường không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.")
    ho_ten = sach_ten(ho_ten)
    if not ho_ten:
        raise LoiNghiepVu("Hãy nhập tên hiển thị.")
    if not (6 <= len(mat_khau or "") <= 100):
        raise LoiNghiepVu("Mật khẩu cần từ 6 đến 100 ký tự.")
    mau = int(mau) % 6 if str(mau).lstrip("-").isdigit() else 0
    with kn() as c:
        with ghi(c):
            if c.execute("SELECT 1 FROM nguoi_dung WHERE ten_dn=?", (ten_dn,)).fetchone():
                raise LoiNghiepVu("Tên đăng nhập này đã được dùng.")
            if vai_tro == "picker" and c.execute(
                    "SELECT 1 FROM nguoi_dung WHERE vai_tro='picker' AND hoat_dong=1 AND lower(ho_ten)=lower(?)",
                    (ho_ten,)).fetchone():
                raise LoiNghiepVu("Tên hiển thị này đã có picker dùng.")
            nid = c.execute(
                "INSERT INTO nguoi_dung(ten_dn,ho_ten,vai_tro,mat_khau_bam,mau,tao_luc) VALUES(?,?,?,?,?,?)",
                (ten_dn, ho_ten, vai_tro, generate_password_hash(mat_khau), mau, bay_gio())).lastrowid
    return {"id": nid, "n": ho_ten, "u": ten_dn, "ci": mau}


def lay_nguoi_dung(uid):
    with kn() as c:
        return c.execute("SELECT * FROM nguoi_dung WHERE id=? AND hoat_dong=1", (uid,)).fetchone()


def ds_picker():
    with kn() as c:
        return [{"id": r["id"], "n": r["ho_ten"], "u": r["ten_dn"], "ci": r["mau"]} for r in c.execute(
            "SELECT * FROM nguoi_dung WHERE vai_tro='picker' AND hoat_dong=1 ORDER BY id")]


def doi_mat_khau(uid, mat_khau):
    if not (6 <= len(mat_khau or "") <= 100):
        raise LoiNghiepVu("Mật khẩu cần từ 6 đến 100 ký tự.")
    with kn() as c:
        with ghi(c):
            n = c.execute("UPDATE nguoi_dung SET mat_khau_bam=? WHERE id=? AND vai_tro='picker' AND hoat_dong=1",
                          (generate_password_hash(mat_khau), uid)).rowcount
            if not n:
                raise LoiNghiepVu("Không tìm thấy picker.")


def xoa_picker(uid):
    """Khóa tài khoản (giữ lại lịch sử) và hủy việc đang giao."""
    with kn() as c:
        with ghi(c):
            n = c.execute("UPDATE nguoi_dung SET hoat_dong=0 WHERE id=? AND vai_tro='picker' AND hoat_dong=1", (uid,)).rowcount
            if not n:
                raise LoiNghiepVu("Không tìm thấy picker.")
            c.execute("UPDATE viec SET trang_thai='HUY' WHERE picker_id=? AND trang_thai='DANG_LAM'", (uid,))


_DUMMY = generate_password_hash("khong-ai-dung-mat-khau-nay")


def xac_thuc(ten_dn, mat_khau):
    ten_dn = (ten_dn or "").strip().lower()[:40]
    with kn() as c:
        moc = (datetime.now(VN) - timedelta(minutes=10)).strftime("%Y-%m-%d %H:%M:%S")
        c.execute("DELETE FROM dang_nhap_loi WHERE luc < ?", (moc,))
        if c.execute("SELECT COUNT(*) FROM dang_nhap_loi WHERE ten_dn=?", (ten_dn,)).fetchone()[0] >= 8:
            raise LoiNghiepVu("Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 10 phút.")
        u = c.execute("SELECT * FROM nguoi_dung WHERE ten_dn=? AND hoat_dong=1", (ten_dn,)).fetchone()
        ok = check_password_hash(u["mat_khau_bam"] if u else _DUMMY, mat_khau or "")
        if u and ok:
            c.execute("DELETE FROM dang_nhap_loi WHERE ten_dn=?", (ten_dn,))
            return u
        c.execute("INSERT INTO dang_nhap_loi(ten_dn,luc) VALUES(?,?)", (ten_dn, bay_gio()))
        return None


# ------------------------------------------------------------------ việc giao cho picker
def _lam_sach_s(s):
    if not isinstance(s, dict) or not s or len(s) > 60:
        raise LoiNghiepVu("Lộ trình không có điểm lấy hàng nào.")
    kq = {}
    for k, v in s.items():
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,20}", str(k)) or isinstance(v, bool) or not isinstance(v, int) or not (1 <= v <= 9999):
            raise LoiNghiepVu("Dữ liệu lộ trình không hợp lệ.")
        kq[str(k)] = v
    return kq


def giao_viec(picker_id, s, don, admin_id):
    s = _lam_sach_s(s)
    don = re.sub(r"[^A-Za-z0-9, ]", "", str(don or ""))[:80]
    with kn() as c:
        with ghi(c):
            if not c.execute("SELECT 1 FROM nguoi_dung WHERE id=? AND vai_tro='picker' AND hoat_dong=1", (picker_id,)).fetchone():
                raise LoiNghiepVu("Picker không tồn tại hoặc đã bị xóa.")
            thay = c.execute("UPDATE viec SET trang_thai='THAY_THE' WHERE picker_id=? AND trang_thai='DANG_LAM'", (picker_id,)).rowcount
            vid = c.execute("INSERT INTO viec(picker_id,s_json,don,tao_luc,tao_boi) VALUES(?,?,?,?,?)",
                            (picker_id, json.dumps(s), don, bay_gio(), admin_id)).lastrowid
    return {"id": vid, "thay_the": thay}


def viec_hien_tai(picker_id, mau=0):
    with kn() as c:
        v = c.execute("SELECT * FROM viec WHERE picker_id=? AND trang_thai IN ('DANG_LAM','XONG') ORDER BY id DESC LIMIT 1",
                      (picker_id,)).fetchone()
        if not v:
            return None
        done = [r["sku"] for r in c.execute("SELECT sku FROM viec_tick WHERE viec_id=?", (v["id"],))]
        return {"id": v["id"], "s": json.loads(v["s_json"]), "o": v["don"] or "", "ci": mau, "done": done, "xong": v["trang_thai"] == "XONG"}


def tick(viec_id, picker_id, sku, done):
    with kn() as c:
        with ghi(c):
            v = c.execute("SELECT * FROM viec WHERE id=? AND picker_id=? AND trang_thai IN ('DANG_LAM','XONG')",
                          (viec_id, picker_id)).fetchone()
            if not v:
                raise LoiNghiepVu("Việc này không còn hiệu lực (có thể admin đã giao việc mới). Hãy tải lại trang.")
            s = json.loads(v["s_json"])
            if sku not in s:
                raise LoiNghiepVu("Điểm lấy hàng không thuộc lộ trình này.")
            if done:
                c.execute("INSERT OR IGNORE INTO viec_tick(viec_id,sku,luc) VALUES(?,?,?)", (viec_id, sku, bay_gio()))
            else:
                c.execute("DELETE FROM viec_tick WHERE viec_id=? AND sku=?", (viec_id, sku))
            n = c.execute("SELECT COUNT(*) FROM viec_tick WHERE viec_id=?", (viec_id,)).fetchone()[0]
            xong = n >= len(s)
            c.execute("UPDATE viec SET trang_thai=?, xong_luc=? WHERE id=?",
                      ("XONG" if xong else "DANG_LAM", bay_gio() if xong else None, viec_id))
    return {"xong_so": n, "tong": len(s)}


def ds_viec(gioi_han=40):
    with kn() as c:
        rows = c.execute(
            "SELECT v.*, u.ho_ten, (SELECT COUNT(*) FROM viec_tick t WHERE t.viec_id=v.id) AS xong_so "
            "FROM viec v JOIN nguoi_dung u ON u.id=v.picker_id ORDER BY v.id DESC LIMIT ?", (gioi_han,)).fetchall()
        return [{"id": r["id"], "picker": r["ho_ten"], "o": r["don"], "tong": len(json.loads(r["s_json"])),
                 "xong": r["xong_so"], "tt": r["trang_thai"], "tao_luc": r["tao_luc"]} for r in rows]


def huy_viec(viec_id):
    with kn() as c:
        with ghi(c):
            if not c.execute("UPDATE viec SET trang_thai='HUY' WHERE id=? AND trang_thai='DANG_LAM'", (viec_id,)).rowcount:
                raise LoiNghiepVu("Không hủy được: việc đã xong, đã hủy hoặc không tồn tại.")


# ------------------------------------------------------------------ cấu hình (token, khóa API...) và trạng thái web
def cau_hinh_lay(khoa, mac_dinh=""):
    with kn() as c:
        r = c.execute("SELECT gia_tri FROM cau_hinh WHERE khoa=?", (khoa,)).fetchone()
        return r["gia_tri"] if r and r["gia_tri"] is not None else mac_dinh


def cau_hinh_ghi(**kv):
    with kn() as c:
        with ghi(c):
            for k, v in kv.items():
                c.execute("INSERT INTO cau_hinh(khoa,gia_tri) VALUES(?,?) ON CONFLICT(khoa) DO UPDATE SET gia_tri=excluded.gia_tri",
                          (k, v))


def trang_thai_lay():
    with kn() as c:
        r = c.execute("SELECT json FROM trang_thai WHERE id=1").fetchone()
        return json.loads(r["json"]) if r else None


def trang_thai_ghi(chuoi):
    if len(chuoi) > 4_000_000:
        raise LoiNghiepVu("Dữ liệu quá lớn để lưu.")
    json.loads(chuoi)  # phải là JSON hợp lệ
    with kn() as c:
        with ghi(c):
            c.execute("INSERT INTO trang_thai(id,json,luc) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json, luc=excluded.luc",
                      (chuoi, bay_gio()))
