# Smart Warehouse (warehouse20)

Web quản lý kho và đơn hàng: nhập/xuất FIFO, lộ trình lấy hàng 3D nhiều Picker, KPI, hộp thư Zalo, đồng bộ AppSheet.

## Cấu trúc thư mục
```
warehouse20/
├─ app.py                  Máy chủ Flask: phục vụ web/ và API
├─ requirements.txt        Flask, requests
├─ render.yaml           Cấu hình deploy Render (web service + ổ đĩa giữ dữ liệu)
├─ manager/
│  └─ manager.html         Trang riêng của quản lý: thêm admin, khóa/mở khóa, đặt lại mật khẩu, xem nhật ký (nằm ngoài web/ nên không mở được bằng tên file)
├─ arduino/
│  ├─ den_ke/den_ke.ino    Firmware Arduino Uno v2.2: 30 pixel WS2811 chuỗi DATA + 30 nút ma trận 6x5, JSON qua USB 9600, hỗ trợ nhiều đơn đồng thời
│  └─ README.md            Điện áp/nguồn WS2811, đấu dây LED+nút, nạp firmware, giao thức JSON, tự kiểm tra
├─ local_bridge/
│  ├─ agent.py             Local Bridge trên laptop: giữ cổng COM (pyserial), poll máy chủ, dịch lệnh đèn/sự kiện nút
│  ├─ config.example.json  Mẫu cấu hình bridge (copy thành config.json, file này chứa token thật nên không lên GitHub)
│  ├─ run_bridge.bat       Chạy bridge trên Windows bằng hai cú bấm
│  └─ README.md            Sơ đồ kiến trúc, cài đặt Windows, chạy thử đơn thật, xử lý lỗi kết nối
├─ light_to_pick.py        Mapping SKU<->LED/Button (20 vị trí) + máy trạng thái phiên lấy đèn phía máy chủ
├─ tests/                  unittest: mapping/phiên (chống trùng, sai đơn) + API LTP qua Flask test_client
├─ integrations/
│  ├─ zalo_bot.py          Gọi Zalo Bot API (getMe, sendMessage, setWebhook...)
│  ├─ appsheet.py          Gọi AppSheet API v2 (Find, Add)
│  ├─ bot.py               Bot đặt hàng theo luật, mỗi khách một trạng thái, câu trả lời cố định
│  ├─ auto_reply.py        Chào hỏi và menu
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
      ├─ 35-sua.js         Sửa đơn hàng, phiếu nhập, phiếu xuất (có kiểm tra tồn kho, tự hoàn lại nếu lỗi)
      ├─ 50-kpi.js         KPI
      ├─ 05-theme.js       Nút chế độ sáng / tối
      ├─ 65-livechat.js    Hộp thư Zalo thật (nhiều khách), đồng bộ đơn Zalo, từ đồng nghĩa, tài khoản
      ├─ 60-integrations.js  Nhập token/key, nhận và gửi tin Zalo thật, đồng bộ AppSheet
      ├─ 67-lichsu.js      Lịch sử Zalo: hồ sơ từng khách, tin nhắn, đơn đã mua, sửa và đồng bộ với đơn
      ├─ 66-algo.js        5 thuật toán tìm đường: BFS, Dijkstra, A*, Bellman-Ford, Floyd-Warshall (đồ thị lối đi của kho)
      ├─ 70-route3d.js     Kho 3D, Picker, lộ trình
       ├─ 72-den-ke.js      Đèn kệ nối thẳng USB bằng Web Serial (dự phòng)
       ├─ 73-light-to-pick.js Panel Light-to-Pick qua Local Bridge: START/STOP, CONNECTED, tiến độ, mapping
      ├─ 80-state.js       Lưu và khôi phục đơn, kho, phiếu (tải lại trang không mất)
      └─ 99-nav.js         Điều hướng, khởi động
```

## Luồng làm việc
1. Khách nhắn Zalo -> `POST /webhook/zalo` (kiểm tra `X-Bot-Api-Secret-Token`, mỗi tin xử lý một lần theo message_id).
2. Bot trên máy chủ trả lời **đúng chat_id** của khách đó: hỏi món, số lượng, SĐT, địa chỉ rồi đọc lại đơn. Chỉ dùng câu cố định, không hứa hàng hay giá.
3. Khách nói "ok" -> đơn `ZLxxxx` ở trạng thái **Chờ quản lý duyệt** (chưa phải xác nhận).
4. Quản lý bấm **Duyệt** ở mục Đơn hàng: kiểm tra và **giữ hàng**, rồi gửi mẫu xác nhận cho khách. Bấm Từ chối thì báo khách. Nhân viên không duyệt được.
5. Đơn sang Lộ trình -> Picker lấy hàng -> Xuất kho FIFO -> **Đã hoàn thành** (giải phóng phần giữ hàng).
6. "Đồng bộ đơn đã xác nhận" gửi đơn sang AppSheet, mỗi mã đơn một lần.

