"""Giải thích lỗi mạng bằng tiếng Việt, luôn che token/key."""

def explain(e, secret=""):
    m = str(e)
    if secret:
        m = m.replace(secret, "***")
    low = m.lower()
    if any(k in low for k in ("proxy", "tunnel", "403", "forbidden", "name or service", "max retries")):
        return "Không gọi ra ngoài được. Nếu máy chủ là PythonAnywhere gói miễn phí thì trang này bị chặn (gói miễn phí chỉ gọi được các trang trong danh sách cho phép). Chi tiết: " + m[:120]
    return m[:200]

def http_hint(code):
    return {400: "Kiểm tra tên bảng và tên cột.", 401: "Key sai hoặc chưa bật API trong AppSheet (Settings > Integrations > bật Enable).",
            403: "Key sai hoặc chưa bật API trong AppSheet (Settings > Integrations > bật Enable).", 404: "App ID hoặc tên bảng sai."}.get(code, "")
