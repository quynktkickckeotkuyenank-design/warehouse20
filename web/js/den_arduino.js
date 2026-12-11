/* Kết nối đèn mô hình (Arduino Uno qua USB) cho bất kỳ trang nào của web.
   Dùng: <script src="js/den_arduino.js"></script> rồi gọi Den.ketNoi().
   Nạp kèm arduino/den_ke/den_ke.ino (Uno tự reset khi mở cổng, gửi "READY", bấm nút gửi "BTN <o>").
   Chỉ chạy trên Chrome/Edge máy tính, trang https hoặc localhost. */
const Den = (() => {
  let writer = null;
  let onNut = null;                       // hàm được gọi khi bấm nút trên kệ

  // HK001 -> ô 0, HK002 -> ô 1, ... HK020 -> ô 19. Đổi nếu bạn xếp hàng khác.
  const oCuaSku = sku => parseInt(String(sku).replace(/\D/g, ""), 10) - 1;

  async function ketNoi() {
    if (!("serial" in navigator)) { alert("Dùng Chrome hoặc Edge trên máy tính để kết nối đèn."); return false; }
    const port = await navigator.serial.requestPort();      // hiện hộp chọn cổng COM
    await port.open({ baudRate: 9600 });   // khớp Serial.begin(9600) trong den_ke.ino và 72-den-ke.js
    const enc = new TextEncoderStream(); enc.readable.pipeTo(port.writable); writer = enc.writer;
    const dec = new TextDecoderStream(); port.readable.pipeTo(dec.writable);
    docLienTuc(dec.readable.getReader());
    await new Promise(r => setTimeout(r, 2000));             // Uno tự reset khi mở cổng
    return true;
  }

  async function docLienTuc(reader) {
    let buf = "";
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      buf += value; let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const dong = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (dong.startsWith("BTN ") && onNut) onNut(parseInt(dong.slice(4)));
      }
    }
    writer = null;
  }

  const gui = async lenh => { if (writer) await writer.write(lenh + "\n"); };

  return {
    ketNoi,
    daKetNoi: () => !!writer,
    bat:   (sku, mau = "0 255 0") => gui(`ON ${oCuaSku(sku)} ${mau}`),   // xanh lá
    batPhu: sku => gui(`ON ${oCuaSku(sku)} 0 60 255`),                   // xanh dương
    tat:   sku => gui(`OFF ${oCuaSku(sku)}`),
    tatHet: () => gui("CLR"),
    xong:  () => gui("DONE"),
    thu:   () => gui("TEST"),
    khiBamNut: fn => { onNut = o => fn(`HK${String(o + 1).padStart(3, "0")}`, o); },
  };
})();
