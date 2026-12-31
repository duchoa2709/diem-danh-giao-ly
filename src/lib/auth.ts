import crypto from "crypto";
import { cookies } from "next/headers";
import { getDatabase } from "./db";

const COOKIE_NAME = "gl_admin_session";

const globalForAuth = globalThis as unknown as {
  __ephemeralAuthSecret?: string;
};

/**
 * BUG-04: Bỏ hoàn toàn khóa cứng trong mã nguồn.
 * - Trên production (Vercel): bắt buộc phải đặt biến môi trường AUTH_SECRET.
 * - Khi chạy local dev nếu chưa đặt .env.local: sinh khóa ngẫu nhiên riêng cho mỗi tiến trình.
 */
function getSecret(): string {
  const fromEnv = process.env.AUTH_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }
  if (process.env.VERCEL || process.env.NODE_ENV === "production") {
    throw new Error(
      "Thiếu biến môi trường AUTH_SECRET (tối thiểu 16 ký tự). Vui lòng cấu hình trong Vercel Environment Variables."
    );
  }
  if (!globalForAuth.__ephemeralAuthSecret) {
    globalForAuth.__ephemeralAuthSecret = crypto.randomBytes(32).toString("hex");
  }
  return globalForAuth.__ephemeralAuthSecret;
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 32).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  const cleanStored = (stored || "").trim();
  if (!cleanStored) return false;
  if (cleanStored.startsWith("scrypt$")) {
    const parts = cleanStored.split("$");
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    try {
      const actualBuf = crypto.scryptSync(plain, salt, 32);
      const expectedBuf = Buffer.from(expectedHex, "hex");
      if (actualBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  }
  // Tương thích ngược nếu quản trị viên sửa trực tiếp mật khẩu dạng text trong Google Trang tính
  const a = Buffer.from(plain);
  const b = Buffer.from(cleanStored);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface SessionPayload {
  username: string;
  fullName: string;
  role: "admin" | "glv";
  exp: number;
}

export function signSession(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  let secret: string;
  try {
    secret = getSecret();
  } catch {
    return null;
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * BUG-09: Đối chiếu lại tài khoản & quyền hiện tại trong DB ở mỗi request
 * (dùng cache đọc ngắn của getDatabase, tự hủy khi thêm/sửa/xóa tài khoản)
 * để khi xóa hoặc hạ quyền tài khoản sẽ có hiệu lực ngay lập tức.
 */
export async function getAdminSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const parsed = verifySessionToken(token);
  if (!parsed) return null;

  try {
    const db = await getDatabase();
    const liveUser = db.admins.find(
      (a) => a.username.toLowerCase() === parsed.username.toLowerCase()
    );
    if (!liveUser) return null;
    return {
      username: liveUser.username,
      fullName: liveUser.fullName,
      role: liveUser.role,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function getSessionCookieName(): string {
  return COOKIE_NAME;
}
