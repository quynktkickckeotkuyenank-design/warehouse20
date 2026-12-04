"""TẠO (hoặc ĐỔI MẬT KHẨU) TÀI KHOẢN QUẢN TRỊ - chạy 1 lần trong cửa sổ Bash của PythonAnywhere:
    cd ~/smart_warehouse_web && python3 tao_admin.py
Mật khẩu được gõ trực tiếp (không hiện lên màn hình), không lưu ở đâu ngoài bản băm trong cơ sở dữ liệu.
"""
import getpass

import luu_tru as db

db.khoi_tao()
ten = input("Tên đăng nhập admin (ví dụ: admin): ").strip().lower()
mk = getpass.getpass("Mật khẩu (từ 6 ký tự): ")
if mk != getpass.getpass("Nhập lại mật khẩu: "):
    raise SystemExit("Hai lần nhập không giống nhau.")
try:
    u = db.tao_nguoi_dung(ten, ten, "admin", mk)
    print("Đã tạo admin:", u["u"])
except db.LoiNghiepVu as e:
    with db.kn() as c:
        r = c.execute("SELECT id,vai_tro FROM nguoi_dung WHERE ten_dn=?", (ten,)).fetchone()
    if r and r["vai_tro"] == "admin":
        db.doi_mat_khau(r["id"], mk)
        print("Tài khoản đã có, đã ĐỔI mật khẩu.")
    else:
        raise SystemExit(str(e))
