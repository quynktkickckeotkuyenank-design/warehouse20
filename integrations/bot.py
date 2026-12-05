"""Bot đặt hàng theo luật, chạy trên máy chủ, mỗi khách (chat_id) một trạng thái riêng.
Chỉ dùng câu trả lời cố định (không tự viết câu, không hứa hàng/giá). Khách nói "ok" chỉ gửi đơn cho quản lý; quản lý bấm Duyệt mới là xác nhận.

Trạng thái: idle -> choose/qty (hỏi lại khi chưa rõ) -> shipping (SĐT, địa chỉ) -> review (khách nói ok) -> waiting (chờ quản lý) ; staff = giao nhân viên."""
import difflib, re
from . import ai_groq, auto_reply, store

norm = auto_reply.norm
STOP = set("cho minh toi em shop lay mua dat goi hop chai lon tui san pham va cai thung sp phan a anh chi nhe nha oi ban".split())
UNITS = r"(goi|hop|chai|lon|tui|cai|thung|sp|san pham|phan|can|cuon|loc|hu)"
BOX = {"HK016": 30, "HK017": 30, "HK018": 24, "HK027": 48, "HK063": 24, "HK066": 24, "HK076": 24}   # 1 thùng = bấy nhiêu đơn vị
PHONE = re.compile(r"(?:\+?84|0)\d{9}")
YES = re.compile(r"(ok|oke|okie|xac nhan|dong y|chot|dung roi|da)")
T = {
    "ask_items": "Bạn muốn đặt món nào? Nhắn tên món và số lượng, ví dụ: “2 gói mì gà, 3 lon sữa đặc”.",
    "ask_ship": "Bạn cho shop xin số điện thoại và địa chỉ nhận hàng nhé.",
    "need_phone": "Shop còn thiếu số điện thoại của bạn. Bạn gửi giúp shop nhé.",
    "need_addr": "Shop còn thiếu địa chỉ nhận hàng của bạn. Bạn gửi giúp shop nhé.",
    "unclear": "Shop chưa hiểu rõ tên món. Bạn nhắn “menu” để xem danh sách, hoặc nhắn “gặp nhân viên” nhé.",
    "pick": "Bạn muốn món nào? Nhắn số giúp shop:\n{list}",
    "qty": "Bạn muốn lấy bao nhiêu {name}? Nhắn số lượng giúp shop.",
    "box": "Bạn cho shop biết {name}: 1 thùng bao nhiêu {unit}? Hoặc nhắn số lượng theo {unit} nhé.",
    "cancel": "Shop đã hủy đơn nháp của bạn. Cần đặt lại bạn cứ nhắn nhé.",
    "no_draft": "Bạn chưa có đơn nháp nào.",
    "redo": "Shop đã xóa các món cũ. Bạn nhắn lại món và số lượng nhé.",
    "staff": "Shop đã chuyển cho nhân viên, bạn vui lòng chờ nhân viên trả lời nhé.",
    "waiting": "Shop đã nhận đơn {code} và chuyển cho quản lý xác nhận. Shop sẽ báo lại khi có kết quả.",
    "waiting_more": "Đơn của bạn đang chờ quản lý xác nhận. Nếu cần hỗ trợ bạn nhắn “gặp nhân viên” nhé.",
    "review_more": "Bạn nhắn “ok” để gửi đơn cho shop xác nhận, “sửa” để làm lại, hoặc “hủy” để hủy nhé.",
    "approved": "Shop đã xác nhận đơn {code}. Shop sẽ chuẩn bị hàng. Cảm ơn bạn!",
    "rejected": "Rất tiếc shop chưa nhận được đơn {code}. Nhân viên sẽ liên hệ bạn sớm.",
    "error": "Shop đang gặp trục trặc, shop đã chuyển cho nhân viên hỗ trợ bạn nhé.",
}

def _name(sku):
    return next((p[1] for p in auto_reply.catalog() if p[0] == sku), sku)

def _unit(sku):
    return next((p[7] for p in auto_reply.catalog() if p[0] == sku), "")

def _score(q, toks, first=""):
    s = 0.5 if first in q else 0
    for w in q:
        if w in toks or (len(w) > 3 and any(difflib.SequenceMatcher(None, w, t).ratio() >= 0.85 for t in toks)): s += 1
    return s

