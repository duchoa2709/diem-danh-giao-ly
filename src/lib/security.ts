/**
 * Bộ giới hạn tần suất (sliding window in-memory) và hàm kiểm tra đầu vào an toàn.
 */

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

function pruneBuckets(cutoff: number) {
  if (buckets.size > 5000) {
    for (const [k, b] of buckets.entries()) {
      if (
        b.timestamps.length === 0 ||
        b.timestamps[b.timestamps.length - 1] <= cutoff
      ) {
        buckets.delete(k);
      }
    }
  }
}

/**
 * Kiểm tra xem khóa đã chạm ngưỡng giới hạn chưa (KHÔNG ghi nhận lượt mới).
 * Dùng cho đăng nhập: chỉ ghi nhận lượt phạt khi đăng nhập SAI mật khẩu,
 * tránh khóa nhầm nhiều Giáo lý viên dùng chung mạng Wi-Fi giáo xứ khi đăng nhập đúng.
 */
export function peekRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = buckets.get(key);
  if (!bucket) {
    return { allowed: true, retryAfterSec: 0 };
  }
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] || now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { timestamps: [] };
    buckets.set(key, bucket);
  }
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] || now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    return { allowed: false, retryAfterSec };
  }

  bucket.timestamps.push(now);
  pruneBuckets(cutoff);

  return { allowed: true, retryAfterSec: 0 };
}

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

/**
 * Đọc JSON body an toàn: trả null nếu JSON sai cú pháp (để API trả 400 thay vì 500).
 */
export async function safeParseJson<T = Record<string, unknown>>(
  request: Request
): Promise<T | null> {
  try {
    const data = await request.json();
    if (data && typeof data === "object") {
      return data as T;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Kiểm tra URL chỉ chấp nhận giao thức http:// hoặc https:// (chống javascript: XSS).
 */
export function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Làm sạch và chuyển đổi mã SVG thô (nếu người dùng dán <svg>...</svg>) sang data:image/svg+xml;base64,...
 * đồng thời loại bỏ thẻ <script>, foreignObject và thuộc tính sự kiện on* để chống XSS.
 */
export function normalizeAndValidateLogoUrl(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) return { ok: true, value: "" };

  // Cho phép dán trực tiếp mã <svg ...>...</svg>
  if (/^<svg[\s>]/i.test(trimmed) && /<\/svg>$/i.test(trimmed)) {
    const sanitizedSvg = trimmed
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/javascript:/gi, "");
    const b64 = Buffer.from(sanitizedSvg, "utf8").toString("base64");
    return { ok: true, value: `data:image/svg+xml;base64,${b64}` };
  }

  // Cho phép đường dẫn tương đối nội bộ (/logo.png) nhưng không phải protocol-relative (//evil.com)
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return { ok: true, value: trimmed };
  }

  // Cho phép URL http/https hợp lệ
  if (isSafeHttpUrl(trimmed)) {
    return { ok: true, value: trimmed };
  }

  // Cho phép data:image/* an toàn
  if (
    /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,[a-zA-Z0-9+/=\s]+$/i.test(
      trimmed
    )
  ) {
    if (trimmed.toLowerCase().startsWith("data:image/svg+xml;base64,")) {
      try {
        const b64Part = trimmed.slice(trimmed.indexOf(",") + 1);
        const decoded = Buffer.from(b64Part, "base64").toString("utf8");
        const cleaned = decoded
          .replace(/<script[\s\S]*?<\/script>/gi, "")
          .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
          .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
          .replace(/javascript:/gi, "");
        return {
          ok: true,
          value: `data:image/svg+xml;base64,${Buffer.from(
            cleaned,
            "utf8"
          ).toString("base64")}`,
        };
      } catch {
        return { ok: false, error: "Dữ liệu ảnh SVG không hợp lệ." };
      }
    }
    return { ok: true, value: trimmed };
  }

  return {
    ok: false,
    error:
      "Logo chỉ chấp nhận đường link https://, ảnh tải lên từ máy, hoặc mã <svg>...</svg> hợp lệ.",
  };
}

/**
 * Chống chèn công thức Google Sheets (CSV/Formula Injection):
 * nếu chuỗi bắt đầu bằng =, +, -, @, \t, \r thì thêm dấu nháy đơn phía trước.
 */
export function sanitizeSheetCell(val: string): string {
  const s = (val || "").trim();
  if (!s) return "";
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}
