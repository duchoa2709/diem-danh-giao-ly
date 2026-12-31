import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  addCatechismAttendance,
  addCatechismAttendanceBatch,
  deleteCatechismAttendance,
  getDatabase,
  getVietnamDateString,
  getVietnamTimeString,
  upsertCatechismAttendance,
} from "@/lib/db";
import {
  getAttendanceGateForDate,
  getTodayAttendanceGate,
} from "@/lib/attendance-schedule";
import { normalizeStudentCode } from "@/lib/student-code";
import { safeParseJson } from "@/lib/security";
import type { AttendanceStatus, CatechismAttendance } from "@/types";

const ALLOWED_STATUSES: AttendanceStatus[] = [
  "Có mặt",
  "Có phép",
  "Không phép",
];

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }
  try {
    const [db, gate] = await Promise.all([
      getDatabase(),
      getTodayAttendanceGate(),
    ]);
    const today = getVietnamDateString();
    const todayList = db.catechismAttendance.filter((a) => a.ngay === today);

    // BUG-05: Sắp xếp mới nhất lên đầu trước khi slice (tránh lấy 50 dòng cũ nhất trên Google Sheets)
    const sorted = [...db.catechismAttendance].sort((a, b) =>
      `${b.ngay} ${b.gio} ${b.id}`.localeCompare(`${a.ngay} ${a.gio} ${a.id}`)
    );

    return NextResponse.json({
      today,
      gate,
      records: sorted.slice(0, 50),
      todayCodes: todayList.map((a) => a.maThe.trim().toUpperCase()),
      todayCount: todayList.length,
      totalStudents: db.students.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi tải điểm danh" },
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
      trangThai?: AttendanceStatus;
      records?: Array<{
        maThe: string;
        trangThai: AttendanceStatus;
        ngay?: string;
        gio?: string;
      }>;
    }>(request);

    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    const db = await getDatabase(true);
    const today = getVietnamDateString();

    // Hỗ trợ đồng bộ hàng loạt từ hàng đợi tạm trên trình duyệt (BUG-06 + BUG-14)
    if (Array.isArray(body.records)) {
      if (body.records.length === 0) {
        return NextResponse.json(
          { error: "Danh sách chờ đồng bộ trống." },
          { status: 400 }
        );
      }

      // Kiểm tra định dạng giờ/ngày trước khi ghi (BUG-14)
      for (const item of body.records) {
        if (item.gio !== undefined && item.gio !== "" && !TIME_REGEX.test(String(item.gio).trim())) {
          return NextResponse.json(
            { error: "Định dạng giờ không hợp lệ (yêu cầu HH:mm hoặc HH:mm:ss)." },
            { status: 400 }
          );
        }
        if (item.ngay !== undefined && item.ngay !== "" && !DATE_REGEX.test(String(item.ngay).trim())) {
          return NextResponse.json(
            { error: "Định dạng ngày không hợp lệ (yêu cầu YYYY-MM-DD)." },
            { status: 400 }
          );
        }
      }

      // Kiểm tra lịch học cho từng ngày quét (BUG-06: quét Chúa Nhật đồng bộ Thứ Hai vẫn hợp lệ!)
      const distinctDates = Array.from(
        new Set(body.records.map((r) => (r.ngay?.trim() || today)))
      );
      for (const d of distinctDates) {
        const gateForDate = await getAttendanceGateForDate(d);
        if (!gateForDate.allowed) {
          return NextResponse.json(
            {
              error:
                gateForDate.reason ||
                `Ngày ${d} không thuộc lịch điểm danh giáo lý.`,
              gate: gateForDate,
            },
            { status: 403 }
          );
        }
      }

      const existingKeySet = new Set(
        db.catechismAttendance.map(
          (a) => `${a.ngay}|${a.maThe.trim().toUpperCase()}`
        )
      );

      let duplicateCount = 0;
      const notFoundCodes: string[] = [];
      const newRecords: CatechismAttendance[] = [];

      for (const item of body.records) {
        const code = normalizeStudentCode(item.maThe || "");
        if (!code) continue;
        const student = db.students.find(
          (s) => s.maThe.trim().toUpperCase() === code.toUpperCase()
        );
        if (!student) {
          notFoundCodes.push(code);
          continue;
        }
        const recordDate = item.ngay?.trim() || today;
        const dedupKey = `${recordDate}|${student.maThe.trim().toUpperCase()}`;
        if (existingKeySet.has(dedupKey)) {
          duplicateCount += 1;
          continue;
        }
        const status: AttendanceStatus = ALLOWED_STATUSES.includes(
          item.trangThai as AttendanceStatus
        )
          ? (item.trangThai as AttendanceStatus)
          : "Có mặt";

        const rawTime = item.gio?.trim();
        const safeTime =
          rawTime && TIME_REGEX.test(rawTime)
            ? rawTime.length === 5
              ? `${rawTime}:00`
              : rawTime
            : getVietnamTimeString();

        const record: CatechismAttendance = {
          id: `DD-${Date.now()}-${newRecords.length}`,
          ngay: recordDate,
          gio: safeTime,
          maThe: student.maThe,
          hoTen: `${student.tenThanh ? `${student.tenThanh} ` : ""}${student.hoTen}`,
          lop: student.lop,
          trangThai: status,
          nguoiDiemDanh: session.fullName,
        };

        newRecords.push(record);
        existingKeySet.add(dedupKey);
      }

      const syncedCount = await addCatechismAttendanceBatch(newRecords);

      return NextResponse.json({
        ok: true,
        syncedCount,
        duplicateCount,
        notFoundCodes,
        message: `Đã đồng bộ ${syncedCount} lượt điểm danh lên Google Trang tính${
          duplicateCount > 0 ? ` (${duplicateCount} lượt đã có từ trước)` : ""
        }${
          notFoundCodes.length > 0
            ? ` • Không tìm thấy mã: ${notFoundCodes.join(", ")}`
            : ""
        }.`,
      });
    }

    // Điểm danh đơn lẻ trực tiếp hôm nay -> kiểm tra lịch học hôm nay
    const gate = await getTodayAttendanceGate();
    if (!gate.allowed) {
      return NextResponse.json(
        {
          error:
            gate.reason ||
            "Chức năng điểm danh đang tạm khóa ngoài ngày học giáo lý.",
          gate,
        },
        { status: 403 }
      );
    }

    const maThe = normalizeStudentCode(body.maThe || "");
    const trangThai: AttendanceStatus = ALLOWED_STATUSES.includes(
      body.trangThai as AttendanceStatus
    )
      ? (body.trangThai as AttendanceStatus)
      : "Có mặt";

    if (!maThe) {
      return NextResponse.json({ error: "Thiếu mã thẻ QR." }, { status: 400 });
    }

    const student = db.students.find(
      (s) => s.maThe.trim().toUpperCase() === maThe.toUpperCase()
    );

    if (!student) {
      return NextResponse.json(
        {
          error: `Không tìm thấy thiếu nhi có mã "${maThe}" trong Google Trang tính.`,
        },
        { status: 404 }
      );
    }

    const alreadyChecked = db.catechismAttendance.find(
      (a) =>
        a.ngay === today &&
        a.maThe.trim().toUpperCase() === student.maThe.trim().toUpperCase()
    );

    if (alreadyChecked) {
      const displayName = `${student.tenThanh ? `${student.tenThanh} ` : ""}${student.hoTen}`;
      return NextResponse.json(
        {
          alreadyExists: true,
          message: `${displayName} đã được điểm danh hôm nay lúc ${alreadyChecked.gio}.`,
          record: alreadyChecked,
        },
        { status: 200 }
      );
    }

    const record: CatechismAttendance = {
      id: `DD-${Date.now()}`,
      ngay: today,
      gio: getVietnamTimeString(),
      maThe: student.maThe,
      hoTen: `${student.tenThanh ? `${student.tenThanh} ` : ""}${student.hoTen}`,
      lop: student.lop,
      trangThai,
      nguoiDiemDanh: session.fullName,
    };

    await addCatechismAttendance(record);

    return NextResponse.json({
      ok: true,
      message: `Điểm danh thành công: ${record.hoTen} (${record.lop})`,
      record,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu điểm danh" },
      { status: 500 }
    );
  }
}

// Sửa hoặc bổ sung điểm danh cho 1 ngày cụ thể từ lịch hồ sơ thiếu nhi
export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }

  try {
    const body = await safeParseJson<{
      maThe?: string;
      ngay?: string;
      trangThai?: AttendanceStatus;
    }>(request);
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    const maThe = normalizeStudentCode(body.maThe || "");
    const ngay = String(body.ngay || "").trim();
    const trangThai = body.trangThai;

    if (!maThe || !DATE_REGEX.test(ngay)) {
      return NextResponse.json(
        { error: "Thiếu mã học viên hoặc ngày không hợp lệ (YYYY-MM-DD)." },
        { status: 400 }
      );
    }
    if (!ALLOWED_STATUSES.includes(trangThai as AttendanceStatus)) {
      return NextResponse.json(
        { error: "Trạng thái điểm danh không hợp lệ." },
        { status: 400 }
      );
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

    const record: CatechismAttendance = {
      id: `DD-${Date.now()}`,
      ngay,
      gio: getVietnamTimeString(),
      maThe: student.maThe,
      hoTen: `${student.tenThanh ? `${student.tenThanh} ` : ""}${student.hoTen}`,
      lop: student.lop,
      trangThai: trangThai as AttendanceStatus,
      nguoiDiemDanh: session.fullName,
    };

    const saved = await upsertCatechismAttendance(record);
    return NextResponse.json({
      ok: true,
      record: saved,
      message: `Đã cập nhật điểm danh ngày ${ngay}: ${saved.trangThai}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật điểm danh" },
      { status: 500 }
    );
  }
}

// Xóa bản ghi điểm danh của 1 ngày cụ thể
export async function DELETE(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const maThe = normalizeStudentCode(searchParams.get("maThe") || "");
    const ngay = (searchParams.get("ngay") || "").trim();

    if (!maThe || !DATE_REGEX.test(ngay)) {
      return NextResponse.json(
        { error: "Thiếu mã học viên hoặc ngày cần xóa điểm danh." },
        { status: 400 }
      );
    }

    const deleted = await deleteCatechismAttendance(maThe, ngay);
    if (!deleted) {
      return NextResponse.json(
        { error: `Không có dữ liệu điểm danh ngày ${ngay} để xóa.` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: `Đã xóa điểm danh ngày ${ngay}.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xóa điểm danh" },
      { status: 500 }
    );
  }
}
