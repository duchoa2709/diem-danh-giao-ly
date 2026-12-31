import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { readLessons, writeLessons } from "@/lib/lessons-config";
import { safeParseJson } from "@/lib/security";
import type { LessonItem, Semester } from "@/types";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  const lessons = await readLessons();
  return NextResponse.json({ lessons });
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền thêm bài học." },
      { status: 403 }
    );
  }

  try {
    const body = await safeParseJson<{
      tenBaiHoc?: string;
      hocKy?: Semester;
      lessons?: Array<{ tenBaiHoc: string; hocKy?: Semester }>;
    }>(request);
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    // Hỗ trợ đồng bộ hàng loạt bài học mới từ hàng đợi lưu tạm
    if (Array.isArray(body.lessons)) {
      if (body.lessons.length === 0) {
        return NextResponse.json(
          { error: "Danh sách bài học chờ đồng bộ trống." },
          { status: 400 }
        );
      }
      const lessons = await readLessons();
      let addedCount = 0;
      let duplicateCount = 0;
      const baseTs = Date.now();

      for (const item of body.lessons) {
        const name = String(item.tenBaiHoc || "").trim();
        const sem: Semester = item.hocKy === "HK2" ? "HK2" : "HK1";
        if (!name) continue;
        const dup = lessons.some(
          (l) =>
            l.hocKy === sem &&
            l.tenBaiHoc.trim().toLowerCase() === name.toLowerCase()
        );
        if (dup) {
          duplicateCount += 1;
          continue;
        }
        lessons.push({
          id: `LS-${baseTs + addedCount}`,
          tenBaiHoc: name,
          hocKy: sem,
        });
        addedCount += 1;
      }

      if (addedCount > 0) {
        await writeLessons(lessons);
      }
      return NextResponse.json({
        ok: true,
        addedCount,
        duplicateCount,
        lessons,
        message: `Đã đồng bộ ${addedCount} bài học mới${
          duplicateCount > 0 ? ` (${duplicateCount} bài đã tồn tại)` : ""
        }.`,
      });
    }
    const tenBaiHoc = String(body.tenBaiHoc || "").trim();
    const hocKy: Semester = body.hocKy === "HK2" ? "HK2" : "HK1";

    if (!tenBaiHoc) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên bài học / cột điểm." },
        { status: 400 }
      );
    }

    const lessons = await readLessons();
    const duplicate = lessons.some(
      (l) =>
        l.hocKy === hocKy &&
        l.tenBaiHoc.toLowerCase() === tenBaiHoc.toLowerCase()
    );
    if (duplicate) {
      return NextResponse.json(
        { error: `Bài học "${tenBaiHoc}" đã có trong ${hocKy === "HK1" ? "Học kì 1" : "Học kì 2"}.` },
        { status: 409 }
      );
    }

    const newItem: LessonItem = {
      id: `LS-${Date.now()}`,
      tenBaiHoc,
      hocKy,
    };
    lessons.push(newItem);
    await writeLessons(lessons);

    return NextResponse.json({ ok: true, lesson: newItem, lessons });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi thêm bài học" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền sửa bài học." },
      { status: 403 }
    );
  }

  try {
    const body = await safeParseJson<{
      id?: string;
      tenBaiHoc?: string;
      hocKy?: Semester;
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

    if (!id || !tenBaiHoc) {
      return NextResponse.json(
        { error: "Thiếu thông tin bài học cần sửa." },
        { status: 400 }
      );
    }

    const lessons = await readLessons();
    const idx = lessons.findIndex((l) => l.id === id);
    if (idx === -1) {
      return NextResponse.json(
        { error: "Không tìm thấy bài học cần sửa." },
        { status: 404 }
      );
    }

    const duplicate = lessons.some(
      (l, lIdx) =>
        lIdx !== idx &&
        l.hocKy === hocKy &&
        l.tenBaiHoc.trim().toLowerCase() === tenBaiHoc.toLowerCase()
    );
    if (duplicate) {
      return NextResponse.json(
        {
          error: `Bài học "${tenBaiHoc}" đã có trong ${
            hocKy === "HK1" ? "Học kì 1" : "Học kì 2"
          }.`,
        },
        { status: 409 }
      );
    }

    lessons[idx] = { id, tenBaiHoc, hocKy };
    await writeLessons(lessons);
    return NextResponse.json({ ok: true, lessons });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi sửa bài học" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền xóa bài học." },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json(
        { error: "Thiếu ID bài học cần xóa." },
        { status: 400 }
      );
    }

    const lessons = await readLessons();
    const filtered = lessons.filter((l) => l.id !== id);
    if (filtered.length === lessons.length) {
      return NextResponse.json(
        { error: "Không tìm thấy bài học cần xóa." },
        { status: 404 }
      );
    }

    await writeLessons(filtered);
    return NextResponse.json({ ok: true, lessons: filtered });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa bài học" },
      { status: 500 }
    );
  }
}