Khách có thể nhắn ở mọi bước: "hủy", "sửa", "xem đơn", "gặp nhân viên". Nhân viên trả lời trong hộp thư thì bot im lặng với khách đó. Bot chưa hiểu một cách gọi thì thêm vào "Từ đồng nghĩa" ở hộp thư.

## Lịch sử Zalo (mục **Lịch sử Zalo** ở thanh bên)
- Danh sách khách bên trái (tìm theo tên, SĐT hoặc nội dung tin nhắn). Chọn một khách để xem: **hồ sơ** (tên, SĐT, địa chỉ, ghi chú), **khách hay mua**, **bảng đơn đã mua** (từng đơn, món, trạng thái, nơi giao) và **dòng thời gian** gồm tin nhắn khách, bot, nhân viên xen với lúc tạo đơn.
- **Sửa hồ sơ**: đổi tên/SĐT/địa chỉ/ghi chú rồi bấm Lưu. Tích ô "Cập nhật luôn các đơn chưa hoàn thành" thì mọi đơn đang chờ duyệt hoặc chờ lấy hàng của khách đó, và bản nháp của bot, đổi theo; bảng Đơn hàng và Lộ trình cập nhật trong vài giây. Đơn đã hoàn thành giữ thông tin lúc giao.
- **Sửa từ phía đơn**: bấm **Sửa đơn** ngay trong lịch sử (hoặc ở mục Đơn hàng), lưu xong hồ sơ khách cũng đổi theo. Đơn có chữ "Khác hồ sơ khách" là đơn có thông tin giao khác với hồ sơ.
- Hồ sơ do người sửa tay thì đơn bot tạo sau không ghi đè lên. Chưa ai sửa thì hồ sơ tự lấy từ đơn mới nhất của khách.
- Tin nhắn chỉ xem, không sửa được (là nhật ký thật). SĐT và địa chỉ trong hồ sơ cũng bị xóa sau 90 ngày không cập nhật, giống đơn đã đóng.
- API: `GET /api/zl/customers`, `GET /api/zl/customer/<chat_id>`, `POST /api/zl/customer/<chat_id>/edit` (đều cần đăng nhập; sửa được ghi vào nhật ký ở trang quản lý). Dữ liệu ở bảng `customers` trong SQLite.

## Sửa đơn và phiếu
- Mục **Đơn hàng**, **Nhập kho**, **Xuất kho** đều có nút **Sửa**; lưu xong dữ liệu tự ghi lên máy chủ ngay.
- **Đơn hàng**: sửa người mua, SĐT, địa chỉ, sản phẩm, số lượng (trừ đơn đã từ chối). Đơn đã xác nhận phải đủ tồn khả dụng. Đơn đã hoàn thành mà đổi hàng thì phiếu xuất đi kèm được sửa theo. Đơn Zalo cũng được cập nhật ở máy chủ.
- **Phiếu nhập**: sửa nhà cung cấp, ngày nhập, mặt hàng. Số lượng mới không được nhỏ hơn phần đã xuất khỏi lô; dòng đã có hàng xuất thì không xóa được.
- **Phiếu xuất**: hàng của phiếu cũ được hoàn về đúng lô, rồi xuất lại theo FIFO. Phiếu theo đơn thì số lượng của đơn đổi theo.
- Không sửa được nếu làm tồn kho thấp hơn số đang giữ cho đơn đã xác nhận. Bất kỳ bước nào lỗi thì kho trở lại như trước khi sửa.
- Người sửa và giờ sửa hiển thị cạnh đơn/phiếu (tên do máy chủ gắn) và ghi vào nhật ký ở trang quản lý. Phiếu in ra có dòng "Đã chỉnh sửa lúc …".
- Đơn đã đồng bộ sang AppSheet rồi thì sửa không tự gửi lại (mỗi mã đơn chỉ đồng bộ một lần).

