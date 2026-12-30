import { NextResponse } from "next/server";
import { getDatabase, getStorageMode } from "@/lib/db";
import { readAttendanceSchedule } from "@/lib/attendance-schedule";
import { normalizeStudentCode } from "@/lib/student-code";
import type { StudentProfileResponse } from "@/types";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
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

    const payload: StudentProfileResponse = {
      student,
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
