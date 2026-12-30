import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { getDatabase, upsertStudents } from "@/lib/db";
import type { Student } from "@/types";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  try {
    const db = await getDatabase();
    return NextResponse.json({ students: db.students });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải danh sách học viên" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền thêm/cập nhật danh sách học viên." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as { students?: Student[] };
    const list = Array.isArray(body.students) ? body.students : [];
    if (list.length === 0) {
      return NextResponse.json(
        { error: "Danh sách học viên trống." },
        { status: 400 }
      );
    }

    const count = await upsertStudents(list);
    return NextResponse.json({
      ok: true,
      count,
      message: `Đã lưu ${count} học viên vào hệ thống / Google Trang tính.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu danh sách học viên" },
      { status: 500 }
    );
  }
}