## Tài khoản và vai trò
- **Quản lý**: tài khoản `ADMIN_USER` / `ADMIN_PASSWORD` trong biến môi trường trên Render. Duyệt/từ chối đơn, nhập token, xóa dữ liệu, thêm admin.
- **Admin**: do quản lý thêm. Nhập kho, xuất kho, tạo đơn, trả lời khách, chạy lộ trình; **không** duyệt đơn, không vào cấu hình, không thêm người.
- **Link riêng của quản lý**: `https://TENBAN.onrender.com/quan-ly` (đổi bằng biến `MANAGER_PATH` trong biến môi trường trên Render, nên đặt khó đoán, ví dụ `ql-x8k29`). Chỉ quản lý đăng nhập ở đó mới thêm được admin. Admin đăng nhập ở link này sẽ bị từ chối. Trong web chính, quản lý thấy link ở mục Tích hợp.
- Khóa một admin thì admin đó mất quyền ngay ở lần bấm tiếp theo (không cần đợi hết phiên).
- **Lưu người nhập**: đơn, phiếu nhập, phiếu xuất ghi tên người tạo kèm vai trò (Quản lý hoặc Admin). Tên này do máy chủ gắn theo tài khoản đang đăng nhập, sửa trên trình duyệt không đổi được. Đơn Zalo ghi "Bot Zalo" là người nhập và tên quản lý là người duyệt. Phiếu in ra có tên người lập.
- Mật khẩu được băm. Đăng nhập, tạo đơn/phiếu, duyệt, từ chối, thêm/khóa admin đều ghi vào bảng audit; quản lý xem ở trang `/quan-ly`.
- **Bắt buộc** đặt `SECRET_KEY` trong biến môi trường trên Render, không có thì máy chủ không khởi động (khi chạy thử trên máy, đặt `ALLOW_DEV=1`).
- Đăng nhập sai 5 lần với một tên trong 5 phút thì tạm khóa tên đó, đếm trong database.
- Tin nhắn chat quá 90 ngày bị xóa, SĐT và địa chỉ của đơn đã đóng quá 90 ngày bị xóa.

## Thuật toán lộ trình Picker
- Kho được vẽ thành đồ thị lối đi (mỗi hàng kệ của mô hình lộ trình một lối dọc, hai đường ngang trước và sau). Picker chỉ đi theo lối đi. Riêng mô hình 3D ở trang Lộ trình xếp 100 SKU thành **10 hàng × 2 tầng × 5 ô** theo thứ tự HK001–HK100 (chỉ đổi cách vẽ; dữ liệu kho Khu/Tầng/Vị trí giữ nguyên).
- Ở trang **Lộ trình 3D**, ô "Thuật toán tìm đường" chọn 1 trong 5: **Dijkstra** (mặc định), **A\***, **BFS**, **Bellman-Ford**, **Floyd-Warshall**. Chọn xong web tính lại lộ trình và các picker chạy theo đường đó.
- Thứ tự ghé các điểm: chọn điểm gần nhất tiếp theo (Nearest Neighbor). Thuật toán tìm đường dùng để đi giữa từng cặp điểm.
- Nút **So sánh 5 thuật toán** chạy cả 5 trên cùng lộ trình: bảng quãng đường, số bước xử lý, thời gian. Vì kho là mạng lối đi nên cả 5 ra cùng quãng đường ngắn nhất (đã kiểm tra mọi cặp nút), khác nhau ở số bước.
- Code nằm ở `web/js/66-algo.js`. Muốn đổi sơ đồ kho thì sửa dòng `ALG.init(...)` ở đầu `70-route3d.js`.

## Chia việc cho Picker
- **Danh sách picker lưu trên máy chủ:** thêm, **sửa tên** hoặc xóa picker ở mục Picker là lưu ngay, mở từ máy khác hoặc tải lại trang vẫn còn, không mất. Thống kê của picker giữ nguyên khi đổi tên.
- **Link của picker chỉ hiện việc cần làm**: danh sách mặt hàng theo thứ tự lấy, mỗi dòng ghi số thứ tự, mã, tên, **số lượng to**, khu/tầng/vị trí và khối lượng; chạm vào dòng để đánh dấu ✓ (có thanh tiến độ, tải lại trang vẫn giữ dấu). Không hiện đường đi; muốn xem thì bấm "Xem sơ đồ đường đi trong kho". Mở link **không cần đăng nhập** (danh sách việc nằm trong link để mở nhanh; khi điện thoại tới được máy chủ qua IP LAN/Render, chạm đánh dấu sẽ đồng bộ lên máy chủ để tắt đèn Light-to-Pick), picker không thấy đơn, khách hàng hay KPI.
- **Lộ trình của quản lý (3D)**: mỗi picker một màu đậm khác hẳn nhau (xanh dương, cam, xanh lá, tím, đỏ hồng, đen). Đường đi vẽ thành dải dày có viền tối và mũi tên trắng, các picker đi chung lối thì mỗi người một làn. Thùng cần lấy tô đúng màu picker kèm nhãn số thứ tự + mã + số lượng; thùng không liên quan nhạt đi.
- Mỗi picker mang tối đa **5 kg** (sửa ở ô "Tối đa kg / picker" trong trang Lộ trình 3D). Đơn nhẹ hơn thì 1 picker; nặng hơn thì hệ thống tự chia thêm picker, chia đều, các picker đi lấy **cùng lúc**.
- Một mặt hàng nhiều cái có thể chia cho nhiều picker (ví dụ 2 bao gạo 5 kg: mỗi picker 1 bao). Mỗi picker có link riêng chỉ chứa phần của mình.
- Tích chọn các picker sẵn sàng (không còn giới hạn 3). Nếu số picker sẵn sàng không đủ, web báo cần thêm bao nhiêu người.

