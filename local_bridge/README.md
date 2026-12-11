# Local Bridge — nối WMS với Arduino trên laptop

Máy chủ Flask (dù chạy local hay trên Render/PythonAnywhere) không chạm được cổng USB của laptop.
**Local Bridge** là chương trình Python chạy ngay trên laptop cắm Arduino: nó giữ cổng COM bằng
pyserial, chủ động gọi API máy chủ (polling mỗi giây, kèm bridge token), dịch trạng thái đèn thành
lệnh JSON gửi Arduino, và chuyển sự kiện bấm nút về máy chủ để web xác nhận PICKED.

```
[Trình duyệt WMS] --poll /api/ltp/status (2s)--> [Flask: phiên LTP trong SQLite]
        ^                                                    ^  ^
        | START/STOP/pick (CSRF, đăng nhập)                  |  | X-Bridge-Token
        |                                                    |  |  poll desired / event / heartbeat
[Người dùng]                              [Local Bridge trên laptop] --USB Serial 9600, JSON lines--> [Arduino Uno + firmware den_ke.ino v2]
                                                                                                          |--> WS2811 chuỗi DATA (D6, nguồn rời, mass chung)
                                                                                                          |--> 20 nút ma trận 4x5 (D2-D5 x A0-A4)
```

Chế độ dự phòng không cần bridge: mở web bằng Chrome/Edge ngay trên laptop này và dùng thẻ
“🔌 Kết nối đèn kệ” (`web/js/72-den-ke.js`, Web Serial nối thẳng USB). Hai chế độ dùng chung
một cổng COM nên chỉ bật một trong hai; chế độ nối thẳng chỉ chạy theo lộ trình 3D, còn
Local Bridge mới có panel Light-to-Pick với đơn/SKU/số lượng xác nhận từ phần cứng.

## Cài đặt trên Windows

1. Cài Python 3.10+ (tải từ python.org, nhớ tick “Add Python to PATH”).
2. Nạp firmware Arduino trước (`arduino/README.md`), cắm Uno bằng cáp USB có truyền dữ liệu.
3. `copy config.example.json config.json` trong thư mục `local_bridge`, sửa `config.json`:
   - `wms_url`: máy chủ WMS. Chạy local: `http://localhost:5000`. Dùng bản Render: `https://TENBAN.onrender.com`.
   - `bridge_token`: chuỗi bí mật **trùng với `LTP_BRIDGE_TOKEN` trên máy chủ** (bước dưới).
   - `arduino_port`: để trống `""` là tự dò COM của Arduino; nếu máy có nhiều thiết bị USB, điền rõ như `"COM7"` (xem Device Manager mục Ports).
4. Bấm đúp `run_bridge.bat` (tự cài pyserial lần đầu) — hoặc chạy tay:
   `python -m pip install -r requirements.txt` rồi `python agent.py`.
5. Đặt token ở phía máy chủ:
   - Chạy web bằng `chay_offline.bat`: đã đặt sẵn `LTP_BRIDGE_TOKEN=warehouse20-local` — giữ nguyên token đó trong `config.json` là khớp.
   - Chạy `python app.py` bằng tay: đặt biến môi trường `LTP_BRIDGE_TOKEN` trong cùng cửa sổ trước khi chạy.
   - Bản trên Render: Dashboard của service → Environment → thêm `LTP_BRIDGE_TOKEN` (rồi đổi ở `config.json` cho trùng). Bridge trên laptop gọi ra Render được bình thường, không cần mở port nào.

Mở bridge trước hay web trước đều được: bridge chưa thấy máy chủ sẽ báo lỗi và thử lại;
Arduino cắm sau sẽ được tự dò và đồng bộ lại đèn khi nối lại.

## Chạy thử một đơn thật

1. Chạy web, đăng nhập, vào **Lộ trình 3D**. Panel **Light-to-Pick** hiện `CONNECTED — Arduino ✓`
   (chưa có Arduino thì hiện `Bridge CONNECTED · Arduino DISCONNECTED`; mất bridge hẳn là `DISCONNECTED`).
2. Chọn một đơn **Đã xác nhận** (ưu tiên đơn có SKU HK001–HK020 để thấy đèn), bấm **START PICKING**.
   Đèn tại đúng các ô của đơn sáng xanh lá; SKU ngoài mô hình ghi “Không có đèn — chỉ lấy trên web”.
3. Lấy hàng ở ô sáng, bấm nút vật lý tại ô đó: đèn tắt, panel chuyển SKU thành PICKED kèm giờ
   (poll 2 giây, không cần F5; các bước tương ứng trong danh sách Lộ trình cũng tự đánh dấu ✓).
4. SKU không có đèn vật lý: bấm nút **Đã lấy** ngay trên panel. Bấm trùng/nút của ô đã tắt: bị bỏ qua ở cả firmware lẫn máy chủ.
5. Hết đơn: panel báo `PICKING COMPLETED` + thời gian hoàn thành; toàn bộ đèn tắt.
   Bắt đầu đơn kế tiếp bằng cách chọn đơn khác rồi **START PICKING** (hoặc **STOP / RESET** để hủy giữa chừng — đèn tắt hết, lịch sử phiên đã xong vẫn còn ở nhật ký quản lý).

## Nhật ký của bridge (đọc để chẩn đoán)

- `Đã mở cổng COMx @ 9600 baud — chờ READY` → thấy Arduino gửi READY là bắt tay xong.
- `PICK_CONFIRMED HK001 LED1 đơn DH001 -> máy chủ: accepted=True (picked)` → nút bấm đã được máy chủ ghi nhận.
- `accepted=False (already_picked|stale_order|stale_session|led_mismatch)` → sự kiện bị từ chối đúng thiết kế (trùng, của đơn cũ, sai LED) và bridge đã đồng bộ lại đèn theo máy chủ.
- `Arduino ERROR: ...` → firmware từ chối lệnh (thường do led_id ngoài 1–20 hoặc sai phiên).

## Xử lý lỗi kết nối

| Hiện tượng | Cách xử lý |
|---|---|
| Bridge báo `HTTP 401 Sai bridge token` | Token trong `config.json` không trùng `LTP_BRIDGE_TOKEN` của máy chủ — sửa một trong hai |
| Bridge báo `HTTP 503 Chưa đặt LTP_BRIDGE_TOKEN` | Máy chủ chưa có biến môi trường này (xem bước 5 ở trên) |
| Bridge báo lỗi kết nối liên tục | Sai `wms_url`, máy chủ chưa chạy, hoặc mạng chặn — mở thử `wms_url` bằng trình duyệt |
| `không thấy cổng COM nào giống Arduino` | Cáp chỉ sạc (đổi cáp data), chưa cắm Uno, hoặc điền `arduino_port` rõ ràng trong `config.json` |
| Mở cổng thất bại / COM bị giữ | Đóng Arduino IDE Serial Monitor, và đóng kết nối Web Serial của trình duyệt nếu đang bật thẻ đèn cũ |
| Web báo Arduino DISCONNECTED dù bridge chạy | Firmware chưa phải bản v2 (chưa gửi JSON READY): nạp lại `den_ke.ino`; hoặc Uno mới cắm — bridge tự nối lại trong vài giây |
| Web báo DISCONNECTED hẳn | Bridge chưa chạy, hoặc heartbeat lỗi token/máy chủ (xem nhật ký bridge) |
| Đèn không sáng dù panel báo CONNECTED | Xem mục Xử lý lỗi trong `arduino/README.md` (điện áp pixel, DIN/DOUT, mass chung, nguồn) |

`config.json` chứa token thật nên đã nằm trong `.gitignore` — không đưa lên GitHub.
