import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  buildLast7Days,
  readAnalytics,
  recordAnalyticsEvent,
  resetAnalytics,
  type AnalyticsEventType,
} from "@/lib/analytics";
import { getVietnamDateString } from "@/lib/db";
import { checkRateLimit, getClientIp, safeParseJson } from "@/lib/security";

const VALID_TYPES = new Set<AnalyticsEventType>([
  "parent_visit",
  "admin_visit",
  "qr_scan",
  "mass_check",
]);

export async function POST(request: Request) {
  try {
    // BUG-19: Giới hạn chống spam thống kê (tối đa 12 sự kiện / phút / IP)
    const ip = getClientIp(request);
    const limit = checkRateLimit(`analytics:${ip}`, 12, 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Quá nhiều yêu cầu thống kê." },
        { status: 429 }
      );
    }

    const body = await safeParseJson<{ type?: AnalyticsEventType }>(request);
    const type = body?.type;
    if (!type || !VALID_TYPES.has(type)) {
      return NextResponse.json(
        { error: "Loại sự kiện không hợp lệ." },
        { status: 400 }
      );
    }

    const ua = request.headers.get("user-agent") || "";
    const device = /Android|iPhone|iPad|iPod|Mobile/i.test(ua)
      ? "mobile"
      : "desktop";

    await recordAnalyticsEvent(type, device);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền xem thống kê truy cập." },
      { status: 403 }
    );
  }

  const data = await readAnalytics();
  const today = getVietnamDateString();
  const todayStat = data.daily[today] || {
    date: today,
    visits: 0,
    parentVisits: 0,
    adminVisits: 0,
    scans: 0,
    massChecks: 0,
  };
  const last7Days = buildLast7Days(data);
  const weekVisits = last7Days.reduce((sum, d) => sum + d.visits, 0);

  return NextResponse.json({
    today,
    todayStat,
    weekVisits,
    totalVisits: data.totalVisits,
    totalScans: data.totalScans,
    totalMassChecks: data.totalMassChecks,
    mobileVisits: data.mobileVisits,
    desktopVisits: data.desktopVisits,
    last7Days,
    recentEvents: data.recentEvents.slice(0, 12),
  });
}

export async function DELETE() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền đặt lại thống kê." },
      { status: 403 }
    );
  }

  await resetAnalytics();
  return NextResponse.json({ ok: true });
}
