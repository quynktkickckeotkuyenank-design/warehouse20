"""KẾT NỐI APPSHEET (chỉ ĐỌC đơn hàng về web)

Có 2 cách, chọn 1 trong mục Tích hợp:
 A) API AppSheet  : cần gói Enterprise của AppSheet (AppSheet ghi rõ API chỉ hỗ trợ gói Enterprise).
                    Nếu bạn không có gói này, hãy dùng cách B.
 B) Google Sheet  : AppSheet thường lưu dữ liệu trong 1 Google Sheet. Bạn bấm Tệp > Chia sẻ > Công bố lên web >
                    chọn đúng trang tính, định dạng CSV, rồi dán link vào web. Miễn phí, chỉ đọc.
Web chỉ đọc, không ghi ngược lại AppSheet. Khóa API chỉ lưu trên máy chủ, không trả về trình duyệt.
"""
import csv
import hashlib
import io
import json
import re
import urllib.error
import urllib.request

from flask import Blueprint, jsonify, request

import luu_tru as db
from bao_ve import can_admin, loi

bp = Blueprint("appsheet", __name__, url_prefix="/api/appsheet")

COT = ["cot_ma", "cot_nguoi", "cot_sdt", "cot_dia_chi", "cot_sku", "cot_sl"]
MAC_DINH = {"cot_ma": "Ma don", "cot_nguoi": "Nguoi mua", "cot_sdt": "So dien thoai",
            "cot_dia_chi": "Dia chi", "cot_sku": "SKU", "cot_sl": "So luong"}


def _ten_cot(s):
    return re.sub(r"[\x00-\x1f]", "", str(s or "")).strip()[:60]


def _lay(khoa, mac=""):
    return db.cau_hinh_lay("as_" + khoa, mac)


def _doc_cau_hinh_cot():
    return {k: _lay(k, MAC_DINH[k]) or MAC_DINH[k] for k in COT}


@bp.get("/cau-hinh")
@can_admin
def lay_cau_hinh():
    k = _lay("key")
    return jsonify(nguon=_lay("nguon", "sheet"), app_id=_lay("app_id"), bang=_lay("bang"), co_key=bool(k),
                   key_che=("••••" + k[-4:]) if len(k) >= 8 else "", sheet_url=_lay("sheet_url"),
                   cot=_doc_cau_hinh_cot(), nhat_ky=_nhat_ky())


@bp.post("/cau-hinh")
@can_admin
def luu_cau_hinh():
    d = request.get_json(silent=True) or {}
    kv = {}
    if d.get("nguon") in ("appsheet", "sheet"):
        kv["as_nguon"] = d["nguon"]
    if "app_id" in d:
        a = str(d["app_id"]).strip()
        if a and not re.fullmatch(r"[0-9A-Za-z-]{20,60}", a):
            raise db.LoiNghiepVu("App ID chưa đúng định dạng (dạng 8-4-4-4-12 ký tự, lấy trong AppSheet > Settings > Integrations).")
        kv["as_app_id"] = a
    if "bang" in d:
        kv["as_bang"] = _ten_cot(d["bang"])
    if str(d.get("key", "")).strip():
        k = str(d["key"]).strip()
        if not re.fullmatch(r"[A-Za-z0-9_-]{10,100}", k):
            raise db.LoiNghiepVu("API Key chưa đúng định dạng.")
        kv["as_key"] = k
    if "sheet_url" in d:
        u = str(d["sheet_url"]).strip()
        if u and not re.fullmatch(r"https://docs\.google\.com/spreadsheets/[A-Za-z0-9_/.?=&%#-]{10,500}", u):
            raise db.LoiNghiepVu("Link phải là link Google Sheet đã 'Công bố lên web' dạng CSV (bắt đầu bằng https://docs.google.com/spreadsheets/).")
        kv["as_sheet_url"] = u
    for k in COT:
        if k in (d.get("cot") or {}):
            kv["as_" + k] = _ten_cot(d["cot"][k])
    if kv:
        db.cau_hinh_ghi(**kv)
    return lay_cau_hinh()


# ------------------------------------------------------------------ lấy dữ liệu thô
def _mo(req, timeout=25):
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read(8_000_000).decode("utf-8-sig", "replace")
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise db.LoiNghiepVu("Bị từ chối (HTTP %s): khóa sai, link chưa công bố, hoặc gói AppSheet của bạn không hỗ trợ API (chỉ gói Enterprise)." % e.code)
        raise db.LoiNghiepVu("Máy chủ trả lỗi HTTP %s." % e.code)
    except (urllib.error.URLError, TimeoutError, OSError):
        raise db.LoiNghiepVu("Không kết nối được từ máy chủ này. Nếu dùng PythonAnywhere gói miễn phí thì đây là giới hạn của gói, xem HUONG_DAN.md mục 6.")


def _hang_appsheet():
    app, bang, key = _lay("app_id"), _lay("bang"), _lay("key")
    if not (app and bang and key):
        raise db.LoiNghiepVu("Cần nhập đủ App ID, Tên bảng và API Key.")
    url = "https://www.appsheet.com/api/v2/apps/%s/tables/%s/Action" % (app, urllib.request.quote(bang, safe=""))
    req = urllib.request.Request(url, data=json.dumps({"Action": "Find", "Properties": {"Locale": "en-US"}, "Rows": []}).encode(),
                                 headers={"Content-Type": "application/json", "ApplicationAccessKey": key}, method="POST")
    txt = _mo(req)
    if not txt.strip():
        return []
    try:
        d = json.loads(txt)
    except ValueError:
        raise db.LoiNghiepVu("AppSheet trả về dữ liệu không đọc được.")
    if isinstance(d, dict):
        d = d.get("Rows") or d.get("rows") or []
    if not isinstance(d, list):
        raise db.LoiNghiepVu("AppSheet trả về định dạng lạ.")
    return [r for r in d if isinstance(r, dict)]


