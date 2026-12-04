# Dán nội dung này vào file WSGI trên PythonAnywhere (tab Web -> mục WSGI configuration file).
# Nhớ đổi TEN_TAI_KHOAN thành tên tài khoản PythonAnywhere của bạn.
import sys

duong_dan = "/home/TEN_TAI_KHOAN/smart_warehouse_web"
if duong_dan not in sys.path:
    sys.path.insert(0, duong_dan)

from app import app as application  # noqa: E402
