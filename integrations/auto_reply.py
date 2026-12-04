"""Trả lời tự động ngay trên máy chủ (không cần mở web): chào hỏi và hỏi mua hàng/menu.
Mọi tin khác vẫn chuyển cho web để tạo đơn."""
import functools, json, os, re, unicodedata

SRC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "js", "00-core.js")
GROUPS = ["Khu A: Lương thực khô", "Khu B: Đồ hộp & đồ khô", "Khu C: Gia vị & dầu ăn", "Khu D: Đồ uống", "Khu E: Bánh kẹo & gia dụng"]
GREET_MSG = "Chào bạn! Shop có thể giúp gì ạ? Bạn nhắn tên sản phẩm và số lượng để đặt hàng, ví dụ: “2 gói mì gà, 3 lon sữa đặc”. Nhắn “menu” để xem sản phẩm đang có."
GREET = re.compile(r"^(hi|hello|helo|hey|alo|chao|xin chao|chao shop|shop oi|ad oi|alo shop|chao ban|chao ad)( [a-z ]{0,12})?$")
ASK = re.compile(r"(^| )(mua|dat) (hang|do|gi|san pham)|mua gi|ban gi|co gi|menu|danh sach|bang gia")

def norm(s):
    s = unicodedata.normalize("NFD", s.lower().replace("đ", "d"))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()

@functools.lru_cache(maxsize=1)
def catalog():
    try:
        return json.loads(re.search(r"const P=(\[\[.*?\]\]);", open(SRC, encoding="utf-8").read(), re.S).group(1))
    except Exception:
        return []

def buy_msg(text=""):
    P = catalog()
    g = norm(text)
    kw = re.sub(r"^(menu|danh sach|bang gia) ", "", g) if re.match(r"(menu|danh sach|bang gia) \S", g) else ""
    if kw:
        hits = [p for p in P if len(p) > 9 and (kw in norm(p[9]) or kw in norm(p[1]))]
        if hits:
            return ("Sản phẩm khớp từ khóa bạn gửi:\n" + "\n".join("- " + p[1] for p in hits[:30]) + "\nBạn nhắn tên món và số lượng để đặt nhé.")[:1900]
    lines = []
    for z, name in enumerate(GROUPS):
        subs = list(dict.fromkeys(p[9] for p in P if p[2] == z and len(p) > 9))
        if subs: lines.append(f"- {name}: " + ", ".join(subs))
    lines = lines or ["- (nhân viên sẽ gửi danh sách sản phẩm)"]
    return ("Shop có các nhóm hàng sau:\n" + "\n".join(lines) + "\nNhắn “menu gạo” để xem chi tiết một nhóm, hoặc nhắn thẳng tên món và số lượng (ví dụ: “2 gói mì gà, 3 lon sữa đặc”).")[:1900]

def reply(text):
    g = norm(text or "")
    if not g or re.search(r"\d", g): return None
    if GREET.match(g): return GREET_MSG
    if ASK.search(g): return buy_msg(text)
    return None
