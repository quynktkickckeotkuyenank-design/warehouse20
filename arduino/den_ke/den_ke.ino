/*
 * den_ke.ino — Firmware Light-to-Pick v2: Arduino Uno + 20 LED pixel WS2811 + 20 nút bấm.
 * Xem hướng dẫn đấu dây/nguồn: arduino/README.md
 *
 * LED: pixel WS2811 nối chuỗi DATA (DIN->DOUT), điều khiển theo địa chỉ 0..19 trên 1 chân (D6).
 *   Thư viện Adafruit NeoPixel hỗ trợ WS2811 ở tốc độ 800kHz: NEO_RGB + NEO_KHZ800.
 *   Nếu màu bị sai kênh (đỏ<->xanh lá) thì đổi LOAI_LED ở dưới sang NEO_GRB + NEO_KHZ800.
 *   QUAN TRỌNG: đọc nhãn trên pixel module của bạn (thường là 5V, có loại 12V) rồi chọn
 *   nguồn rời cho đúng điện áp đó. KHÔNG nuôi 20 LED từ chân 5V của Uno.
 *   Nguồn rời >= 3A cho loại 5V (20 bóng * ~60mA tối đa) và GND phải dùng chung với Uno.
 *
 * GIAO THỨC (USB Serial 9600, mỗi lệnh 1 dòng JSON, kết thúc \n) — Local Bridge gửi:
 *   {"command":"BEGIN","session_id":"...","order_id":"DH001"}     bắt đầu phiên mới (tắt hết LED cũ)
 *   {"command":"PICK","led_id":1,"sku":"HK001","quantity":2,...}  bật LED đó (nhiều LED sáng cùng lúc)
 *   {"command":"COMMIT"}                                          bật xong, Arduino trả STATE
 *   {"command":"OFF","led_id":1}                                  tắt 1 LED
 *   {"command":"CLEAR"} / {"command":"RESET"}                     tắt hết, kết thúc phiên
 *   {"command":"SYNC"} / {"command":"PING"}                       Arduino trả STATE để đồng bộ lại
 * Arduino gửi về (JSON, 1 dòng/sự kiện):
 *   {"event":"READY","led_count":20,"firmware":"den_ke-2.0",...}  kèm dòng thuần "READY" cho web cũ
 *   {"event":"PICK_CONFIRMED","session_id":...,"order_id":...,"sku":...,"led_id":...,"quantity":...,"status":"PICKED"}
 *   {"event":"STATE","session_id":...,"order_id":...,"leds":[{led_id,sku,quantity,state}...]}
 *   {"event":"ERROR","error":"..."}
 * Bấm nút khi đèn đang sáng: tắt đèn ngay, gửi PICK_CONFIRMED 1 lần. Bấm lại khi đèn đã
 * tắt/đã PICKED thì bỏ qua (chống trùng ngay trong firmware; máy chủ cũng kiểm tra lại).
 *
 * Tương thích ngược với web cũ (khi không dùng Local Bridge, trình duyệt nối thẳng USB):
 *   "L"+20 ký tự 0/1/2 như cũ, lệnh ON/OFF/CLR/DONE/TEST của den_arduino.js, và khi bấm nút
 *   Arduino vẫn gửi thêm dòng thuần "B<o>" / "BTN <o>" mà các file web đó đang đọc.
 */

#include <Adafruit_NeoPixel.h>

// ---------- Cấu hình (đổi ở đây nếu đấu dây/phần cứng khác) ----------
const int SO_LED = 20;                       // số LED pixel = số vị trí vật lý (khớp LED_COUNT ở light_to_pick.py)
const int PIN_LED = 6;                       // chân nối DIN của pixel đầu tiên
#define LOAI_LED NEO_RGB + NEO_KHZ800        // WS2811 (800kHz). Sai màu thì thử NEO_GRB + NEO_KHZ800
const uint8_t DO_SANG = 150;                 // độ sáng 0..255 (vẫn phải dùng nguồn rời, xem README)
const unsigned long BAUD = 9600;             // khớp Serial của Local Bridge và web/js/72-den-ke.js
const unsigned long NHAY_MS = 400;           // nửa chu kỳ nhấp nháy (chỉ chế độ cũ "2")
const unsigned long CHONG_RUNG_MS = 40;
const int COT_PIN[5] = {A0, A1, A2, A3, A4}; // 20 nút nối ma trận 4 hàng x 5 cột (xem README)
const int HANG_PIN[4] = {2, 3, 4, 5};

