# Firmware đèn kệ WS2811 — `den_ke/den_ke.ino`

Arduino Uno/Nano điều khiển **20 LED pixel WS2811** nối chuỗi DATA và đọc **20 nút bấm** (mỗi vị trí SKU một LED + một nút). Giao tiếp với máy tính qua USB Serial 9600 baud bằng JSON lines — Local Bridge (`local_bridge/`) là đầu mối, xem `local_bridge/README.md`. Trình duyệt cũng nối thẳng được bằng Web Serial như chế độ cũ (chỉ dùng một trong hai, vì một cổng COM chỉ một chương trình giữ).

## Trước khi đấu dây: xác định điện áp của pixel WS2811 của bạn

Pixel WS2811 bán rời phổ biến nhất là loại **5V DC**, nhưng có loại **12V** (thường là dải 3 bóng/đoạn hoặc ghi rõ DC12V). **Đọc nhãn/thông số trên module hoặc nơi mua trước**, rồi chọn nguồn rời đúng điện áp đó — cấm đoán điện áp sẽ cháy LED hoặc không sáng:

| Loại pixel | Nguồn cho dải LED | Ghi chú dữ liệu |
|---|---|---|
| 5V (phổ biến) | Nguồn rời ổn áp **5V, ≥2A** (khuyến nghị 3A) | Uno D6 nối thẳng qua điện trở 470Ω là đủ |
| 12V | Nguồn rời ổn áp **12V, đủ dòng** (tính như dưới) | Mức tín hiệu phải đạt VIH theo datasheet module — thêm mạch nâng mức dữ liệu lên đúng điện áp module nếu module không nhận 5V |

Tính dòng: mỗi pixel WS2811 hết tối đa khoảng 60 mA (20 mA × 3 kênh, khi sáng trắng hết cỡ) → 20 pixel ≈ **1,2 A tối đa**. Firmware mặc định giới hạn độ sáng 150/255 nên thực tế thấp hơn, nhưng nguồn vẫn chọn dư dòng. **Tuyệt đối không lấy điện từ chân 5V của Uno nuôi LED.**

## Đấu dây LED WS2811

```
Pixel 1 (LED01)            Pixel 2 (LED02)                 Pixel 20 (LED20)
┌──────────────┐   DOUT→DIN ┌──────────────┐                  ┌──────────────┐
│ DIN ◄──[470Ω]── Uno D6    │  DOUT ────────────── ... ─────► │  DOUT (bỏ trống)
│ 5V  ◄── Nguồn rời (+)     │  5V                             │  5V
│ GND ◄── Nguồn rời (−) ────┼── GND của Uno (mass chung)      │  GND
└──────────────┘            └──────────────┘                  └──────────────┘
        [tụ 1000µF/≥ điện áp nguồn] mắc song song ngay hai cực nguồn tại pixel 1 (+ về +)
```

- Nối đúng chiều: một đầu pixel ghi `DIN`, đầu kia `DOUT` (có mũi tên chỉ chiều dữ liệu). Uno nối vào `DIN` của pixel 1.
- Điện trở 470Ω mắc trên dây DIN **sát Uno** để bảo vệ data line; tụ 1000µF mắc ngang 5V–GND (hoặc (+)–(−)) ở đầu dải để chống sụt áp khi nhiều LED bật.
- **Mass chung bắt buộc**: GND của nguồn LED nối với GND của Uno (và GND mọi pixel). Thiếu mass chung là lỗi hay gặp nhất khiến LED nháy loạn/không nhận lệnh.
- Dây nguồn đi riêng, đủ tiết diện; với mô hình 20 pixel cấp tại đầu dải là đủ. Nếu tín hiệu cuối dải yếu thì cấp nguồn thêm ở cuối dải (cùng một nguồn, không nối hai nguồn khác nhau).

Pixel số 0 trên chuỗi (LED01 trong mapping) gắn ở **Ô 1, Kệ 1, Tầng 1**, đếm dần đến LED20 ở Ô 5, Kệ 2, Tầng 2.

## Đấu dây 20 nút bấm (ma trận 4 hàng × 5 cột)

Uno không có 20 chân rời, nên 20 nút nối ma trận: mỗi nút ngồi ở giao điểm 1 Hàng × 1 Cột (1 nút = 1 vị trí như hệ thống yêu cầu). Kéo 4 dây hàng ngang theo tầng kệ, 5 dây cột dọc theo ô.

| Hàng (chân Uno) | Ô 1 | Ô 2 | Ô 3 | Ô 4 | Ô 5 |
|---|---|---|---|---|---|
| **D2** (Kệ 1, Tầng 1) | LED01 | LED02 | LED03 | LED04 | LED05 |
| **D3** (Kệ 1, Tầng 2) | LED06 | LED07 | LED08 | LED09 | LED10 |
| **D4** (Kệ 2, Tầng 1) | LED11 | LED12 | LED13 | LED14 | LED15 |
| **D5** (Kệ 2, Tầng 2) | LED16 | LED17 | LED18 | LED19 | LED20 |

Cột Ô1→A0, Ô2→A1, Ô3→A2, Ô4→A3, Ô5→A4. Mỗi nút: một chân vào dây Hàng, chân kia vào dây Cột tại giao điểm của nó.

