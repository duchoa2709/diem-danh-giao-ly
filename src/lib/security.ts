/**
 * Bộ giới hạn tần suất (sliding window in-memory) và hàm kiểm tra đầu vào an toàn.
 */

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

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
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  bucket.timestamps.push(now);

  // Dọn bớt bộ nhớ nếu map quá lớn
  if (buckets.size > 5000) {
    for (const [k, b] of buckets.entries()) {
      if (b.timestamps.length === 0 || b.timestamps[b.timestamps.length - 1] <= cutoff) {
        buckets.delete(k);
      }
    }
  }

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
