import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { addLessonScore, getDatabase, getVietnamDateString } from "@/lib/db";
import { normalizeStudentCode } from "@/lib/student-code";
import type { LessonScore, Semester } from "@/types";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }
  try {
    const db = await getDatabase();
    return NextResponse.json({
      records: db.lessonScores.slice(0, 50),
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
    const body = (await request.json()) as {
      maThe?: string;
      tenBaiHoc?: string;
      hocKy?: Semester;
      diem?: number | string;
      ghiChu?: string;
    };

    const maThe = normalizeStudentCode(body.maThe || "");
    const tenBaiHoc = (body.tenBaiHoc || "").trim();
    const hocKy: Semester = body.hocKy === "HK2" ? "HK2" : "HK1";
    const diem = Number(body.diem);
    const ghiChu = (body.ghiChu || "").trim();

    if (!maThe || !tenBaiHoc) {
      return NextResponse.json(
        { error: "Vui lòng quét mã thẻ và nhập tên bài học." },
        { status: 400 }
      );
    }

    if (Number.isNaN(diem) || diem < 0 || diem > 10) {
      return NextResponse.json(
        { error: "Điểm phải nằm trong khoảng từ 0 đến 10." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const student = db.students.find(
      (s) => s.maThe.trim().toUpperCase() === maThe.toUpperCase()
    );

    if (!student) {
      return NextResponse.json(
        { error: `Không tìm thấy thiếu nhi có mã "${maThe}".` },
        { status: 404 }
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
      message: `Đã lưu điểm ${diem} (${hocKy === "HK1" ? "Học kì 1" : "Học kì 2"}) cho ${record.hoTen} — ${tenBaiHoc}`,
      record,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu điểm bài học" },
      { status: 500 }
    );
  }
}
