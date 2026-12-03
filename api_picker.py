"""TÀI KHOẢN PICKER + GIAO LỘ TRÌNH + DẤU TÍCH ĐÃ LẤY
Admin: tạo / xóa / đổi mật khẩu picker, giao lộ trình, xem tiến độ.
Picker: xem lộ trình được giao, tích từng điểm đã lấy.
"""
from flask import Blueprint, g, jsonify, request

import luu_tru as db
from bao_ve import can_admin, can_picker

bp = Blueprint("picker", __name__, url_prefix="/api")


def _json():
    return request.get_json(silent=True) or {}


@bp.get("/pickers")
@can_admin
def ds_picker():
    return jsonify(pickers=db.ds_picker())


@bp.post("/pickers")
@can_admin
def tao_picker():
    d = _json()
    p = db.tao_nguoi_dung(d.get("u"), d.get("n"), "picker", d.get("p"), d.get("mau", 0))
    return jsonify(picker=p)


@bp.post("/pickers/<int:pid>/xoa")
@can_admin
def xoa_picker(pid):
    db.xoa_picker(pid)
    return jsonify(ok=True)


@bp.post("/pickers/<int:pid>/mat-khau")
@can_admin
def doi_mat_khau(pid):
    db.doi_mat_khau(pid, _json().get("p"))
    return jsonify(ok=True)


@bp.post("/giao")
@can_admin
def giao():
    d = _json()
    kq = db.giao_viec(int(d.get("picker_id") or 0), d.get("s"), d.get("o"), g.user["id"])
    return jsonify(kq)


@bp.get("/giao")
@can_admin
def ds_giao():
    return jsonify(viec=db.ds_viec())


@bp.post("/giao/<int:vid>/huy")
@can_admin
def huy_giao(vid):
    db.huy_viec(vid)
    return jsonify(ok=True)


@bp.get("/viec-cua-toi")
@can_picker
def viec_cua_toi():
    return jsonify(viec=db.viec_hien_tai(g.user["id"], g.user["mau"]))


@bp.post("/viec/<int:vid>/tick")
@can_picker
def tick(vid):
    d = _json()
    return jsonify(db.tick(vid, g.user["id"], str(d.get("sku", "")), bool(d.get("done"))))
