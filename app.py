"""FILE CHÍNH CỦA MÁY CHỦ - chạy web, đăng nhập, ghép các phần lại với nhau.
  luu_tru.py        : cơ sở dữ liệu (tài khoản, việc của picker, tin Zalo, AppSheet)
  bao_ve.py         : kiểm tra đăng nhập/quyền/CSRF
  api_picker.py     : tạo picker, giao lộ trình, tích điểm đã lấy
  tich_hop/zalo.py  : Zalo Bot thật
  tich_hop/appsheet.py : đọc đơn từ AppSheet / Google Sheet
  giao_dien/        : trang web (index.html + may_chu.js + dang_nhap.html)
"""
import json
import os
import secrets

from flask import Flask, Response, g, jsonify, redirect, render_template, request, session

import luu_tru as db
from bao_ve import csrf_hop_le, csrf_token, loi
from api_picker import bp as bp_picker
from tich_hop.zalo import bp as bp_zalo
from tich_hop.appsheet import bp as bp_appsheet

GOC = os.path.dirname(os.path.abspath(__file__))
DEV = os.environ.get("SW_DEV") == "1"   # chạy thử trên máy: bỏ yêu cầu HTTPS cho cookie


def _khoa_bi_mat():
    d = os.path.join(GOC, "instance")
    os.makedirs(d, exist_ok=True)
    f = os.path.join(d, "secret_key")
    if not os.path.exists(f):
        with open(os.open(f, os.O_WRONLY | os.O_CREAT, 0o600), "w") as fh:
            fh.write(secrets.token_hex(32))
    return open(f).read().strip()


app = Flask(__name__, template_folder="giao_dien", static_folder="giao_dien", static_url_path="/t")
app.config.update(SECRET_KEY=_khoa_bi_mat(), SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                  SESSION_COOKIE_SECURE=not DEV, PERMANENT_SESSION_LIFETIME=60 * 60 * 24 * 14,
                  MAX_CONTENT_LENGTH=5 * 1024 * 1024)
db.khoi_tao()
for b in (bp_picker, bp_zalo, bp_appsheet):
    app.register_blueprint(b)

CONG_KHAI = {"dang_nhap", "zalo.webhook", "static"}


@app.before_request
def nap_nguoi_dung():
    g.user = None
    uid = session.get("uid")
    if uid:
        u = db.lay_nguoi_dung(uid)
        if u and u["hoat_dong"]:
            g.user = u
        else:
            session.clear()
    if request.method in ("POST", "PUT", "DELETE") and request.endpoint != "zalo.webhook" and request.endpoint != "dang_nhap":
        if not csrf_hop_le():
            return loi("Phiên làm việc không hợp lệ, hãy tải lại trang.", 403)
    if g.user is None and request.endpoint not in CONG_KHAI:
        if request.path.startswith("/api/"):
            return loi("Hết phiên đăng nhập, hãy đăng nhập lại.", 401)
        return redirect("/dang-nhap")


@app.after_request
def tieu_de_an_toan(r):
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["X-Frame-Options"] = "DENY"
    r.headers["Referrer-Policy"] = "same-origin"
    if request.path.startswith("/api/") or request.path == "/":
        r.headers["Cache-Control"] = "no-store"
    return r


@app.route("/dang-nhap", methods=["GET", "POST"])
def dang_nhap():
    loi_tb = ""
    if request.method == "POST":
        try:
            if not csrf_hop_le():
                raise db.LoiNghiepVu("Phiên không hợp lệ, hãy tải lại trang rồi thử lại.")
            u = db.xac_thuc(request.form.get("u"), request.form.get("p"))
            if u:
                session.clear()
                session.permanent = True
                session["uid"] = u["id"]
                session["_csrf"] = secrets.token_hex(16)
                return redirect("/")
            loi_tb = "Sai tên đăng nhập hoặc mật khẩu."
        except db.LoiNghiepVu as e:
            loi_tb = str(e)
    return render_template("dang_nhap.html", loi=loi_tb, csrf=csrf_token())


@app.post("/dang-xuat")
def dang_xuat():
    session.clear()
    return redirect("/dang-nhap")


def _json_an_toan(o):
    return json.dumps(o, ensure_ascii=False).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


@app.get("/")
def trang_chu():
    boot = {"server": True, "csrf": csrf_token(), "ten": g.user["ho_ten"], "vai_tro": g.user["vai_tro"], "ci": g.user["mau"]}
    if g.user["vai_tro"] == "picker":
        boot["viec"] = db.viec_hien_tai(g.user["id"], g.user["mau"])
    with open(os.path.join(GOC, "giao_dien", "index.html"), encoding="utf-8") as f:
        html = f.read()
    html = html.replace("<!--SW_BASE-->", '<base href="/t/">', 1)
    html = html.replace("<!--SW_BOOT-->", "<script>window.SW=" + _json_an_toan(boot) + "</script>", 1)
    return Response(html, mimetype="text/html")


@app.get("/api/trang-thai")
def lay_trang_thai():
    if g.user["vai_tro"] != "admin":
        return loi("Chỉ quản trị viên.", 403)
    return jsonify(s=db.trang_thai_lay())


@app.post("/api/trang-thai")
def ghi_trang_thai():
    if g.user["vai_tro"] != "admin":
        return loi("Chỉ quản trị viên.", 403)
    try:
        moi = json.loads(request.get_data(as_text=True))
        cu = db.trang_thai_lay() or {}
        if not isinstance(moi, dict) or moi.get("_ver") != int(cu.get("_ver", 0)) + 1:
            return loi("Dữ liệu đã được thay đổi ở nơi khác, hãy tải lại trang.", 409)
        db.trang_thai_ghi(json.dumps(moi, ensure_ascii=False))
    except (db.LoiNghiepVu, ValueError) as e:
        return loi(str(e) if isinstance(e, db.LoiNghiepVu) else "Dữ liệu không hợp lệ.")
    return jsonify(ok=True)


if __name__ == "__main__":
    app.run(debug=False, port=5000)
