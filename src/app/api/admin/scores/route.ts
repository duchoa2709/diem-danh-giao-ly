import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { addLessonScore, getDatabase, getVietnamDateString } from "@/lib/db";
import { readLessons } from "@/lib/lessons-config";
import { normalizeStudentCode } from "@/lib/student-code";
import { safeParseJson } from "@/lib/security";
import type { LessonScore, Semester } from "@/types";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }
  try {
    const db = await getDatabase();
    // BUG-05: Sắp xếp mới nhất lên đầu trước khi cắt 50 bản ghi
    const sorted = [...db.lessonScores].sort((a, b) =>
      `${b.ngay} ${b.id}`.localeCompare(`${a.ngay} ${a.id}`)
    );
    return NextResponse.json({
      records: sorted.slice(0, 50),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải danh sách điểm" },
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
    const body = await safeParseJson<{
      maThe?: string;
      tenBaiHoc?: string;
      hocKy?: Semester;
      diem?: number | string | null;
      ghiChu?: string;
    }>(request);

    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    const maThe = normalizeStudentCode(body.maThe || "");
    const tenBaiHoc = String(body.tenBaiHoc || "").trim();
    const hocKy: Semester = body.hocKy === "HK2" ? "HK2" : "HK1";
    const ghiChu = String(body.ghiChu || "").trim().slice(0, 200);

    if (!maThe || !tenBaiHoc) {
      return NextResponse.json(
        { error: "Vui lòng quét mã thẻ và chọn tên bài học." },
        { status: 400 }
      );
    }

    // BUG-07: Từ chối điểm rỗng, null, undefined thay vì tự ép thành 0
    if (
      body.diem === undefined ||
      body.diem === null ||
      (typeof body.diem === "string" && body.diem.trim() === "")
    ) {
      return NextResponse.json(
        { error: "Vui lòng nhập điểm số (từ 0 đến 10)." },
        { status: 400 }
      );
    }

    const diem = Number(body.diem);
    if (!Number.isFinite(diem) || diem < 0 || diem > 10) {
      return NextResponse.json(
        { error: "Điểm phải nằm trong khoảng từ 0 đến 10." },
        { status: 400 }
      );
    }

    // BUG-13: Kiểm tra bài học có nằm trong danh sách bài học đã cấu hình cho học kì đó không
    const configuredLessons = await readLessons();
    const lessonsInSem = configuredLessons.filter((l) => l.hocKy === hocKy);
    if (lessonsInSem.length > 0) {
      const validLesson = lessonsInSem.some(
        (l) => l.tenBaiHoc.trim().toLowerCase() === tenBaiHoc.toLowerCase()
      );
      if (!validLesson) {
        return NextResponse.json(
          {
            error: `Bài học "${tenBaiHoc}" không có trong danh sách ${
              hocKy === "HK1" ? "Học kì 1" : "Học kì 2"
            }. Vui lòng chọn đúng bài học trong danh sách.`,
          },
          { status: 400 }
        );
      }
    }

    const db = await getDatabase(true);
    const student = db.students.find(
      (s) => s.maThe.trim().toUpperCase() === maThe.toUpperCase()
    );

    if (!student) {
      return NextResponse.json(
        { error: `Không tìm thấy thiếu nhi có mã "${maThe}".` },
        { status: 404 }
      );
    }

    // BUG-08: Chặn nhập trùng điểm cùng bài học, cùng học kì
    const duplicate = db.lessonScores.find(
      (s) =>
        s.maThe.trim().toUpperCase() === student.maThe.trim().toUpperCase() &&
        (s.hocKy || "HK1") === hocKy &&
        s.tenBaiHoc.trim().toLowerCase() === tenBaiHoc.toLowerCase()
    );
    if (duplicate) {
      return NextResponse.json(
        {
          error: `${student.tenThanh} ${student.hoTen} đã có điểm (${duplicate.diem}) cho "${tenBaiHoc}" (${
            hocKy === "HK1" ? "Học kì 1" : "Học kì 2"
          }).`,
        },
        { status: 409 }
      );
    }

    const record: LessonScore = {
      id: `SC-${Date.now()}`,
      ngay: getVietnamDateString(),
      maThe: student.maThe,
      hoTen: `${student.tenThanh ? `${student.tenThanh} ` : ""}${student.hoTen}`,
      tenBaiHoc,
      hocKy,
      diem,
      ghiChu,
      nguoiNhap: session.fullName,
    };

    await addLessonScore(record);

    return NextResponse.json({
      ok: true,
      message: `Đã lưu điểm ${diem} (${
        hocKy === "HK1" ? "Học kì 1" : "Học kì 2"
      }) cho ${record.hoTen} — ${tenBaiHoc}`,
      record,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu điểm bài học" },
      { status: 500 }
    );
  }
}
