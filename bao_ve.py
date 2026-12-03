"""BẢO VỆ: kiểm tra đăng nhập, quyền, mã chống giả mạo (CSRF) và trả lỗi dạng JSON.
Các file api_*.py và tich_hop/*.py đều dùng chung file này.
"""
import secrets
from functools import wraps

from flask import g, jsonify, request, session

from luu_tru import LoiNghiepVu


def csrf_token():
    if "_csrf" not in session:
        session["_csrf"] = secrets.token_hex(16)
    return session["_csrf"]


def csrf_hop_le():
    ma = request.headers.get("X-CSRF") or request.form.get("_csrf") or ""
    return bool(ma) and secrets.compare_digest(ma, session.get("_csrf", ""))


def loi(noi_dung, ma=400):
    return jsonify({"loi": noi_dung}), ma


def can_admin(f):
    @wraps(f)
    def w(*a, **k):
        if g.user is None:
            return loi("Hết phiên đăng nhập, hãy đăng nhập lại.", 401)
        if g.user["vai_tro"] != "admin":
            return loi("Chỉ quản trị viên mới dùng được chức năng này.", 403)
        try:
            return f(*a, **k)
        except LoiNghiepVu as e:
            return loi(str(e))
    return w


def can_picker(f):
    @wraps(f)
    def w(*a, **k):
        if g.user is None:
            return loi("Hết phiên đăng nhập, hãy đăng nhập lại.", 401)
        if g.user["vai_tro"] != "picker":
            return loi("Chức năng dành cho nhân viên lấy hàng.", 403)
        try:
            return f(*a, **k)
        except LoiNghiepVu as e:
            return loi(str(e))
    return w