def _hang_sheet():
    u = _lay("sheet_url")
    if not u:
        raise db.LoiNghiepVu("Chưa nhập link Google Sheet (CSV).")
    txt = _mo(urllib.request.Request(u, headers={"User-Agent": "SmartWarehouse"}))
    if txt.lstrip().lower().startswith("<!doctype html") or "<html" in txt[:200].lower():
        raise db.LoiNghiepVu("Link trả về trang web chứ không phải CSV. Hãy 'Công bố lên web' đúng trang tính và chọn định dạng CSV.")
    return list(csv.DictReader(io.StringIO(txt)))


# ------------------------------------------------------------------ gom thành đơn
def gom_don(rows, cot):
    """Mỗi dòng = 1 mặt hàng của 1 đơn. Gom theo mã đơn. Trả về (danh sách đơn, số dòng lỗi)."""
    don, loi_dong = {}, 0
    for r in rows:
        ma = str(r.get(cot["cot_ma"], "")).strip()
        sku = str(r.get(cot["cot_sku"], "")).strip().upper()
        try:
            sl = int(float(str(r.get(cot["cot_sl"], "")).replace(",", ".").strip()))
        except ValueError:
            sl = 0
        if not re.fullmatch(r"[A-Za-z0-9_.-]{1,30}", ma) or not re.fullmatch(r"[A-Z0-9_.-]{2,20}", sku) or not (0 < sl <= 9999):
            loi_dong += 1
            continue
        o = don.setdefault(ma, {"ma": ma, "nguoi": "", "sdt": "", "dia_chi": "", "it": {}})
        o["nguoi"] = o["nguoi"] or db.sach_ten(r.get(cot["cot_nguoi"], ""))
        o["sdt"] = o["sdt"] or re.sub(r"[^0-9+ ]", "", str(r.get(cot["cot_sdt"], "")))[:15]
        o["dia_chi"] = o["dia_chi"] or re.sub(r"[<>&\"'`\\]", "", str(r.get(cot["cot_dia_chi"], "")))[:120].strip()
        o["it"][sku] = o["it"].get(sku, 0) + sl
    return list(don.values()), loi_dong


def _nhat_ky(n=8):
    with db.kn() as c:
        return [dict(r) for r in c.execute("SELECT luc,ket_qua,so_ban_ghi,so_don,so_moi,so_cap_nhat,so_trung,so_loi,chi_tiet "
                                           "FROM appsheet_nhat_ky ORDER BY id DESC LIMIT ?", (n,))]


def _ghi_nk(ket_qua, **kw):
    cot = ["so_ban_ghi", "so_don", "so_moi", "so_cap_nhat", "so_trung", "so_loi", "chi_tiet"]
    with db.kn() as c:
        with db.ghi(c):
            c.execute("INSERT INTO appsheet_nhat_ky(luc,ket_qua," + ",".join(cot) + ") VALUES(?,?," + ",".join("?" * len(cot)) + ")",
                      [db.bay_gio(), ket_qua] + [kw.get(k, 0 if k != "chi_tiet" else "") for k in cot])


@bp.post("/dong-bo")
@can_admin
def dong_bo():
    nguon = _lay("nguon", "sheet")
    try:
        rows = _hang_appsheet() if nguon == "appsheet" else _hang_sheet()
    except db.LoiNghiepVu as e:
        _ghi_nk("LOI", chi_tiet=str(e)[:300])
        raise
    ds, so_loi = gom_don(rows, _doc_cau_hinh_cot())
    moi = cap_nhat = trung = 0
    with db.kn() as c:
        with db.ghi(c):
            for o in ds:
                j = json.dumps(o, sort_keys=True, ensure_ascii=False)
                b = hashlib.sha256(j.encode()).hexdigest()
                cu = c.execute("SELECT bam FROM appsheet_don WHERE ma=?", (o["ma"],)).fetchone()
                now = db.bay_gio()
                if not cu:
                    c.execute("INSERT INTO appsheet_don(ma,json,bam,nhan_luc,cap_nhat_luc) VALUES(?,?,?,?,?)", (o["ma"], j, b, now, now))
                    moi += 1
                elif cu["bam"] != b:
                    c.execute("UPDATE appsheet_don SET json=?, bam=?, cap_nhat_luc=? WHERE ma=?", (j, b, now, o["ma"]))
                    cap_nhat += 1
                else:
                    trung += 1
    _ghi_nk("OK", so_ban_ghi=len(rows), so_don=len(ds), so_moi=moi, so_cap_nhat=cap_nhat, so_trung=trung, so_loi=so_loi)
    return jsonify(ok=True, so_ban_ghi=len(rows), so_don=len(ds), moi=moi, cap_nhat=cap_nhat, trung=trung, loi=so_loi,
                   don=ds)


@bp.get("/don")
@can_admin
def tat_ca_don():
    """Mọi đơn đã đồng bộ về (để web nạp lại sau khi tải trang)."""
    with db.kn() as c:
        return jsonify(don=[json.loads(r["json"]) for r in c.execute("SELECT json FROM appsheet_don ORDER BY nhan_luc")],
                       nhat_ky=_nhat_ky())
