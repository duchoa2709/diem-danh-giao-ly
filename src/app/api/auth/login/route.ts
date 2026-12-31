import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/db";
import {
  getSessionCookieName,
  signSession,
  verifyPassword,
} from "@/lib/auth";
import { checkRateLimit, getClientIp, safeParseJson } from "@/lib/security";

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

    // BUG-10: Giới hạn tần suất đăng nhập chống dò mật khẩu (tối đa 8 lần / 15 phút / IP+username)
    const ip = getClientIp(request);
    const limit = checkRateLimit(
      `login:${ip}:${username.toLowerCase()}`,
      8,
      15 * 60 * 1000
    );
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Quá nhiều lần đăng nhập sai. Vui lòng thử lại sau ${limit.retryAfterSec} giây.`,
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
      secure: process.env.NODE_ENV === "production",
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
