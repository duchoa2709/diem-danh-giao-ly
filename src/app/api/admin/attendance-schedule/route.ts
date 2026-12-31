import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  getTodayAttendanceGate,
  readAttendanceSchedule,
  writeAttendanceSchedule,
} from "@/lib/attendance-schedule";
import { safeParseJson } from "@/lib/security";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  const config = await readAttendanceSchedule();
  const gate = await getTodayAttendanceGate();
  return NextResponse.json({ config, gate });
}

// Cập nhật 2 ngày trong tuần được phép điểm danh (chỉ Admin)
export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền cài đặt lịch điểm danh." },
      { status: 403 }
    );
  }

  try {
    const body = await safeParseJson<{ allowedWeekdays?: number[] }>(request);
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }
    const days = Array.isArray(body.allowedWeekdays)
      ? Array.from(
          new Set(
            body.allowedWeekdays
              .map(Number)
              .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
          )
        )
      : [];

    if (days.length === 0 || days.length > 2) {
      return NextResponse.json(
        { error: "Vui lòng chọn 1 hoặc 2 ngày trong tuần để mở điểm danh." },
        { status: 400 }
      );
    }

    const config = await readAttendanceSchedule();
    config.allowedWeekdays = days;
    await writeAttendanceSchedule(config);
    const gate = await getTodayAttendanceGate();
    return NextResponse.json({ ok: true, config, gate });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu ngày điểm danh" },
      { status: 500 }
    );
  }
}

// Thêm lịch nghỉ (VD: Thứ 3 nghỉ Tết)
export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền thêm lịch nghỉ." },
      { status: 403 }
    );
  }

  try {
    const body = await safeParseJson<{ date?: string; reason?: string }>(
      request
    );
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }
    const date = String(body.date || "").trim();
    const reason = String(body.reason || "").trim() || "Nghỉ học giáo lý";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Vui lòng chọn ngày nghỉ hợp lệ." },
        { status: 400 }
      );
    }

    const config = await readAttendanceSchedule();
    const existingIdx = config.holidays.findIndex((h) => h.date === date);
    if (existingIdx >= 0) {
      config.holidays[existingIdx].reason = reason;
    } else {
      config.holidays.push({
        id: `HOL-${Date.now()}`,
        date,
        reason,
      });
    }
    config.holidays.sort((a, b) => a.date.localeCompare(b.date));
    await writeAttendanceSchedule(config);
    const gate = await getTodayAttendanceGate();
    return NextResponse.json({ ok: true, config, gate });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi thêm lịch nghỉ" },
      { status: 500 }
    );
  }
}

// Sửa lý do / ngày nghỉ
export async function PATCH(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền sửa lịch nghỉ." },
      { status: 403 }
    );
  }

  try {
    const body = await safeParseJson<{
      id?: string;
      date?: string;
      reason?: string;
    }>(request);
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Thiếu ID lịch nghỉ." }, { status: 400 });
    }

    const config = await readAttendanceSchedule();
    const idx = config.holidays.findIndex((h) => h.id === id);
    if (idx === -1) {
      return NextResponse.json(
        { error: "Không tìm thấy lịch nghỉ cần sửa." },
        { status: 404 }
      );
    }

    const nextDate =
      body.date !== undefined ? String(body.date).trim() : config.holidays[idx].date;
    // BUG-15: Kiểm tra định dạng YYYY-MM-DD khi PATCH giống như POST
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      return NextResponse.json(
        { error: "Ngày nghỉ không đúng định dạng YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const duplicateHoliday = config.holidays.some(
      (h, hIdx) => hIdx !== idx && h.date === nextDate
    );
    if (duplicateHoliday) {
      return NextResponse.json(
        { error: `Ngày ${nextDate} đã có trong danh sách lịch nghỉ.` },
        { status: 409 }
      );
    }

    const nextReason =
      body.reason !== undefined
        ? String(body.reason).trim() || "Nghỉ học giáo lý"
        : config.holidays[idx].reason;

    config.holidays[idx] = { id, date: nextDate, reason: nextReason };
    config.holidays.sort((a, b) => a.date.localeCompare(b.date));
    await writeAttendanceSchedule(config);
    const gate = await getTodayAttendanceGate();
    return NextResponse.json({ ok: true, config, gate });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi sửa lịch nghỉ" },
      { status: 500 }
    );
  }
}

// Xóa lịch nghỉ
export async function DELETE(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền xóa lịch nghỉ." },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Thiếu ID lịch nghỉ." }, { status: 400 });
    }

    const config = await readAttendanceSchedule();
    config.holidays = config.holidays.filter((h) => h.id !== id);
    await writeAttendanceSchedule(config);
    const gate = await getTodayAttendanceGate();
    return NextResponse.json({ ok: true, config, gate });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa lịch nghỉ" },
      { status: 500 }
    );
  }
}