// Màu: xanh lá = cần lấy hàng, vàng = ô lấy tiếp theo (chế độ cũ)
const uint8_t MAU_XANH[3] = {0, 255, 0};
const uint8_t MAU_VANG[3] = {255, 170, 0};

// ---------- Trạng thái từng LED ----------
// mode: 0 tắt | 1 sáng chờ lấy (WAITING) | 2 sáng nhấp nháy vàng (chế độ cũ) | 3 đã lấy xong (PICKED, đèn tắt)
Adafruit_NeoPixel dai(SO_LED, PIN_LED, LOAI_LED);
char sku[20][10];
uint8_t sl[20], modeLed[20], mauR[20], mauG[20], mauB[20];
bool dungMauRieng[20];

char orderId[16] = "";
char sessionId[40] = "";
bool coSession = false;

bool dangTest = false;
unsigned long lucBatDauTest = 0;
int oDangTest = -1;
int phaNhay = 0;

void veLan(int o, uint8_t r, uint8_t g, uint8_t b) { dai.setPixelColor(o, dai.Color(r, g, b)); }

void ve() {
  bool sang = ((millis() / NHAY_MS) % 2 == 0);
  for (int o = 0; o < SO_LED; o++) {
    if (modeLed[o] == 1) {
      if (dungMauRieng[o]) veLan(o, mauR[o], mauG[o], mauB[o]);
      else veLan(o, MAU_XANH[0], MAU_XANH[1], MAU_XANH[2]);
    } else if (modeLed[o] == 2) {
      if (sang) veLan(o, MAU_VANG[0], MAU_VANG[1], MAU_VANG[2]); else veLan(o, 0, 0, 0);
    } else {
      veLan(o, 0, 0, 0);
    }
  }
  dai.show();
}

void xoaPhien() {
  coSession = false;
  orderId[0] = '\0';
  sessionId[0] = '\0';
  for (int o = 0; o < SO_LED; o++) { modeLed[o] = 0; sku[o][0] = '\0'; sl[o] = 0; dungMauRieng[o] = false; }
}

// ---------- Gửi JSON về máy tính ----------
void guiSTATE() {
  Serial.print("{\"event\":\"STATE\",\"session_id\":\""); Serial.print(sessionId);
  Serial.print("\",\"order_id\":\""); Serial.print(orderId);
  Serial.print("\",\"leds\":[");
  bool dau = true;
  for (int o = 0; o < SO_LED; o++) {
    if (modeLed[o] == 0 && sku[o][0] == '\0') continue;
    if (!dau) Serial.print(",");
    dau = false;
    Serial.print("{\"led_id\":"); Serial.print(o + 1);
    Serial.print(",\"sku\":\""); Serial.print(sku[o]);
    Serial.print("\",\"quantity\":"); Serial.print(sl[o]);
    Serial.print(",\"state\":\"");
    Serial.print(modeLed[o] == 3 ? "PICKED" : (modeLed[o] == 0 ? "OFF" : "WAITING"));
    Serial.print("\"}");
  }
  Serial.println("]}");
}

void guiLoi(const char* loi) {
  Serial.print("{\"event\":\"ERROR\",\"error\":\""); Serial.print(loi); Serial.println("\"}");
}

void guiPickConfirmed(int o) {
  Serial.print("{\"event\":\"PICK_CONFIRMED\",\"session_id\":\""); Serial.print(sessionId);
  Serial.print("\",\"order_id\":\""); Serial.print(orderId);
  Serial.print("\",\"sku\":\""); Serial.print(sku[o]);
  Serial.print("\",\"led_id\":"); Serial.print(o + 1);
  Serial.print(",\"quantity\":"); Serial.print(sl[o]);
  Serial.println(",\"status\":\"PICKED\"}");
}

// ---------- Đọc lệnh JSON (tự phân tích tối giản, không cần thư viện JSON) ----------
bool timKhoa(const char* dong, const char* khoa, const char** giaTri) {
  char pat[24];
  int kl = strlen(khoa);
  if (kl + 3 >= (int)sizeof(pat)) return false;
  pat[0] = '"'; memcpy(pat + 1, khoa, kl); pat[1 + kl] = '"'; pat[2 + kl] = ':'; pat[3 + kl] = '\0';
  const char* p = strstr(dong, pat);
  if (!p) return false;
  *giaTri = p + kl + 3;
  return true;
}

