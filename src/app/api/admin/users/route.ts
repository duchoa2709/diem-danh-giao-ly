import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  addAdminUser,
  deleteAdminUser,
  getDatabase,
  updateAdminUser,
} from "@/lib/db";
import type { AdminUser } from "@/types";

async function requireSuperAdmin() {
  const session = await getAdminSession();
  if (!session) {
    return {
      error: NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 }),
      session: null,
    };
  }
  if (session.role !== "admin") {
    return {
      error: NextResponse.json(
        { error: "Chỉ Quản trị viên (Admin) mới có quyền quản lý tài khoản." },
        { status: 403 }
      ),
      session: null,
    };
  }
  return { error: null, session };
}

export async function GET() {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  try {
    const db = await getDatabase();
    const users = db.admins.map((a) => ({
      username: a.username,
      fullName: a.fullName,
      role: a.role,
    }));
    return NextResponse.json({ users });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải danh sách tài khoản" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const { error } = await requireSuperAdmin();
  if (error) return error;

  try {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
      fullName?: string;
      role?: AdminUser["role"];
    };

    const username = (body.username || "").trim();
    const password = (body.password || "").trim();
    const fullName = (body.fullName || "").trim();
    const role: AdminUser["role"] = body.role === "admin" ? "admin" : "glv";

    if (!username || !password || !fullName) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Tên đăng nhập, Mật khẩu và Họ tên." },
        { status: 400 }
      );
    }

    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
      return NextResponse.json(
        {
          error:
            "Tên đăng nhập từ 3–32 ký tự, chỉ gồm chữ cái, số, dấu chấm, gạch dưới hoặc gạch ngang.",
        },
        { status: 400 }
      );
    }

    if (password.length < 4) {
      return NextResponse.json(
        { error: "Mật khẩu phải có ít nhất 4 ký tự." },
        { status: 400 }
      );
    }

    const db = await getDatabase();
    const exists = db.admins.some(
      (a) => a.username.toLowerCase() === username.toLowerCase()
    );
    if (exists) {
      return NextResponse.json(
        { error: `Tài khoản "${username}" đã tồn tại.` },
        { status: 409 }
      );
    }

    const newUser: AdminUser = { username, password, fullName, role };
    await addAdminUser(newUser);

    return NextResponse.json({
      ok: true,
      user: { username, fullName, role },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi thêm tài khoản" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const { error, session } = await requireSuperAdmin();
  if (error || !session) return error!;

  try {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
      fullName?: string;
      role?: AdminUser["role"];
    };
    const username = (body.username || "").trim();
    if (!username) {
      return NextResponse.json(
        { error: "Thiếu tên đăng nhập cần cập nhật." },
        { status: 400 }
      );
    }

    if (
      username.toLowerCase() === session.username.toLowerCase() &&
      body.role &&
      body.role !== "admin"
    ) {
      return NextResponse.json(
        { error: "Không thể tự hạ quyền tài khoản đang đăng nhập." },
        { status: 400 }
      );
    }

    const updated = await updateAdminUser(username, {
      fullName: body.fullName,
      password: body.password,
      role: body.role === "admin" ? "admin" : body.role === "glv" ? "glv" : undefined,
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Không tìm thấy tài khoản cần sửa." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      user: {
        username: updated.username,
        fullName: updated.fullName,
        role: updated.role,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật tài khoản" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const { error, session } = await requireSuperAdmin();
  if (error || !session) return error!;

  try {
    const { searchParams } = new URL(request.url);
    const username = (searchParams.get("username") || "").trim();
    if (!username) {
      return NextResponse.json(
        { error: "Thiếu tên đăng nhập cần xóa." },
        { status: 400 }
      );
    }

    if (username.toLowerCase() === session.username.toLowerCase()) {
      return NextResponse.json(
        { error: "Không thể xóa tài khoản đang đăng nhập." },
        { status: 400 }
      );
    }

    const deleted = await deleteAdminUser(username);
    if (!deleted) {
      return NextResponse.json(
        { error: "Không tìm thấy tài khoản để xóa." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa tài khoản" },
      { status: 500 }
    );
  }
}