Kho mô hình: 100 SKU chia 5 khu (A: lương thực khô, B: đồ hộp và đồ khô, C: gia vị và dầu ăn, D: đồ uống, E: bánh kẹo và gia dụng), mỗi khu 5 vị trí x 4 tầng. Hàng nặng ở tầng thấp, hàng bán chạy gần cửa vào. Khối lượng từng SKU là số giả lập, dùng để chia việc cho nhiều Picker (xe đẩy 30 kg).

## Đèn kệ Arduino (Light-to-Pick)

Phần cứng: Arduino Uno/Nano + **30 pixel WS2811** nối chuỗi DATA (mỗi pixel một vị trí SKU, nguồn rời đúng điện áp nhãn pixel, mass chung — xem `arduino/README.md`) + 30 nút bấm nối ma trận 6 hàng × 5 cột. Firmware: `arduino/den_ke/den_ke.ino` v2.2 (NeoPixel `NEO_RGB + NEO_KHZ800`, hỗ trợ nhiều đơn đồng thời), giao tiếp JSON lines qua USB 9600; vẫn hiểu lệnh cũ `L…`/`ON/OFF/CLR/TEST` của 2 file web cũ.

Kiến trúc chính: panel **Light-to-Pick** ở trang Lộ trình 3D (`web/js/73-light-to-pick.js`) → API máy chủ `/api/ltp/*` (phiên lấy đèn lưu trong SQLite, `light_to_pick.py`) → **Local Bridge** trên laptop (`local_bridge/agent.py`, pyserial) → Arduino → WS2811 + nút. Lý do cần bridge: Flask trên Render/PythonAnywhere không chạm được USB; bridge chủ động gọi ra máy chủ bằng bridge token (`LTP_BRIDGE_TOKEN`, đặt ở môi trường máy chủ và `local_bridge/config.json`), polling trạng thái đèn mỗi giây và chuyển `PICK_CONFIRMED` về máy chủ. Chạy bridge theo `local_bridge/README.md`; máy chủ chạy local bằng `chay_offline.bat` đã đặt sẵn token mặc định `warehouse20-local`.

Cách dùng: mở panel, chọn đơn **Đã xác nhận**, bấm **START PICKING** — đèn tại đúng các ô của đơn sáng (nhiều đèn cùng lúc). Có thể mở **nhiều đơn đồng thời** (tối đa 10): mỗi đơn một thẻ riêng trên panel, đèn của các đơn sáng cùng lúc trên mô hình, nút **STOP đơn này** chỉ dừng một đơn, **STOP ALL** dừng hết; lấy hàng xong bấm nút vật lý ở ô đó thì đèn tắt, máy chủ ghi PICKED đúng cho đơn/SKU của ô đó (có giờ, chống trùng và chống nhầm đơn/SKU ở cả firmware lẫn máy chủ) và panel tự cập nhật. Hết mọi SKU trong một đơn thì thẻ đó hiện **PICKING COMPLETED**, các đơn khác vẫn chạy tiếp. Chỉ 20 vị trí trên mô hình mới có đèn vật lý (Kệ 1: HK001–HK010 thuộc Khu A ↔ LED01–LED10; Kệ 2: HK021–HK030 thuộc Khu B ↔ LED11–LED20; Kệ 3: HK041–HK050 thuộc Khu C ↔ LED21–LED30, xem bảng trong panel hoặc `GET /api/ltp/mapping`) — lấy hàng ở Khu A hay Khu B đều thể hiện trực tiếp trên mô hình — các SKU khác của kho 100 SKU vẫn lấy hàng ảo trên web và xác nhận bằng nút **Đã lấy** trong panel. Bảng mapping mở rộng bằng `LED_COUNT` ở `light_to_pick.py` + `SO_LED` trong firmware.

