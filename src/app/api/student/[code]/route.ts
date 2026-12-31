import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { getDatabase, getStorageMode } from "@/lib/db";
import { readAttendanceSchedule } from "@/lib/attendance-schedule";
import { normalizeStudentCode } from "@/lib/student-code";
import { checkRateLimit, getClientIp } from "@/lib/security";
import type { StudentProfileResponse } from "@/types";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const session = await getAdminSession();

    // BUG-12: Giới hạn tần suất tra cứu công khai chống quét hàng loạt mã học viên
    if (!session) {
      const ip = getClientIp(request);
      const limit = checkRateLimit(`student_lookup:${ip}`, 30, 60 * 1000);
      if (!limit.allowed) {
        return NextResponse.json(
          {
            error: `Bạn đang tra cứu quá nhanh. Vui lòng thử lại sau ${limit.retryAfterSec} giây.`,
          },
          { status: 429 }
        );
      }
    }

    const { code } = await context.params;
    const rawCode = normalizeStudentCode(decodeURIComponent(code || ""));
    if (!rawCode) {
      return NextResponse.json(
        { error: "Mã QR không hợp lệ." },
        { status: 400 }
      );
    }

    const [db, lichHocConfig] = await Promise.all([
      getDatabase(),
      readAttendanceSchedule(),
    ]);
    const student = db.students.find(
      (s) => s.maThe.trim().toUpperCase() === rawCode.toUpperCase()
    );

    if (!student) {
      return NextResponse.json(
        { error: `Không tìm thấy thiếu nhi có mã "${rawCode}".` },
        { status: 404 }
      );
    }

    const diemBaiHoc = db.lessonScores
      .filter(
        (s) => s.maThe.trim().toUpperCase() === student.maThe.trim().toUpperCase()
      )
      .sort((a, b) => b.ngay.localeCompare(a.ngay));

    const diemTrungBinh =
      diemBaiHoc.length > 0
        ? Number(
            (
              diemBaiHoc.reduce((sum, item) => sum + Number(item.diem || 0), 0) /
              diemBaiHoc.length
            ).toFixed(2)
          )
        : null;

    const lichSuDiemDanhGiaoLy = db.catechismAttendance
      .filter(
        (a) => a.maThe.trim().toUpperCase() === student.maThe.trim().toUpperCase()
      )
      .sort((a, b) => `${b.ngay} ${b.gio}`.localeCompare(`${a.ngay} ${a.gio}`));

    // BUG-12: Ẩn SĐT phụ huynh khỏi API công khai (chỉ trả về khi Admin/GLV đã đăng nhập)
    const safeStudent = session
      ? student
      : {
          ...student,
          sdtPhuHuynh: "",
        };

    const payload: StudentProfileResponse = {
      student: safeStudent,
      diemBaiHoc,
      diemTrungBinh,
      lichSuDiemDanhGiaoLy,
      lichHocConfig,
      nguonDuLieu: getStorageMode(),
    };

    return NextResponse.json(payload);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tra cứu dữ liệu" },
      { status: 500 }
    );
  }
}