def parse_items(text):
    """Tách tin nhắn thành các dòng: sku (nếu rõ), qty, cands (nếu nhiều món giống nhau), rồi giải thích bằng bảng từ đồng nghĩa + khớp gần đúng."""
    cat, al, out = auto_reply.catalog(), store.aliases(), []
    for seg in re.split(r"[,;\n+]|\s+(?:và|với|va|voi)\s+", text, flags=re.I):
        n = norm(seg)
        if not n: continue
        qty, unit = None, None
        m = re.search(rf"\b(\d+)\s*{UNITS}\b", n) or re.search(r"\bx\s*(\d+)\b", n) or re.search(r"\b(\d+)\b(?!\s*(?:kg|g|ml|l)\b)", n)
        if m:
            qty = int(m.group(1)); unit = m.group(2) if m.lastindex and m.lastindex >= 2 else None
            n = (n[:m.start()] + " " + n[m.end():]).strip()
        sku, cands = next((s for a, s in al.items() if a and f" {a} " in f" {n} "), None), []
        if not sku:
            q = set(n.split()) - STOP
            sc = sorted(((_score(q, set(norm(p[1]).split()), norm(p[1]).split()[0]), p[0]) for p in cat), key=lambda x: (-x[0], x[1])) if q else []
            best = sc[0][0] if sc else 0
            top = [s for v, s in sc if v == best] if best else []
            if len(top) == 1: sku = top[0]
            elif top: cands = top[:5]
        if sku and unit == "thung" and _unit(sku) != "thùng":
            qty = qty * BOX[sku] if sku in BOX and qty else None
            if sku not in BOX: out.append({"sku": sku, "qty": None, "cands": [], "box": True}); continue
        out.append({"sku": sku, "qty": qty, "cands": cands})
    return out

def _summary(d):
    lines = "\n".join(f"- {_name(k)} × {q}" for k, q in d["items"].items())
    ship = f"\nGiao đến: {d.get('who', '')}, {d.get('phone', '')}, {d.get('addr', '')}" if d.get("phone") else ""
    return f"Shop ghi nhận đơn nháp:\n{lines}{ship}"

def _ship(text, d):
    ph = (PHONE.search(re.sub(r"[\s.\-]", "", text)) or [None])[0]
    if ph: d["phone"] = ph
    nm = re.search(r"(?:tên|người nhận)\s*:?\s*([^,;\n\d]{2,30})", text, re.I)
    if nm: d["who"] = nm.group(1).strip()
    ad = text
    if ph: ad = re.sub("[\\s.\\-]?".join(re.escape(c) for c in ph), "  ", ad, count=1)
    ad = re.sub(r"(?:tên|người nhận)\s*:?\s*[^,;\n\d]{2,30}", " ", ad, flags=re.I)
    ad = re.sub(r"(?:địa chỉ|đc|sđt|sdt|số điện thoại)\s*:?", " ", ad, flags=re.I)
    ad = re.sub(r"\s+", " ", ad).strip(" ,;:-")
    if len(ad) >= 8 and (re.search(r"\d", ad) or re.search(r"đường|phường|quận|xã|huyện|thành phố|tỉnh|ấp|hẻm|ngõ", ad, re.I)): d["addr"] = ad

def _next(chat, c, out):
    """Sau khi đã rõ các món: hỏi tiếp việc còn thiếu."""
    d = c["draft"]
    if d.get("queue"): return _ask_queue(chat, c, out)
    if not d.get("items"): store.save_conv(chat, state="idle", draft=d); return out.append(T["ask_items"])
    if not (d.get("phone") and d.get("addr")):
        store.save_conv(chat, state="shipping", draft=d)
        return out.append(T["ask_ship"] if not d.get("phone") and not d.get("addr") else T["need_phone"] if not d.get("phone") else T["need_addr"])
    store.save_conv(chat, state="review", draft=d, fails=0)
    out.append(_summary(d) + "\n" + T["review_more"])

def _ask_queue(chat, c, out):
    d, q = c["draft"], c["draft"]["queue"][0]
    if q.get("box"): st, msg = "qty", T["box"].format(name=_name(q["sku"]), unit=_unit(q["sku"]))
    elif q.get("sku"): st, msg = "qty", T["qty"].format(name=_name(q["sku"]))
    else: st, msg = "choose", T["pick"].format(list="\n".join(f"{i}. {_name(s)}" for i, s in enumerate(q["cands"], 1)))
    store.save_conv(chat, state=st, draft=d); out.append(msg)

def _fail(chat, c, out):
    n = c["fails"] + 1
    if n >= 2: store.save_conv(chat, state="staff", fails=0); out.append(T["staff"])
    else: store.save_conv(chat, fails=n); out.append(T["unclear"])

