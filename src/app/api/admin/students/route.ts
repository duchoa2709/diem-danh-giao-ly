import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  deleteStudentRecord,
  getDatabase,
  updateStudentRecord,
  upsertStudents,
} from "@/lib/db";
import { safeParseJson } from "@/lib/security";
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

  try {
    const body = await safeParseJson<{
      student?: Student;
      students?: Student[];
      skipDuplicates?: boolean;
    }>(request);
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    // Thêm 1 thiếu nhi mới (kiểm tra trùng mã)
    if (body.student) {
      const s = body.student;
      const maThe = String(s.maThe || "").trim();
      const hoTen = String(s.hoTen || "").trim();
      if (!maThe || !hoTen) {
        return NextResponse.json(
          { error: "Vui lòng nhập đầy đủ Mã học viên và Họ tên." },
          { status: 400 }
        );
      }

      const db = await getDatabase(true);
      const exists = db.students.some(
        (st) => st.maThe.trim().toUpperCase() === maThe.toUpperCase()
      );
      if (exists) {
        return NextResponse.json(
          { error: `Mã học viên "${maThe}" đã tồn tại trong danh sách.` },
          { status: 409 }
        );
      }

      await upsertStudents([s]);
      return NextResponse.json({
        ok: true,
        message: `Đã thêm thiếu nhi ${s.tenThanh ? `${s.tenThanh} ` : ""}${hoTen} (${maThe}).`,
      });
    }

    // Thêm / cập nhật hàng loạt (từ AI đọc ảnh — chỉ Admin)
    if (session.role !== "admin") {
      return NextResponse.json(
        { error: "Chỉ Quản trị viên mới có quyền nhập hàng loạt học viên." },
        { status: 403 }
      );
    }

    const list = Array.isArray(body.students) ? body.students : [];
    if (list.length === 0) {
      return NextResponse.json(
        { error: "Danh sách học viên trống." },
        { status: 400 }
      );
    }

    const db = await getDatabase(true);
    const existingCodes = new Set(
      db.students.map((st) => st.maThe.trim().toUpperCase())
    );

    // Kiểm tra trùng trong danh sách gửi lên và trùng với hệ thống
    const seenInBatch = new Set<string>();
    const dedupedList: Student[] = [];
    const batchDuplicateCodes: string[] = [];
    const dbDuplicateCodes: string[] = [];

    for (const st of list) {
      const code = String(st.maThe || "").trim().toUpperCase();
      if (!code || !String(st.hoTen || "").trim()) continue;
      if (seenInBatch.has(code)) {
        if (!batchDuplicateCodes.includes(st.maThe.trim())) {
          batchDuplicateCodes.push(st.maThe.trim());
        }
        continue;
      }
      seenInBatch.add(code);

      if (existingCodes.has(code)) {
        if (!dbDuplicateCodes.includes(st.maThe.trim())) {
          dbDuplicateCodes.push(st.maThe.trim());
        }
        if (body.skipDuplicates) {
          continue;
        }
      }
      dedupedList.push(st);
    }

    if (dedupedList.length === 0) {
      return NextResponse.json({
        ok: true,
        count: 0,
        addedCount: 0,
        updatedCount: 0,
        skippedCount: dbDuplicateCodes.length,
        duplicateCodes: dbDuplicateCodes,
        message:
          dbDuplicateCodes.length > 0
            ? `Tất cả ${dbDuplicateCodes.length} học viên đều đã có trong hệ thống nên đã được bỏ qua.`
            : "Không có học viên hợp lệ để lưu.",
      });
    }

    const count = await upsertStudents(dedupedList);
    const updatedCount = body.skipDuplicates ? 0 : dbDuplicateCodes.length;
    const addedCount = Math.max(0, dedupedList.length - updatedCount);
    const skippedCount = body.skipDuplicates ? dbDuplicateCodes.length : 0;

    const parts: string[] = [];
    if (addedCount > 0) parts.push(`thêm mới ${addedCount} em`);
    if (updatedCount > 0) parts.push(`cập nhật ${updatedCount} em trùng mã`);
    if (skippedCount > 0) parts.push(`bỏ qua ${skippedCount} em đã có`);
    if (batchDuplicateCodes.length > 0) {
      parts.push(`gộp ${batchDuplicateCodes.length} mã lặp trong ảnh`);
    }

    return NextResponse.json({
      ok: true,
      count,
      addedCount,
      updatedCount,
      skippedCount,
      duplicateCodes: dbDuplicateCodes,
      message: `Đã xử lý thành công: ${parts.join(", ")}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu danh sách học viên" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  try {
    const body = await safeParseJson<{
      originalMaThe?: string;
      student?: Student;
    }>(request);
    if (!body || !body.student) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    const originalMaThe = String(
      body.originalMaThe || body.student.maThe || ""
    ).trim();
    const newMaThe = String(body.student.maThe || "").trim();
    const hoTen = String(body.student.hoTen || "").trim();

    if (!originalMaThe || !newMaThe || !hoTen) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Mã học viên và Họ tên." },
        { status: 400 }
      );
    }

    if (originalMaThe.toUpperCase() !== newMaThe.toUpperCase()) {
      const db = await getDatabase(true);
      const conflict = db.students.some(
        (s) => s.maThe.trim().toUpperCase() === newMaThe.toUpperCase()
      );
      if (conflict) {
        return NextResponse.json(
          { error: `Mã học viên "${newMaThe}" đã được dùng cho em khác.` },
          { status: 409 }
        );
      }
    }

    const updated = await updateStudentRecord(originalMaThe, body.student);
    if (!updated) {
      return NextResponse.json(
        { error: "Không tìm thấy thiếu nhi cần sửa." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      student: updated,
      message: `Đã cập nhật thông tin em ${updated.tenThanh ? `${updated.tenThanh} ` : ""}${updated.hoTen}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật thiếu nhi" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const maThe = (searchParams.get("maThe") || "").trim();
    if (!maThe) {
      return NextResponse.json(
        { error: "Thiếu mã học viên cần xóa." },
        { status: 400 }
      );
    }

    const deleted = await deleteStudentRecord(maThe);
    if (!deleted) {
      return NextResponse.json(
        { error: `Không tìm thấy thiếu nhi có mã "${maThe}".` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: `Đã xóa thiếu nhi mã "${maThe}" khỏi danh sách.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa thiếu nhi" },
      { status: 500 }
    );
  }
}
