import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import {
  getSessionCookieName,
  signSession,
  verifyPassword,
} from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  peekRateLimit,
  safeParseJson,
} from "@/lib/security";

function isRequestHttps(request: Request): boolean {
  const xfp = request.headers.get("x-forwarded-proto");
  if (xfp && xfp.split(",")[0].trim().toLowerCase() === "https") {
    return true;
  }
  try {
    if (new URL(request.url).protocol === "https:") return true;
  } catch {
    // ignore
  }
  return Boolean(process.env.VERCEL);
}

export async function POST(request: Request) {
  try {
    const body = await safeParseJson<{ username?: string; password?: string }>(
      request
    );
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    const username = String(body.username || "").trim();
    const password = String(body.password || "").trim();

    if (!username || !password) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ tài khoản và mật khẩu." },
        { status: 400 }
      );
    }

    // BUG-10 + FIX-08: Chống dò mật khẩu (tối đa 8 lần nhập SAI / 15 phút / IP+username),
    // không khóa nhầm khi nhiều Giáo lý viên dùng chung Wi-Fi đăng nhập ĐÚNG mật khẩu
    const ip = getClientIp(request);
    const rateKey = `login_fail:${ip}:${username.toLowerCase()}`;
    const preCheck = peekRateLimit(rateKey, 8, 15 * 60 * 1000);
    if (!preCheck.allowed) {
      return NextResponse.json(
        {
          error: `Quá nhiều lần đăng nhập sai. Vui lòng thử lại sau ${preCheck.retryAfterSec} giây.`,
        },
        { status: 429 }
      );
    }

    const db = await getDatabase();
    const matched = db.admins.find(
      (a) =>
        a.username.toLowerCase() === username.toLowerCase() &&
        verifyPassword(password, a.password)
    );

    if (!matched) {
      checkRateLimit(rateKey, 8, 15 * 60 * 1000);
      return NextResponse.json(
        { error: "Sai tên đăng nhập hoặc mật khẩu." },
        { status: 401 }
      );
    }

    const token = signSession({
      username: matched.username,
      fullName: matched.fullName,
      role: matched.role,
    });

    const response = NextResponse.json({
      ok: true,
      user: {
        username: matched.username,
        fullName: matched.fullName,
        role: matched.role,
      },
    });

    response.cookies.set(getSessionCookieName(), token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isRequestHttps(request),
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đăng nhập" },
      { status: 500 }
    );
  }
}
