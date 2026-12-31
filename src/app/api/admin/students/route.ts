import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  deleteStudentRecord,
  getDatabase,
  updateStudentRecord,
  upsertStudents,
} from "@/lib/db";
import { safeParseJson } from "@/lib/security";
import { normalizeStudentCode } from "@/lib/student-code";
import type { Student } from "@/types";

const STUDENT_CODE_REGEX = /^[a-zA-Z0-9._-]{2,32}$/;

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
      const maThe = normalizeStudentCode(String(s.maThe || ""));
      const hoTen = String(s.hoTen || "").trim();
      if (!maThe || !hoTen) {
        return NextResponse.json(
          { error: "Vui lòng nhập đầy đủ Mã học viên và Họ tên." },
          { status: 400 }
        );
      }
      if (!STUDENT_CODE_REGEX.test(maThe)) {
        return NextResponse.json(
          {
            error:
              "Mã học viên từ 2–32 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.",
          },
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

      await upsertStudents([{ ...s, maThe }]);
      return NextResponse.json({
        ok: true,
        message: `Đã thêm thiếu nhi ${s.tenThanh ? `${s.tenThanh.trim()} ` : ""}${hoTen} (${maThe}).`,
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

    const seenInBatch = new Set<string>();
    const dedupedList: Student[] = [];
    const batchDuplicateCodes: string[] = [];
    const dbDuplicateCodes: string[] = [];
    const invalidCodes: string[] = [];

    for (const st of list) {
      const cleanMaThe = normalizeStudentCode(String(st.maThe || ""));
      const hoTen = String(st.hoTen || "").trim();
      if (!cleanMaThe || !hoTen) continue;
      if (!STUDENT_CODE_REGEX.test(cleanMaThe)) {
        invalidCodes.push(cleanMaThe);
        continue;
      }
      const codeUpper = cleanMaThe.toUpperCase();
      if (seenInBatch.has(codeUpper)) {
        if (!batchDuplicateCodes.includes(cleanMaThe)) {
          batchDuplicateCodes.push(cleanMaThe);
        }
        continue;
      }
      seenInBatch.add(codeUpper);

      if (existingCodes.has(codeUpper)) {
        if (!dbDuplicateCodes.includes(cleanMaThe)) {
          dbDuplicateCodes.push(cleanMaThe);
        }
        if (body.skipDuplicates) {
          continue;
        }
      }
      dedupedList.push({ ...st, maThe: cleanMaThe, hoTen });
    }

    if (dedupedList.length === 0 && invalidCodes.length > 0) {
      return NextResponse.json(
        {
          error: `Mã học viên không hợp lệ (${invalidCodes.slice(0, 3).join(", ")}). Chỉ dùng chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới (2–32 ký tự).`,
        },
        { status: 400 }
      );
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
    if (invalidCodes.length > 0) {
      parts.push(`bỏ ${invalidCodes.length} mã sai định dạng`);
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

    const originalMaThe = normalizeStudentCode(
      String(body.originalMaThe || body.student.maThe || "")
    );
    const newMaThe = normalizeStudentCode(String(body.student.maThe || ""));
    const hoTen = String(body.student.hoTen || "").trim();

    if (!originalMaThe || !newMaThe || !hoTen) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Mã học viên và Họ tên." },
        { status: 400 }
      );
    }

    if (!STUDENT_CODE_REGEX.test(newMaThe)) {
      return NextResponse.json(
        {
          error:
            "Mã học viên từ 2–32 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.",
        },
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

    const updated = await updateStudentRecord(originalMaThe, {
      ...body.student,
      maThe: newMaThe,
    });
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
    const maThe = normalizeStudentCode(searchParams.get("maThe") || "");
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
