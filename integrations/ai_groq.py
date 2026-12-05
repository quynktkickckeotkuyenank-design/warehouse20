"""Tích hợp Groq AI hỗ trợ bot Zalo hiểu ngôn ngữ tự nhiên và tư vấn theo danh mục.
Luôn fallback về None nếu thiếu GROQ_API_KEY hoặc API lỗi để bot.py xử lý bằng luật cứng."""
import json, os, re, requests

URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_MODEL = "openai/gpt-oss-20b"


def understand(text, catalog, state="idle", draft=None):
    """Phân tích tin nhắn khách hàng bằng Groq, trả về dict đã kiểm tra hợp lệ hoặc None."""
    key = os.environ.get("GROQ_API_KEY", "").strip()
    if not key or not text or not text.strip():
        return None
    model = os.environ.get("GROQ_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL
    valid = {p[0] for p in catalog}
    sku_lines = "\n".join(f"{p[0]}: {p[1]} ({p[7]})" for p in catalog)
    sys_prompt = (
        "Bạn là trợ lý bán hàng Zalo cho Smart Warehouse. "
        "Chỉ dùng đúng mã SKU trong danh mục dưới đây, không tự bịa mã hay giá. "
        "Trả về DUY NHẤT JSON hợp lệ theo mẫu:\n"
        '{"intent":"order|chat|cancel|staff","items":[{"sku":"HK001","qty":1}],'
        '"phone":"","addr":"","who":"","reply":""}\n'
        "- intent='order': khi khách đặt/thêm món hoặc cung cấp SĐT/địa chỉ giao hàng.\n"
        "- intent='chat': khi khách hỏi thông tin/tư vấn sản phẩm (viết reply ngắn gọn, lịch sự bằng tiếng Việt).\n"
        "- intent='cancel': khi khách muốn hủy đơn; intent='staff': khi khách đòi gặp nhân viên.\n"
        "- Nếu khách nói '1 thùng' mì gói (HK016/HK017)=30, mì ly (HK018)=24, sữa đặc (HK027)=48, nước ngọt/trà/tăng lực (HK063/HK066/HK076)=24.\n\n"
        f"Danh mục:\n{sku_lines}"
    )
    user_prompt = f"Trạng thái hiện tại: {state}\nĐơn nháp hiện tại: {json.dumps(draft or {}, ensure_ascii=False)}\nKhách nhắn: {text[:1000]}"
    try:
        r = requests.post(
            URL,
            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            json={
                "model": model,
                "messages": [{"role": "system", "content": sys_prompt}, {"role": "user", "content": user_prompt}],
                "temperature": 0.1,
                "max_tokens": 800,
                "response_format": {"type": "json_object"},
            },
            timeout=10,
        )
        if r.status_code != 200:
            return None
        raw = r.json()["choices"][0]["message"]["content"]
        data = json.loads(raw)
    except Exception:
        return None

    items = []
    for it in data.get("items") or []:
        if not isinstance(it, dict):
            continue
        sku = str(it.get("sku", "")).strip().upper()
        try:
            qty = int(it.get("qty", 0))
        except (TypeError, ValueError):
            qty = 0
        if sku in valid and 1 <= qty <= 9999:
            items.append({"sku": sku, "qty": qty})

    phone = re.sub(r"[\s.\-]", "", str(data.get("phone") or ""))
    if not re.fullmatch(r"(?:\+?84|0)\d{9}", phone):
        phone = ""
    addr = str(data.get("addr") or "").strip()[:200]
    who = str(data.get("who") or "").strip()[:40]
    intent = data.get("intent") if data.get("intent") in ("order", "chat", "cancel", "staff") else ("order" if (items or phone or addr) else "chat")
    reply = str(data.get("reply") or "").strip()[:800]
    return {"intent": intent, "items": items, "phone": phone, "addr": addr, "who": who, "reply": reply}
