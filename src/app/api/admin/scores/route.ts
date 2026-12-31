import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  addLessonScore,
  addLessonScoreBatch,
  deleteLessonScore,
  getDatabase,
  getVietnamDateString,
  updateLessonScore,
} from "@/lib/db";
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
    // Sắp xếp mới nhất lên đầu (trả tối đa 500 bản ghi để lọc & sắp xếp đầy đủ trên giao diện)
    const sorted = [...db.lessonScores].sort((a, b) =>
      `${b.ngay} ${b.id}`.localeCompare(`${a.ngay} ${a.id}`)
    );
    return NextResponse.json({
      records: sorted.slice(0, 500),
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
      records?: Array<{
        maThe: string;
        tenBaiHoc: string;
        hocKy?: Semester;
        diem: number | string;
        ghiChu?: string;
        ngay?: string;
      }>;
    }>(request);

    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    // Hỗ trợ đồng bộ hàng loạt điểm bài học từ hàng đợi lưu tạm trên máy
    if (Array.isArray(body.records)) {
      if (body.records.length === 0) {
        return NextResponse.json(
          { error: "Danh sách điểm chờ đồng bộ trống." },
          { status: 400 }
        );
      }

      const [db, configuredLessons] = await Promise.all([
        getDatabase(true),
        readLessons(),
      ]);
      const today = getVietnamDateString();
      const existingKeySet = new Set(
        db.lessonScores.map(
          (s) =>
            `${s.maThe.trim().toUpperCase()}|${s.hocKy || "HK1"}|${s.tenBaiHoc
              .trim()
              .toLowerCase()}`
        )
      );

      let duplicateCount = 0;
      const skippedCodes: string[] = [];
      const newRecords: LessonScore[] = [];

      for (const item of body.records) {
        const maThe = normalizeStudentCode(item.maThe || "");
        const tenBaiHoc = String(item.tenBaiHoc || "").trim();
        const hocKy: Semester = item.hocKy === "HK2" ? "HK2" : "HK1";
        const ghiChu = String(item.ghiChu || "").trim().slice(0, 200);
        const rawDiem = Number(item.diem);
        if (
          !maThe ||
          !tenBaiHoc ||
          !Number.isFinite(rawDiem) ||
          rawDiem < 0 ||
          rawDiem > 10
        ) {
          skippedCodes.push(maThe || "?");
          continue;
        }
        const diem = Math.round(rawDiem * 100) / 100;

        const lessonsInSem = configuredLessons.filter((l) => l.hocKy === hocKy);
        if (
          lessonsInSem.length > 0 &&
          !lessonsInSem.some(
            (l) => l.tenBaiHoc.trim().toLowerCase() === tenBaiHoc.toLowerCase()
          )
        ) {
          skippedCodes.push(`${maThe}(${tenBaiHoc})`);
          continue;
        }

        const student = db.students.find(
          (s) => s.maThe.trim().toUpperCase() === maThe.toUpperCase()
        );
        if (!student) {
          skippedCodes.push(maThe);
          continue;
        }

        const dedupKey = `${student.maThe.trim().toUpperCase()}|${hocKy}|${tenBaiHoc.toLowerCase()}`;
        if (existingKeySet.has(dedupKey)) {
          duplicateCount += 1;
          continue;
        }

        const record: LessonScore = {
          id: `SC-${Date.now() + newRecords.length}`,
          ngay:
            item.ngay && /^\d{4}-\d{2}-\d{2}$/.test(item.ngay.trim())
              ? item.ngay.trim()
              : today,
          maThe: student.maThe,
          hoTen: `${student.tenThanh ? `${student.tenThanh} ` : ""}${student.hoTen}`,
          tenBaiHoc,
          hocKy,
          diem,
          ghiChu,
          nguoiNhap: session.fullName,
        };
        newRecords.push(record);
        existingKeySet.add(dedupKey);
      }

      const syncedCount = await addLessonScoreBatch(newRecords);
      return NextResponse.json({
        ok: true,
        syncedCount,
        duplicateCount,
        skippedCodes,
        message: `Đã đồng bộ ${syncedCount} điểm bài học lên hệ thống${
          duplicateCount > 0 ? ` (${duplicateCount} điểm đã có từ trước)` : ""
        }${
          skippedCodes.length > 0
            ? ` • Bỏ qua: ${skippedCodes.slice(0, 3).join(", ")}`
            : ""
        }.`,
      });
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

    const rawDiem = Number(body.diem);
    if (!Number.isFinite(rawDiem) || rawDiem < 0 || rawDiem > 10) {
      return NextResponse.json(
        { error: "Điểm phải nằm trong khoảng từ 0 đến 10." },
        { status: 400 }
      );
    }
    const diem = Math.round(rawDiem * 100) / 100;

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

    const duplicate = db.lessonScores.find(
      (s) =>
        s.maThe.trim().toUpperCase() === student.maThe.trim().toUpperCase() &&
        (s.hocKy || "HK1") === hocKy &&
        s.tenBaiHoc.trim().toLowerCase() === tenBaiHoc.toLowerCase()
    );
    if (duplicate) {
      const displayName = `${student.tenThanh ? `${student.tenThanh} ` : ""}${student.hoTen}`;
      return NextResponse.json(
        {
          error: `${displayName} đã có điểm (${duplicate.diem}) cho "${tenBaiHoc}" (${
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

export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }

  try {
    const body = await safeParseJson<{
      id?: string;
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

    const id = String(body.id || "").trim();
    const tenBaiHoc = String(body.tenBaiHoc || "").trim();
    const hocKy: Semester = body.hocKy === "HK2" ? "HK2" : "HK1";
    const ghiChu = String(body.ghiChu || "").trim().slice(0, 200);

    if (!id || !tenBaiHoc) {
      return NextResponse.json(
        { error: "Thiếu mã bản ghi điểm hoặc tên bài học." },
        { status: 400 }
      );
    }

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

    const rawDiem = Number(body.diem);
    if (!Number.isFinite(rawDiem) || rawDiem < 0 || rawDiem > 10) {
      return NextResponse.json(
        { error: "Điểm phải nằm trong khoảng từ 0 đến 10." },
        { status: 400 }
      );
    }
    const diem = Math.round(rawDiem * 100) / 100;

    const db = await getDatabase(true);
    const existing = db.lessonScores.find((s) => s.id.trim() === id);
    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy bản ghi điểm cần sửa." },
        { status: 404 }
      );
    }

    const duplicate = db.lessonScores.find(
      (s) =>
        s.id.trim() !== id &&
        s.maThe.trim().toUpperCase() === existing.maThe.trim().toUpperCase() &&
        (s.hocKy || "HK1") === hocKy &&
        s.tenBaiHoc.trim().toLowerCase() === tenBaiHoc.toLowerCase()
    );
    if (duplicate) {
      return NextResponse.json(
        {
          error: `${existing.hoTen} đã có điểm (${duplicate.diem}) cho "${tenBaiHoc}" (${
            hocKy === "HK1" ? "Học kì 1" : "Học kì 2"
          }).`,
        },
        { status: 409 }
      );
    }

    const updated = await updateLessonScore(id, {
      tenBaiHoc,
      hocKy,
      diem,
      ghiChu,
    });
    if (!updated) {
      return NextResponse.json(
        { error: "Không thể cập nhật điểm bài học." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      record: updated,
      message: `Đã cập nhật điểm ${diem} cho ${updated.hoTen} — ${updated.tenBaiHoc}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật điểm bài học" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json(
        { error: "Thiếu mã bản ghi điểm cần xóa." },
        { status: 400 }
      );
    }

    const deleted = await deleteLessonScore(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Không tìm thấy bản ghi điểm để xóa." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Đã xóa bản ghi điểm bài học.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa điểm bài học" },
      { status: 500 }
    );
  }
}