Chế độ dự phòng: nối thẳng USB từ trình duyệt Chrome/Edge bằng thẻ **Kết nối đèn kệ** (`web/js/72-den-ke.js`, Web Serial) như trước — dùng khi không chạy Local Bridge, nhưng hai chế độ dùng chung một cổng COM nên chỉ bật một. Giới hạn chung: đèn vật lý chỉ chạy ở laptop cắm Arduino; điện thoại của picker vẫn dùng luồng link riêng như cũ.

Lưu dữ liệu: chạy qua máy chủ thì đơn, kho, phiếu, tin nhắn lưu trên máy chủ (cần đăng nhập). Mở thẳng file thì lưu trong trình duyệt. Đơn xuất kho xong chuyển sang "Đã hoàn thành". Nút "Xóa đơn, phiếu..." ở trang KPI để về dữ liệu ban đầu.

Giới hạn hiện tại: kho, lô, phiếu và đơn nhập tay vẫn lưu dạng một bản ghi trạng thái trên máy chủ (đơn Zalo thì nằm trong bảng riêng). Chưa có giá, hạn dùng (FEFO), trang sửa sản phẩm, điểm đặt hàng lại. Hai người mở web cùng lúc thì lần lưu sau ghi đè lần lưu trước. Khóa trong database và chưa mã hóa; SQLite chưa phải nguồn dữ liệu duy nhất cho kho (còn dạng một bản ghi trạng thái).

## Chạy thử trên máy
```
pip install -r requirements.txt
set ADMIN_PASSWORD=matkhau123   (Mac/Linux: export ADMIN_PASSWORD=matkhau123)
set INSECURE_COOKIE=1           (chỉ khi chạy http://localhost)
python app.py
```
Mở http://localhost:5000, vào "Tích hợp", đăng nhập, dán token. Webhook Zalo cần địa chỉ HTTPS công khai nên khi chạy localhost sẽ chưa nhận được tin thật.

## Triển khai lên Render (không dùng PythonAnywhere nữa)
Code đã có sẵn `render.yaml` và `gunicorn` trong `requirements.txt`.
1. Đẩy code lên GitHub (repo winieshop hoặc warehouse20).
2. Vào render.com, bấm **New +** > **Blueprint**, chọn repo. Render đọc `render.yaml` và tạo sẵn web service có ổ đĩa.
3. Khi được hỏi, điền 3 biến: `ADMIN_USER` (tên quản lý), `ADMIN_PASSWORD` (mật khẩu quản lý), `MANAGER_PATH` (đuôi link riêng của quản lý, ví dụ `ql-x8k29`). `SECRET_KEY` Render tự tạo.
4. Bấm Apply, đợi build xong. Mở `https://TENBAN.onrender.com`, đăng nhập bằng tài khoản quản lý. Link thêm admin là `https://TENBAN.onrender.com/TÊN-MANAGER_PATH`.
5. Vào Tích hợp, dán token Zalo, "Lưu và kiểm tra", "Đặt webhook tự động".
6. Sau này sửa code chỉ cần `git push`, Render tự deploy lại. Dữ liệu nằm trên ổ đĩa nên không mất.

**Quan trọng về dữ liệu:** toàn bộ dữ liệu (đơn, kho, phiếu, picker, tài khoản admin, token) nằm trong file `/var/data/warehouse.db` trên ổ đĩa của Render. Render chỉ cho gắn ổ đĩa ở gói trả phí (từ Starter). Gói miễn phí không có ổ đĩa: mỗi lần deploy hoặc khởi động lại, dữ liệu bị xóa sạch. Nếu bắt buộc dùng gói miễn phí, hãy vào trang riêng của quản lý bấm **Tải bản sao lưu** thường xuyên (sao lưu gồm đơn, kho, phiếu, picker; chưa gồm tài khoản admin và token), rồi **Khôi phục từ file** sau khi web khởi động lại.

Nếu không dùng Blueprint, tạo Web Service tay: Build `pip install -r requirements.txt`, Start `gunicorn app:app --workers 1 --threads 4 --timeout 60 --bind 0.0.0.0:$PORT`, thêm Disk gắn tại `/var/data`, rồi đặt biến `DB_PATH=/var/data/warehouse.db`, `SECRET_KEY`, `ADMIN_USER`, `ADMIN_PASSWORD`, `MANAGER_PATH`.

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
# simulation
# simulation