def _try_ai(chat, c, text, out):
    """Dùng Groq AI hiểu câu tự nhiên; trả True nếu đã xử lý được, False để chạy luật cứng."""
    ai = ai_groq.understand(text, auto_reply.catalog(), c["state"], c["draft"])
    if not ai:
        return False
    d = c["draft"]
    if ai["intent"] == "staff":
        store.save_conv(chat, state="staff"); out.append(T["staff"]); return True
    if ai["intent"] == "cancel":
        if c["state"] == "waiting": store.save_conv(chat, state="staff"); out.append(T["staff"]); return True
        store.save_conv(chat, state="idle", draft={}, fails=0); out.append(T["cancel"] if d.get("items") or d.get("queue") else T["no_draft"]); return True
    if ai["items"] or ai["phone"] or ai["addr"]:
        d.setdefault("items", {})
        for it in ai["items"]: d["items"][it["sku"]] = d["items"].get(it["sku"], 0) + it["qty"]
        _ship(text, d)
        if ai["phone"]: d["phone"] = ai["phone"]
        if ai["addr"]: d["addr"] = ai["addr"]
        if ai["who"]: d["who"] = ai["who"]
        store.save_conv(chat, draft=d, fails=0); _next(chat, store.conv(chat), out); return True
    if ai["intent"] == "chat" and ai["reply"]:
        out.append(ai["reply"]); return True
    return False

def handle(chat, name, text):
    try: return _handle(chat, name, text)
    except Exception:
        store.save_conv(chat, state="staff"); return [T["error"]]

def _handle(chat, name, text):
    c, g, out = store.conv(chat, name), norm(text), []
    d, st = c["draft"], c["state"]
    d.setdefault("who", name)
    # --- lệnh dùng được ở mọi trạng thái
    if g in ("huy", "huy don", "huy don nhap"):
        if st == "waiting": store.save_conv(chat, state="staff"); return [T["staff"]]
        store.save_conv(chat, state="idle", draft={}, fails=0); return [T["cancel"] if d.get("items") or d.get("queue") else T["no_draft"]]
    if g in ("xem don", "xem don hang"): return [_summary(d) if d.get("items") else T["no_draft"]]
    if g in ("nhan vien", "gap nhan vien", "goi nhan vien"): store.save_conv(chat, state="staff"); return [T["staff"]]
    if st == "staff": return []                      # nhân viên đang trả lời, bot im lặng
    if g in ("sua", "sua don", "lam lai"):
        d.update(items={}, queue=[]); store.save_conv(chat, state="idle", draft=d); return [T["redo"]]
    if st == "waiting": return [T["waiting_more"]]
    # --- đang chờ khách chọn / nhập số
    if st in ("choose", "qty"):
        q = d["queue"][0]; m = re.fullmatch(r"\d{1,4}", g)
        if not m: _fail(chat, c, out); return out
        v = int(g)
        if st == "choose":
            if not 1 <= v <= len(q["cands"]): _fail(chat, c, out); return out
            q["sku"], q["cands"] = q["cands"][v - 1], []
            if q.get("qty"): d["queue"].pop(0); d["items"][q["sku"]] = d["items"].get(q["sku"], 0) + q["qty"]
        else:
            if v <= 0: _fail(chat, c, out); return out
            d["queue"].pop(0); d["items"][q["sku"]] = d["items"].get(q["sku"], 0) + v
        c["draft"] = d; store.save_conv(chat, draft=d, fails=0); _next(chat, store.conv(chat), out); return out
    if st == "shipping":
        _ship(text, d)
        if not (d.get("phone") and d.get("addr")) and _try_ai(chat, c, text, out): return out
        store.save_conv(chat, draft=d); _next(chat, store.conv(chat), out); return out
    if st == "review":
        if YES.fullmatch(g):
            oid, code = store.add_order(chat, d.get("who") or name, d["phone"], d["addr"], d["items"])
            store.save_conv(chat, state="waiting", draft={**d, "code": code}, fails=0); return [T["waiting"].format(code=code)]
        r = auto_reply.reply(text)
        if r: return [r]
        return [T["review_more"]]
    # --- idle / items: chào hỏi, menu, hoặc đọc món
    r = auto_reply.reply(text)
    if r: return [r]
    rows = parse_items(text)
    need_ai = (not rows or not all(x["sku"] and x["qty"] and not x.get("box") for x in rows)
               or "?" in text or bool(re.search(r"\b(khong|ko|tu van|hoi|gia|con hang|bao nhieu)\b", g)))
    if need_ai and _try_ai(chat, c, text, out): return out
    if not any(x["sku"] or x["cands"] for x in rows): _fail(chat, c, out); return out
    d.setdefault("items", {}); d["queue"] = []; _ship(text, d)
    for x in rows:
        if x["sku"] and x["qty"] and not x.get("box"): d["items"][x["sku"]] = d["items"].get(x["sku"], 0) + x["qty"]
        elif x["sku"] or x["cands"]: d["queue"].append({k: x.get(k) for k in ("sku", "qty", "cands", "box")})
    store.save_conv(chat, draft=d, fails=0); _next(chat, store.conv(chat), out); return out