```
          Cột:   A0(Ô1)   A1(Ô2)   A2(Ô3)   A3(Ô4)   A4(Ô5)
  Hàng D2 ───────[nút]─────[nút]─────[nút]─────[nút]─────[nút]
  Hàng D3 ───────[nút]─────[nút]─────[nút]─────[nút]─────[nút]
  Hàng D4 ───────[nút]─────[nút]─────[nút]─────[nút]─────[nút]
  Hàng D5 ───────[nút]─────[nút]─────[nút]─────[nút]─────[nút]
```

Tùy chọn diode 1N4148 mỗi nút (vạch hướng về phía cột) để bấm đồng thời nhiều nút không sinh ô ảo; không lắp vẫn đúng khi mỗi lần bấm một nút.

## Mapping SKU ↔ LED ↔ Button

Bảng chuẩn do máy chủ sinh ra (`GET /api/ltp/mapping`, và hiển thị trong panel Light-to-Pick trên web): 20 SKU đầu danh mục WMS → LED01…LED20 → BUTTON01…BUTTON20. Muốn đổi SKU ở ô nào trên web thì sửa `DEN_SUA` trong `web/js/72-den-ke.js` (chế độ nối thẳng) — riêng Local Bridge dùng mapping phía máy chủ trong `light_to_pick.py` (`mapping_rows()`), muốn mở rộng thêm vị trí vật lý chỉ cần tăng `LED_COUNT` ở đó và `SO_LED` trong firmware. Các SKU ngoài 20 vị trí (vd HK021 trở đi trong kho 100 SKU) vẫn lấy hàng ảo trên web bình thường, không bật đèn.

## Nạp firmware

1. Arduino IDE → **Sketch > Include Library > Manage Libraries…** → tìm **Adafruit NeoPixel** → Install. (NeoPixel hỗ trợ WS2811: `NEO_RGB + NEO_KHZ800` — đã khai báo sẵn trong sketch.)
2. Mở `arduino/den_ke/den_ke.ino`. **Tools > Board > Arduino AVR Boards > Arduino Uno** (Nano: chọn Nano + ATmega328P), **Tools > Port** chọn đúng COM.
3. Bấm **Upload**. Đúng là 20 LED quét xanh lá lần lượt rồi tắt, Serial Monitor (9600 baud) hiện `READY` và dòng JSON `{"event":"READY","led_count":20,...}`.
4. Nếu LED lên sai màu (đỏ thành xanh lá…): đổi `#define LOAI_LED` trong sketch từ `NEO_RGB + NEO_KHZ800` sang `NEO_GRB + NEO_KHZ800` rồi nạp lại.

## Giao thức JSON (Bridge ↔ Arduino, USB 9600, mỗi lệnh một dòng)

Nhận: `BEGIN` (session_id, order_id) → `PICK` từng LED (`led_id` 1-based, `sku`, `quantity`) → `COMMIT`. Phụ: `OFF` 1 LED, `CLEAR`/`RESET` tắt hết + xóa phiên, `SYNC`/`PING` xin lại STATE, `TEST` quét LED thử.

Gửi: `READY` lúc khởi động; `PICK_CONFIRMED` kèm `session_id/order_id/sku/led_id/quantity/status=PICKED` khi bấm nút của LED đang sáng (đèn tắt ngay, bấm lại bị bỏ qua — chống trùng trong firmware, máy chủ kiểm tra thêm lần nữa); `STATE` khi COMMIT/CLEAR/SYNC; `ERROR` khi lệnh sai. Firmware vẫn hiểu lệnh cũ `L…`, `ON/OFF/CLR/DONE/TEST` và gửi dòng thuần `B<ô>`/`BTN <ô>` cho 2 file web cũ.

Tự thử bằng Serial Monitor (9600, cuối dòng **Newline**):

```
{"command":"BEGIN","session_id":"test1","order_id":"DH001"}
{"command":"PICK","led_id":1,"sku":"HK001","quantity":2}
{"command":"PICK","led_id":3,"sku":"HK003","quantity":1}
{"command":"COMMIT"}
```

Hai đèn 1 và 3 sáng xanh; bấm nút hàng D2 cột A0 (LED01) → đèn 1 tắt và hiện `PICK_CONFIRMED` của HK001. Gõ `{"command":"CLEAR"}` để tắt hết.

## Xử lý lỗi thường gặp

| Hiện tượng | Kiểm tra |
|---|---|
| Cả chuỗi tối đen | Đúng điện áp nguồn chưa (nhãn 5V/12V)? DIN/DOUT đúng chiều? Mass chung Uno–nguồn? Nguồn đủ dòng? |
| Chỉ LED đầu sáng | Đứt mối hàn DOUT→DIN giữa LED1–LED2, hoặc nối nhầm đầu DOUT vào Uno |
| Sai màu/màu lẻ | Đổi `LOAI_LED` RGB↔GRB như trên; LED lẻ màu có thể lỗi pixel đó |
| LED chập chờn, Uno reset | Nguồn LED nuôi chung từ USB (cấm), nguồn yếu/sụt áp — dùng nguồn rời ≥2A như trên, để `DO_SANG` 150 |
| Bấm nút nhảy sai ô | Đấu nhầm hàng/cột — dò theo bảng ma trận D2–D5 × A0–A4 |
| Nạp Upload báo lỗi cổng | Đóng Serial Monitor/IDE khác và Local Bridge đang giữ COM; rút dây D0/D1 nếu có |
