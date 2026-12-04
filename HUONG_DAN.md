# Smart Warehouse – hướng dẫn (đọc từ trên xuống)

## 1. Folder này có gì (file nào lo việc gì)
```
smart_warehouse_web/
├─ app.py                  CỔNG VÀO: chạy web, đăng nhập, ghép các phần lại
├─ luu_tru.py              Cơ sở dữ liệu SQLite: tài khoản, việc giao picker, tin Zalo, AppSheet, đơn/kho
├─ bao_ve.py               Kiểm tra đăng nhập, phân quyền admin/picker, chống giả mạo (CSRF)
├─ api_picker.py           Tạo picker, đổi mật khẩu, giao lộ trình, picker tích "đã lấy"
├─ tich_hop/
│  ├─ zalo.py              ZALO BOT THẬT: nhận webhook, gửi tin, đặt/gỡ webhook
│  └─ appsheet.py          Đọc đơn từ Google Sheet (CSV) hoặc API AppSheet
├─ tao_admin.py            Chạy 1 lần để tạo tài khoản admin
├─ wsgi_pythonanywhere.py  Mẫu file WSGI để dán lên PythonAnywhere
├─ requirements.txt        Thư viện (chỉ Flask)
├─ instance/               Nơi sinh ra file dữ liệu sw.db (đừng xóa, đừng đưa lên GitHub)
└─ giao_dien/              TRANG WEB
   ├─ index.html           Khung HTML
   ├─ dang_nhap.html       Trang đăng nhập
   ├─ css/style.css        Màu sắc, giao diện sáng/tối
   └─ js/                  Nạp theo số thứ tự
      ├─ 00-core.js        Hàm dùng chung
      ├─ 01-catalog.js     100 SKU, chia 6 khu, khối lượng giả lập, tự xếp ô
      ├─ 10-fifo.js        Tồn kho, lô, nhập/xuất FIFO
      ├─ 20-phieu.js       In phiếu
      ├─ 30-orders.js      Đơn hàng (xuất kho xong -> "Đã hoàn thành")
      ├─ 40-inbox.js       Bot đọc tin, tạo đơn nháp, hỏi địa chỉ
      ├─ 50-kpi.js         KPI
      ├─ 60-demo-tich-hop.js  Chỉ dùng khi mở file thẳng (không có máy chủ)
      ├─ 70-route3d.js     Kho 3D, chia việc cho nhiều picker, lộ trình
      ├─ 80-may-chu.js     Chế độ máy chủ: lưu đơn, tài khoản picker, Zalo thật, AppSheet
      └─ 99-nav.js         Điều hướng, nút sáng/tối
```
Mở thẳng `giao_dien/index.html` bằng trình duyệt = bản demo (không lưu, không Zalo). Chạy qua Flask = bản thật.

## 2. Luồng làm việc
1. Khách nhắn bot Zalo -> Zalo gọi `/webhook/zalo` -> lưu DB -> web admin hiện tin (3 giây/lần) -> bot tạo **đơn nháp**, hỏi SĐT + địa chỉ -> bot/admin trả lời -> gửi thật qua Zalo.
2. Khách nhắn "ok" hoặc admin bấm **Duyệt đơn** -> đơn sang **Lộ trình 3D**.
3. Chọn đơn + chọn tối đa 6 picker -> **Tính lộ trình**: web chia điểm lấy cho các picker sao cho thời gian đều nhau (tính cả quãng đường, số điểm và **khối lượng**) -> bấm **Giao lộ trình** cho từng picker.
4. Picker đăng nhập bằng điện thoại, chỉ thấy lộ trình của mình, chạm từng dòng khi lấy xong (lưu lên máy chủ, admin xem tiến độ ở mục Picker).
5. **Xuất kho FIFO** -> đơn tự chuyển **Đã hoàn thành**, in phiếu. Mọi thứ lưu trên máy chủ nên F5/tắt web không mất.

Kho mới: 6 khu A–F (mỗi nhóm hàng một khu = một kệ), mỗi kệ 4 tầng x 5 ô = 20 ô, tổng 100 SKU. Hàng nặng xếp tầng thấp. **18 SKU đầu là của bạn; 82 SKU còn lại và toàn bộ khối lượng là số GIẢ LẬP** (sửa trong `01-catalog.js`).

