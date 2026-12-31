import { NextResponse } from "next/server";
import { getSessionCookieName } from "@/lib/auth";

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
  const response = NextResponse.json({ ok: true });
  response.cookies.set(getSessionCookieName(), "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isRequestHttps(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}
