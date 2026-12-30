import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { getStorageMode } from "@/lib/db";

export async function GET() {
  const session = await getAdminSession();
  return NextResponse.json({
    authenticated: Boolean(session),
    user: session
      ? {
          username: session.username,
          fullName: session.fullName,
          role: session.role,
        }
      : null,
    storageMode: getStorageMode(),
  });
}