bool layText(const char* dong, const char* khoa, char* ketQua, int maxLen) {
  const char* p;
  if (!timKhoa(dong, khoa, &p)) return false;
  while (*p == ' ' || *p == '\t') p++;
  int n = 0;
  if (*p == '"') {
    p++;
    while (*p && *p != '"' && n < maxLen - 1) {
      if (isalnum((unsigned char)*p) || *p == '-' || *p == '_' || *p == '.') ketQua[n++] = *p;
      p++;
    }
  } else {
    while (*p && *p != ',' && *p != '}' && n < maxLen - 1) { ketQua[n++] = *p; p++; }
  }
  ketQua[n] = '\0';
  return n > 0;
}

bool laySo(const char* dong, const char* khoa, int& ketQua) {
  const char* p;
  if (!timKhoa(dong, khoa, &p)) return false;
  ketQua = atoi(p);
  return true;
}

void batTest() { dangTest = true; lucBatDauTest = millis(); oDangTest = -1; }

void xuLyJson(char* dong) {
  char lenh[16] = "";
  if (!layText(dong, "command", lenh, sizeof(lenh))) { guiLoi("missing_command"); return; }

  if (strcmp(lenh, "BEGIN") == 0) {
    xoaPhien();
    layText(dong, "order_id", orderId, sizeof(orderId));
    layText(dong, "session_id", sessionId, sizeof(sessionId));
    coSession = true;
    ve();
  } else if (strcmp(lenh, "PICK") == 0) {
    char ord[16] = "", ses[40] = "", maSku[10] = "";
    layText(dong, "order_id", ord, sizeof(ord));
    layText(dong, "session_id", ses, sizeof(ses));
    if (ses[0] && sessionId[0] && strcmp(ses, sessionId) != 0) { guiLoi("stale_session"); return; }
    if ((ord[0] && orderId[0] && strcmp(ord, orderId) != 0) || (!coSession && (ord[0] || ses[0]))) {
      xoaPhien();   // lệnh PICK của phiên mới đến mà chưa có BEGIN: tự bắt đầu phiên mới
      if (ord[0]) strcpy(orderId, ord);
      if (ses[0]) strcpy(sessionId, ses);
      coSession = true;
    }
    int led_id = 0;
    if (!laySo(dong, "led_id", led_id) || led_id < 1 || led_id > SO_LED) { guiLoi("bad_led_id"); return; }
    int o = led_id - 1;
    layText(dong, "sku", maSku, sizeof(maSku));
    strcpy(sku[o], maSku);
    int q = 1;
    laySo(dong, "quantity", q);
    sl[o] = (uint8_t)constrain(q, 1, 255);
    modeLed[o] = 1;
    dungMauRieng[o] = false;
    ve();
  } else if (strcmp(lenh, "COMMIT") == 0) {
    ve();
    guiSTATE();
  } else if (strcmp(lenh, "OFF") == 0) {
    int led_id = 0;
    if (laySo(dong, "led_id", led_id) && led_id >= 1 && led_id <= SO_LED) {
      int o = led_id - 1;
      modeLed[o] = 0; sku[o][0] = '\0'; sl[o] = 0; dungMauRieng[o] = false;
      ve();
    }
  } else if (strcmp(lenh, "CLEAR") == 0 || strcmp(lenh, "RESET") == 0) {
    xoaPhien();
    ve();
    guiSTATE();
  } else if (strcmp(lenh, "SYNC") == 0 || strcmp(lenh, "PING") == 0) {
    guiSTATE();
  } else if (strcmp(lenh, "TEST") == 0) {
    batTest();
  } else {
    guiLoi("unknown_command");
  }
}

void xuLyDong(char* dong) {
  if (dong[0] == '\0') return;
  if (dong[0] == '{') { xuLyJson(dong); return; }

  // ----- chế độ cũ tương thích web/js/72-den-ke.js + den_arduino.js -----
  if (dong[0] == 'L') {
    int len = strlen(dong);
    xoaPhien();
    for (int o = 0; o < SO_LED; o++) {
      char c = (o + 1 < len) ? dong[o + 1] : '0';
      modeLed[o] = (c == '1') ? 1 : (c == '2' ? 2 : 0);
    }
    ve();
  } else if (strncmp(dong, "ON ", 3) == 0) {
    int o, r, g, b;
    if (sscanf(dong + 3, "%d %d %d %d", &o, &r, &g, &b) == 4 && o >= 0 && o < SO_LED) {
      modeLed[o] = 1; dungMauRieng[o] = true; sku[o][0] = '\0'; sl[o] = 0;
      mauR[o] = constrain(r, 0, 255); mauG[o] = constrain(g, 0, 255); mauB[o] = constrain(b, 0, 255);
      ve();
    }
  } else if (strncmp(dong, "OFF ", 4) == 0) {
    int o;
    if (sscanf(dong + 4, "%d", &o) == 1 && o >= 0 && o < SO_LED) { modeLed[o] = 0; dungMauRieng[o] = false; ve(); }
  } else if (strcmp(dong, "CLR") == 0 || strcmp(dong, "DONE") == 0) {
    xoaPhien(); ve();
  } else if (strcmp(dong, "TEST") == 0) {
    batTest();
  }
}

