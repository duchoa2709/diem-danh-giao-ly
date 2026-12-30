import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  addCatechismAttendance,
  getDatabase,
  getVietnamDateString,
  getVietnamTimeString,
} from "@/lib/db";
import { getTodayAttendanceGate } from "@/lib/attendance-schedule";
import { normalizeStudentCode } from "@/lib/student-code";
import type { AttendanceStatus, CatechismAttendance } from "@/types";

const ALLOWED_STATUSES: AttendanceStatus[] = [
  "Có mặt",
  "Có phép",
  "Không phép",
];

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }
  try {
    const [db, gate] = await Promise.all([
      getDatabase(),
      getTodayAttendanceGate(),
    ]);
    const today = getVietnamDateString();
    const todayList = db.catechismAttendance.filter((a) => a.ngay === today);
    return NextResponse.json({
      today,
      gate,
      records: db.catechismAttendance.slice(0, 50),
      todayCount: todayList.length,
      totalStudents: db.students.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải điểm danh" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }

  try {
    // Kiểm tra hôm nay có thuộc 2 ngày học giáo lý và không phải ngày nghỉ không
    const gate = await getTodayAttendanceGate();
    if (!gate.allowed) {
      return NextResponse.json(
        {
          error:
            gate.reason ||
            "Chức năng điểm danh đang tạm khóa ngoài ngày học giáo lý.",
          gate,
        },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      maThe?: string;
      trangThai?: AttendanceStatus;
    };
    const maThe = normalizeStudentCode(body.maThe || "");
    const trangThai: AttendanceStatus = ALLOWED_STATUSES.includes(
      body.trangThai as AttendanceStatus
    )
      ? (body.trangThai as AttendanceStatus)
      : "Có mặt";

    if (!maThe) {
      return NextResponse.json({ error: "Thiếu mã thẻ QR." }, { status: 400 });
    }

    const db = await getDatabase();
    const student = db.students.find(
      (s) => s.maThe.trim().toUpperCase() === maThe.toUpperCase()
    );

    if (!student) {
      return NextResponse.json(
        { error: `Không tìm thấy thiếu nhi có mã "${maThe}" trong Google Trang tính.` },
        { status: 404 }
      );
    }

    const today = getVietnamDateString();
    const alreadyChecked = db.catechismAttendance.find(
      (a) =>
        a.ngay === today &&
        a.maThe.trim().toUpperCase() === student.maThe.trim().toUpperCase()
    );

    if (alreadyChecked) {
      return NextResponse.json(
        {
          alreadyExists: true,
          message: `${student.tenThanh} ${student.hoTen} đã được điểm danh hôm nay lúc ${alreadyChecked.gio}.`,
          record: alreadyChecked,
        },
        { status: 200 }
      );
    }

    const record: CatechismAttendance = {
      id: `DD-${Date.now()}`,
      ngay: today,
      gio: getVietnamTimeString(),
      maThe: student.maThe,
      hoTen: `${student.tenThanh ? `${student.tenThanh} ` : ""}${student.hoTen}`,
      lop: student.lop,
      trangThai,
      nguoiDiemDanh: session.fullName,
    };

    await addCatechismAttendance(record);

    return NextResponse.json({
      ok: true,
      message: `Điểm danh thành công: ${record.hoTen} (${record.lop})`,
      record,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu điểm danh" },
      { status: 500 }
    );
  }
}
