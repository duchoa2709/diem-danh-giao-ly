import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  addCatechismAttendance,
  addCatechismAttendanceBatch,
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
      records?: Array<{
        maThe: string;
        trangThai: AttendanceStatus;
        gio?: string;
      }>;
    };

    const db = await getDatabase();
    const today = getVietnamDateString();

    // Hỗ trợ đồng bộ hàng loạt từ hàng đợi tạm trên trình duyệt
    if (Array.isArray(body.records)) {
      if (body.records.length === 0) {
        return NextResponse.json(
          { error: "Danh sách chờ đồng bộ trống." },
          { status: 400 }
        );
      }

      const existingTodaySet = new Set(
        db.catechismAttendance
          .filter((a) => a.ngay === today)
          .map((a) => a.maThe.trim().toUpperCase())
      );

      let duplicateCount = 0;
      const notFoundCodes: string[] = [];
      const newRecords: CatechismAttendance[] = [];

      for (const item of body.records) {
        const code = normalizeStudentCode(item.maThe || "");
        if (!code) continue;
        const student = db.students.find(
          (s) => s.maThe.trim().toUpperCase() === code.toUpperCase()
        );
        if (!student) {
          notFoundCodes.push(code);
          continue;
        }
        const key = student.maThe.trim().toUpperCase();
        if (existingTodaySet.has(key)) {
          duplicateCount += 1;
          continue;
        }
        const status: AttendanceStatus = ALLOWED_STATUSES.includes(
          item.trangThai as AttendanceStatus
        )
          ? (item.trangThai as AttendanceStatus)
          : "Có mặt";

        const record: CatechismAttendance = {
          id: `DD-${Date.now()}-${newRecords.length}`,
          ngay: today,
          gio: item.gio?.trim() || getVietnamTimeString(),
          maThe: student.maThe,
          hoTen: `${student.tenThanh ? `${student.tenThanh} ` : ""}${student.hoTen}`,
          lop: student.lop,
          trangThai: status,
          nguoiDiemDanh: session.fullName,
        };

        newRecords.push(record);
        existingTodaySet.add(key);
      }

      const syncedCount = await addCatechismAttendanceBatch(newRecords);

      return NextResponse.json({
        ok: true,
        syncedCount,
        duplicateCount,
        notFoundCodes,
        message: `Đã đồng bộ ${syncedCount} lượt điểm danh lên Google Trang tính${
          duplicateCount > 0 ? ` (${duplicateCount} lượt đã có từ trước)` : ""
        }${
          notFoundCodes.length > 0
            ? ` • Không tìm thấy mã: ${notFoundCodes.join(", ")}`
            : ""
        }.`,
      });
    }

    const maThe = normalizeStudentCode(body.maThe || "");
    const trangThai: AttendanceStatus = ALLOWED_STATUSES.includes(
      body.trangThai as AttendanceStatus
    )
      ? (body.trangThai as AttendanceStatus)
      : "Có mặt";

    if (!maThe) {
      return NextResponse.json({ error: "Thiếu mã thẻ QR." }, { status: 400 });
    }

    const student = db.students.find(
      (s) => s.maThe.trim().toUpperCase() === maThe.toUpperCase()
    );

    if (!student) {
      return NextResponse.json(
        { error: `Không tìm thấy thiếu nhi có mã "${maThe}" trong Google Trang tính.` },
        { status: 404 }
      );
    }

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