char dong[256];
int doDaiDong = 0;

void docSerial() {
  while (Serial.available() > 0) {
    char c = Serial.read();
    if (c == '\n') { dong[doDaiDong] = '\0'; xuLyDong(dong); doDaiDong = 0; }
    else if (c != '\r' && doDaiDong < (int)sizeof(dong) - 1) dong[doDaiDong++] = c;
  }
}

// ---------- Quét 20 nút theo ma trận 4x5, chống rung, chỉ báo 1 lần khi vừa bấm ----------
bool nutTho[20], nutOnDinh[20];
unsigned long lucNhoNut[20];

void khiBamNut(int o) {
  if (dangTest) return;
  if (modeLed[o] != 1 && modeLed[o] != 2) return;   // đèn không sáng / đã PICKED: không xác nhận trùng
  bool coPhien = coSession && sku[o][0] != '\0';
  modeLed[o] = 3;                                    // tắt đèn ngay, giữ SKU để báo cáo + nhớ trạng thái
  dungMauRieng[o] = false;
  ve();
  if (coPhien) guiPickConfirmed(o);
  Serial.print("B"); Serial.println(o);              // 72-den-ke.js đọc dòng thuần này
  Serial.print("BTN "); Serial.println(o);           // den_arduino.js đọc dòng này
}

void quetNut() {
  unsigned long bayGio = millis();
  for (int h = 0; h < 4; h++) {
    for (int i = 0; i < 4; i++) digitalWrite(HANG_PIN[i], i == h ? LOW : HIGH);
    delayMicroseconds(30);
    for (int c = 0; c < 5; c++) {
      int o = h * 5 + c;
      bool dangBam = (digitalRead(COT_PIN[c]) == LOW);
      if (dangBam != nutTho[o]) { nutTho[o] = dangBam; lucNhoNut[o] = bayGio; }
      if (dangBam != nutOnDinh[o] && bayGio - lucNhoNut[o] >= CHONG_RUNG_MS) {
        nutOnDinh[o] = dangBam;
        if (dangBam) khiBamNut(o);
      }
    }
  }
  for (int i = 0; i < 4; i++) digitalWrite(HANG_PIN[i], HIGH);
}

// ---------- TEST: quét từng LED, xong quay lại trạng thái cũ ----------
void xuLyTest() {
  int o = (millis() - lucBatDauTest) / 120;
  if (o >= SO_LED) { dangTest = false; oDangTest = -1; ve(); return; }
  if (o == oDangTest) return;
  oDangTest = o;
  for (int i = 0; i < SO_LED; i++) veLan(i, 0, 0, 0);
  veLan(o, MAU_XANH[0], MAU_XANH[1], MAU_XANH[2]);
  dai.show();
}

void setup() {
  Serial.begin(BAUD);
  for (int i = 0; i < 4; i++) { pinMode(HANG_PIN[i], OUTPUT); digitalWrite(HANG_PIN[i], HIGH); }
  for (int i = 0; i < 5; i++) pinMode(COT_PIN[i], INPUT_PULLUP);

  dai.begin();
  dai.setBrightness(DO_SANG);
  xoaPhien();
  ve();

  batTest();   // tự quét thử LED khi cấp điện / nạp chương trình
  Serial.println("READY");   // dòng thuần cho web/js/72-den-ke.js
  Serial.print("{\"event\":\"READY\",\"led_count\":"); Serial.print(SO_LED);
  Serial.println(",\"firmware\":\"den_ke-2.0\",\"protocol\":\"json-lines\"}");
}

void loop() {
  docSerial();
  quetNut();
  if (dangTest) {
    xuLyTest();
  } else {
    int pha = (millis() / NHAY_MS) % 2;
    if (pha != phaNhay) { phaNhay = pha; ve(); }
  }
}
