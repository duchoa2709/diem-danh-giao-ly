import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { readLessons, writeLessons } from "@/lib/lessons-config";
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
    const body = (await request.json()) as {
      tenBaiHoc?: string;
      hocKy?: Semester;
    };
    const tenBaiHoc = (body.tenBaiHoc || "").trim();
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
    const body = (await request.json()) as {
      id?: string;
      tenBaiHoc?: string;
      hocKy?: Semester;
    };
    const id = (body.id || "").trim();
    const tenBaiHoc = (body.tenBaiHoc || "").trim();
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