## 3. Đưa lên PythonAnywhere (chạy public)
1. Vào mục **Files**, bấm **Upload a file** tải `smart_warehouse_web.zip` lên, rồi mở **Consoles > Bash** gõ:
   `unzip smart_warehouse_web.zip`
2. Tab **Web** > **Add a new web app** > chọn **Manual configuration** > Python 3.10 trở lên.
3. Ở mục **Code**, bấm vào link **WSGI configuration file**, xóa hết, dán nội dung `wsgi_pythonanywhere.py`, đổi `TEN_TAI_KHOAN` thành tên tài khoản của bạn.
4. Bash: `cd ~/smart_warehouse_web && python3 tao_admin.py` rồi nhập tên admin + mật khẩu.
5. Tab **Web** bấm **Reload**, bật **Force HTTPS**, mở `https://TEN.pythonanywhere.com`, đăng nhập.

## 4. Tạo tài khoản picker
Đăng nhập admin > mục **Picker** > nhập tên hiển thị, tên đăng nhập (chữ thường không dấu), mật khẩu > **Tạo tài khoản**. Gửi link web + tên đăng nhập + mật khẩu cho picker. Quên mật khẩu: bấm **Đổi mật khẩu** ở dòng picker.

## 5. Kết nối Zalo thật
1. Tạo bot ở bot.zaloplatforms.com, copy **Token**.
2. Web admin > **Tích hợp** > dán Token, và **tự nhập địa chỉ web của bạn** (ví dụ `https://TEN.pythonanywhere.com`; dán luôn cả đuôi `/webhook/zalo` cũng được) > **Lưu**.
3. Bấm **Kiểm tra bot** (phải báo thành công) > **Đặt webhook** (web tự gọi Zalo kèm mã bí mật, bạn không phải làm gì thêm).
4. Nhắn thử cho bot. Tin hiện ở **Hộp thư Zalo**. Gõ trả lời trên web, khách nhận ở Zalo; dòng tin chỉ ghi "đã gửi Zalo" khi Zalo xác nhận, nếu lỗi sẽ hiện lỗi thật.
Lưu ý: bot tự trả lời/tạo đơn chạy khi **có trang admin đang mở** (tin vẫn được lưu và xử lý bù khi bạn mở lại).

## 6. Giới hạn cần biết (nói thẳng)
- **PythonAnywhere gói miễn phí chỉ cho máy chủ gọi ra một số trang trong danh sách cho phép.** Nhận tin Zalo (webhook, khách gọi vào) thì được, nhưng **gửi tin ra Zalo** và **đọc Google Sheet / AppSheet** là gọi ra ngoài, có thể bị chặn. Nếu "Kiểm tra bot" báo lỗi kết nối thì đó là do giới hạn gói, không phải lỗi code; cách xử lý: nâng gói trả phí của PythonAnywhere (bỏ giới hạn này) hoặc chạy trên máy chủ khác. Mình chưa kiểm chứng được danh sách cho phép hiện tại. Zalo Bot theo tài liệu mình đọc không có gói trả phí riêng cho việc này.
- **AppSheet API chỉ dùng được với gói Enterprise của AppSheet** (AppSheet ghi rõ). Nếu không có, dùng cách Google Sheet: mở Google Sheet chứa dữ liệu của app > Tệp > Chia sẻ > Công bố lên web > chọn đúng trang tính, định dạng CSV > dán link vào mục Tích hợp. Mỗi dòng sheet = 1 mặt hàng của 1 đơn; chỉnh "Tên cột" cho khớp sheet của bạn. Web chỉ đọc, không ghi ngược.
- Mình **chưa thử với Zalo/AppSheet thật** (chỉ thử bằng mô phỏng), và **chưa xem được hình 3D bằng Three.js thật** trong môi trường làm việc (bị chặn tải thư viện), nên màu/kích thước 3D cần bạn xem và báo lại.
- Dùng 1 admin cùng lúc là chắc nhất; mở 2 tab admin và sửa cùng lúc, web sẽ báo "dữ liệu đã đổi ở nơi khác, hãy F5".
