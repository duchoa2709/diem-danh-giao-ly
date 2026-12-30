/**
 * Chuẩn hóa chuỗi quét từ mã QR / nhập tay để chỉ lấy mã số học viên.
 * Ví dụ:
 * - "https://ccams.thongtinxuanloc.com/gxthaixuan/2023006" -> "2023006"
 * - "https://tini.thongtinxuanloc.com/hv/thaixuan/2025065?x=1" -> "2025065"
 * - "2023006" -> "2023006"
 */
export function normalizeStudentCode(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const segments = url.pathname
        .split("/")
        .map((s) => decodeURIComponent(s).trim())
        .filter(Boolean);
      if (segments.length > 0) {
        return segments[segments.length - 1];
      }
    } catch {
      // fallback below
    }
  }

  const noQuery = trimmed.split(/[?#]/)[0].replace(/\/+$/, "");
  if (noQuery.includes("/")) {
    const parts = noQuery.split("/").filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1].trim();
    }
  }

  return trimmed;
}
