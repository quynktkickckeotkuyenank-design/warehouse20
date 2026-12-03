# Smart Warehouse (warehouse20)

Web quản lý kho và đơn hàng: nhập/xuất FIFO, lộ trình lấy hàng 3D nhiều Picker, KPI, hộp thư Zalo, đồng bộ AppSheet.

## Cấu trúc thư mục
```
warehouse20/
├─ app.py                  Máy chủ Flask: phục vụ web/ và API
├─ requirements.txt        Flask, requests
├─ integrations/
│  ├─ zalo_bot.py          Gọi Zalo Bot API (getMe, sendMessage, setWebhook...)
│  ├─ appsheet.py          Gọi AppSheet API v2 (Find, Add)
│  ├─ auto_reply.py        Bot tự chào, gửi menu ngay trên máy chủ
│  ├─ net.py               Giải thích lỗi mạng/AppSheet bằng tiếng Việt
│  └─ store.py             Lưu token/key, tin nhắn, đơn, kho vào SQLite (data/, không đưa lên GitHub)
└─ web/
   ├─ index.html           Giao diện (chỉ HTML)
   ├─ css/style.css
   └─ js/                  Nạp theo thứ tự số
      ├─ 00-core.js        Dữ liệu sản phẩm, hàm dùng chung
      ├─ 10-fifo.js        Tồn kho, lô, nhập/xuất FIFO
      ├─ 20-phieu.js       In phiếu
      ├─ 30-orders.js      Đơn hàng
      ├─ 40-inbox.js       Hộp thư Zalo, bot tự tạo đơn, hỏi thông tin ship
      ├─ 50-kpi.js         KPI
      ├─ 05-theme.js       Nút chế độ sáng / tối
      ├─ 60-integrations.js  Nhập token/key, nhận và gửi tin Zalo thật, đồng bộ AppSheet
      ├─ 70-route3d.js     Kho 3D, Picker, lộ trình
      ├─ 80-state.js       Lưu và khôi phục đơn, kho, phiếu (tải lại trang không mất)
      └─ 99-nav.js         Điều hướng, khởi động
```

## Luồng làm việc
1. Khách nhắn Zalo -> Zalo gọi `POST /webhook/zalo` (kiểm tra header `X-Bot-Api-Secret-Token`) -> lưu vào SQLite.
2. Web hỏi `/api/zalo/messages` mỗi 3 giây -> tin hiện trong Hộp thư -> bot đọc tin, tạo đơn nháp, hỏi SĐT và địa chỉ.
3. Bot hoặc admin trả lời trên web -> web gọi `/api/zalo/send` -> máy chủ gọi `sendMessage` của Zalo. Chỉ ghi "đã gửi Zalo" khi API trả ok.
4. Khách nhắn "ok" hoặc nhân viên Duyệt đơn -> đơn sang Lộ trình -> Picker lấy hàng -> Xuất kho FIFO.
5. Bấm "Đồng bộ đơn đã xác nhận" ở Trung tâm tích hợp -> máy chủ gọi AppSheet `Add`. Mỗi mã đơn chỉ đồng bộ một lần.

Kho mô hình: 100 SKU chia 5 khu (A: lương thực khô, B: đồ hộp và đồ khô, C: gia vị và dầu ăn, D: đồ uống, E: bánh kẹo và gia dụng), mỗi khu 5 vị trí x 4 tầng. Hàng nặng ở tầng thấp, hàng bán chạy gần cửa vào. Khối lượng từng SKU là số giả lập, dùng để chia việc cho nhiều Picker (xe đẩy 30 kg).

Lưu dữ liệu: chạy qua máy chủ thì đơn, kho, phiếu, tin nhắn lưu trên máy chủ (cần đăng nhập). Mở thẳng file thì lưu trong trình duyệt. Đơn xuất kho xong chuyển sang "Đã hoàn thành". Nút "Xóa đơn, phiếu..." ở trang KPI để về dữ liệu ban đầu.

Giới hạn hiện tại: hộp thư xử lý một khách tại một thời điểm (tin của khách khác sẽ nối vào cùng hội thoại). Hai người mở web cùng lúc thì lần lưu sau ghi đè lần lưu trước.

## Chạy thử trên máy
```
pip install -r requirements.txt
set ADMIN_PASSWORD=matkhau123   (Mac/Linux: export ADMIN_PASSWORD=matkhau123)
set INSECURE_COOKIE=1           (chỉ khi chạy http://localhost)
python app.py
```
Mở http://localhost:5000, vào "Tích hợp", đăng nhập, dán token. Webhook Zalo cần địa chỉ HTTPS công khai nên khi chạy localhost sẽ chưa nhận được tin thật.

## Triển khai PythonAnywhere
1. Tải thư mục lên (git clone repo), mở Bash: `pip install --user -r requirements.txt`.
2. Tab Web -> tạo Flask app (Manual configuration), file WSGI:
```python
import sys, os
sys.path.insert(0, "/home/TENBAN/warehouse20")
os.environ["SECRET_KEY"] = "chuoi-ngau-nhien-dai"
os.environ["ADMIN_USER"] = "winie"
os.environ["ADMIN_PASSWORD"] = "mat-khau-quan-tri"
from app import app as application
```
3. Reload, mở `https://TENBAN.pythonanywhere.com` -> Tích hợp -> đăng nhập -> dán token Zalo -> "Lưu và kiểm tra" -> "Đặt webhook tự động".
4. Lưu ý: tài khoản miễn phí chỉ gọi ra được các trang trong danh sách cho phép của PythonAnywhere. Nếu báo lỗi kết nối tới bot-api.zaloplatforms.com hoặc appsheet.com thì cần kiểm tra danh sách đó hoặc dùng gói trả phí.

## Bảo mật
- Đăng nhập bằng tên (ADMIN_USER, mặc định admin) và mật khẩu (ADMIN_PASSWORD).
- Không ghi token/key vào code hay GitHub. Có thể đặt bằng biến môi trường ZALO_BOT_TOKEN, APPSHEET_APP_ID, APPSHEET_API_KEY thay cho việc nhập trên web.
- API quản trị cần đăng nhập và mã CSRF. Chỉ gọi tới đúng host Zalo và AppSheet đã khai báo (chống SSRF).
- Khóa trong database chưa mã hóa, hãy giữ thư mục data/ riêng tư.

## Đưa lên GitHub
```
git init
git add .
git commit -m "Smart Warehouse"
git branch -M main
git remote add origin https://github.com/quynktkickckeotkuyenank-design/warehouse20.git
git push -u origin main
```
