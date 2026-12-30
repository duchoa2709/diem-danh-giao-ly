/**
 * GOOGLE APPS SCRIPT - KẾT NỐI GOOGLE TRANG TÍNH CHO WEB APP ĐIỂM DANH GIÁO LÝ
 *
 * Cách cài đặt (chỉ mất 2 phút):
 * 1. Tạo 1 file Google Trang tính mới.
 * 2. Vào menu: Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Xóa code cũ và dán toàn bộ đoạn code này vào -> Lưu (Ctrl + S).
 * 4. Chạy hàm `setupSheets()` 1 lần để tự động tạo 5 trang tính trực quan có màu sắc.
 * 5. Nhấn "Triển khai" (Deploy) -> "Tạo bản triển khai mới" (New deployment):
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 6. Copy đường link Web App dán vào biến GOOGLE_APPS_SCRIPT_URL trong file .env.local
 */

function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var schemas = [
    {
      name: "ThieuNhi",
      headers: ["MaThe", "TenThanh", "HoTen", "NgaySinh", "GioiTinh", "Lop", "SDTPhuHuynh"],
      color: "#1d4ed8",
    },
    {
      name: "DiemDanhGiaoLy",
      headers: ["ID", "Ngay", "Gio", "MaThe", "HoTen", "Lop", "TrangThai", "NguoiDiemDanh"],
      color: "#059669",
    },
    {
      name: "DiemBaiHoc",
      headers: ["ID", "Ngay", "MaThe", "HoTen", "TenBaiHoc", "Diem", "GhiChu", "NguoiNhap", "HocKy"],
      color: "#d97706",
    },
    {
      name: "Admin",
      headers: ["Username", "Password", "FullName", "Role"],
      color: "#dc2626",
    },
  ];

  schemas.forEach(function (schema) {
    var sheet = ss.getSheetByName(schema.name);
    if (!sheet) {
      sheet = ss.insertSheet(schema.name);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(schema.headers);
      var headerRange = sheet.getRange(1, 1, 1, schema.headers.length);
      headerRange.setBackground(schema.color);
      headerRange.setFontColor("#ffffff");
      headerRange.setFontWeight("bold");
      sheet.setFrozenRows(1);
    }
  });

  // Thêm 1 tài khoản admin mẫu nếu sheet Admin trống
  var adminSheet = ss.getSheetByName("Admin");
  if (adminSheet.getLastRow() === 1) {
    adminSheet.appendRow(["admin", "admin123", "Quản trị Giáo Lý", "admin"]);
  }

  // Thêm 2 thiếu nhi mẫu nếu sheet ThieuNhi trống
  var studentSheet = ss.getSheetByName("ThieuNhi");
  if (studentSheet.getLastRow() === 1) {
    studentSheet.appendRow(["GL001", "Giuse", "Nguyễn Văn An", "15/05/2018", "Nam", "Thêm Sức 1", "0901234567"]);
    studentSheet.appendRow(["GL002", "Maria", "Trần Thị Bình", "20/08/2018", "Nữ", "Thêm Sức 1", "0912345678"]);
  }
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    var action = body.action;
    var payload = body.payload || {};

    if (action === "getAll") {
      return jsonResponse({ ok: true, data: getAllData() });
    }
    if (action === "addAttendance") {
      var r = payload.record;
      var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemDanhGiaoLy");
      sheet.appendRow([r.id, r.ngay, r.gio, r.maThe, r.hoTen, r.lop, r.trangThai, r.nguoiDiemDanh]);
      return jsonResponse({ ok: true, data: r });
    }
    if (action === "addAttendanceBatch") {
      var batch = payload.records || [];
      if (batch.length > 0) {
        var bSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemDanhGiaoLy");
        var bRows = batch.map(function (r) {
          return [r.id, r.ngay, r.gio, r.maThe, r.hoTen, r.lop, r.trangThai, r.nguoiDiemDanh];
        });
        bSheet.getRange(bSheet.getLastRow() + 1, 1, bRows.length, 8).setValues(bRows);
      }
      return jsonResponse({ ok: true, data: { count: batch.length } });
    }
    if (action === "addScore") {
      var s = payload.record;
      var scoreSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemBaiHoc");
      scoreSheet.appendRow([s.id, s.ngay, s.maThe, s.hoTen, s.tenBaiHoc, s.diem, s.ghiChu, s.nguoiNhap, s.hocKy || "HK1"]);
      return jsonResponse({ ok: true, data: s });
    }
    if (action === "addAdmin") {
      var u = payload.user;
      var admSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Admin");
      admSheet.appendRow([u.username, u.password, u.fullName, u.role]);
      return jsonResponse({ ok: true, data: u });
    }
    if (action === "updateAdmin") {
      var targetUser = String(payload.username || "").toLowerCase();
      var updates = payload.updates || {};
      var admSheetUpd = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Admin");
      var admRows = readRows(admSheetUpd);
      var updatedUser = null;
      for (var i = 0; i < admRows.length; i++) {
        if (String(admRows[i][0] || "").trim().toLowerCase() === targetUser) {
          if (updates.password) admRows[i][1] = updates.password;
          if (updates.fullName) admRows[i][2] = updates.fullName;
          if (updates.role) admRows[i][3] = updates.role;
          updatedUser = {
            username: String(admRows[i][0]),
            password: String(admRows[i][1]),
            fullName: String(admRows[i][2]),
            role: String(admRows[i][3]),
          };
          admSheetUpd.getRange(i + 2, 1, 1, 4).setValues([admRows[i].slice(0, 4)]);
          break;
        }
      }
      return jsonResponse({ ok: true, data: updatedUser });
    }
    if (action === "deleteAdmin") {
      var delUser = String(payload.username || "").toLowerCase();
      var admSheetDel = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Admin");
      var delRows = readRows(admSheetDel);
      for (var j = delRows.length - 1; j >= 0; j--) {
        if (String(delRows[j][0] || "").trim().toLowerCase() === delUser) {
          admSheetDel.deleteRow(j + 2);
          break;
        }
      }
      return jsonResponse({ ok: true, data: true });
    }
    if (action === "upsertStudents") {
      var list = payload.students || [];
      var stSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ThieuNhi");
      var existingSt = readRows(stSheet);
      var stMap = {};
      existingSt.forEach(function (row) {
        var k = String(row[0] || "").trim().toUpperCase();
        if (k) stMap[k] = [row[0], row[1] || "", row[2] || "", row[3] || "", row[4] || "", row[5] || "", row[6] || ""];
      });
      list.forEach(function (s) {
        var k = String(s.maThe || "").trim().toUpperCase();
        if (!k) return;
        var prev = stMap[k];
        stMap[k] = [
          s.maThe,
          s.tenThanh || (prev ? prev[1] : ""),
          s.hoTen || (prev ? prev[2] : ""),
          s.ngaySinh || (prev ? prev[3] : ""),
          s.gioiTinh || (prev ? prev[4] : ""),
          s.lop || (prev ? prev[5] : ""),
          s.sdtPhuHuynh || (prev ? prev[6] : ""),
        ];
      });
      if (stSheet.getLastRow() > 1) {
        stSheet.getRange(2, 1, stSheet.getLastRow() - 1, 7).clearContent();
      }
      var mergedSt = Object.keys(stMap).map(function (k) { return stMap[k]; });
      if (mergedSt.length > 0) {
        stSheet.getRange(2, 1, mergedSt.length, 7).setValues(mergedSt);
      }
      return jsonResponse({ ok: true, data: { count: list.length } });
    }

    return jsonResponse({ ok: false, error: "Action không hợp lệ: " + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function readRows(sheet) {
  if (!sheet || sheet.getLastRow() <= 1) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues();
}

function getAllData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  var students = readRows(ss.getSheetByName("ThieuNhi")).map(function (r) {
    return {
      maThe: String(r[0] || "").trim(),
      tenThanh: String(r[1] || "").trim(),
      hoTen: String(r[2] || "").trim(),
      ngaySinh: formatCellDate(r[3]),
      gioiTinh: String(r[4] || "").trim(),
      lop: String(r[5] || "").trim(),
      sdtPhuHuynh: String(r[6] || "").trim(),
    };
  }).filter(function (s) { return s.maThe !== ""; });

  var catechismAttendance = readRows(ss.getSheetByName("DiemDanhGiaoLy")).map(function (r) {
    return {
      id: String(r[0] || ""),
      ngay: formatCellDate(r[1]),
      gio: String(r[2] || ""),
      maThe: String(r[3] || "").trim(),
      hoTen: String(r[4] || "").trim(),
      lop: String(r[5] || "").trim(),
      trangThai: String(r[6] || "Có mặt").trim(),
      nguoiDiemDanh: String(r[7] || "").trim(),
    };
  });

  var lessonScores = readRows(ss.getSheetByName("DiemBaiHoc")).map(function (r) {
    return {
      id: String(r[0] || ""),
      ngay: formatCellDate(r[1]),
      maThe: String(r[2] || "").trim(),
      hoTen: String(r[3] || "").trim(),
      tenBaiHoc: String(r[4] || "").trim(),
      diem: Number(r[5] || 0),
      ghiChu: String(r[6] || "").trim(),
      nguoiNhap: String(r[7] || "").trim(),
      hocKy: String(r[8] || "").trim() === "HK2" ? "HK2" : "HK1",
    };
  });

  var admins = readRows(ss.getSheetByName("Admin")).map(function (r) {
    return {
      username: String(r[0] || "").trim(),
      password: String(r[1] || "").trim(),
      fullName: String(r[2] || "").trim(),
      role: String(r[3] || "glv").trim(),
    };
  });

  return {
    students: students,
    catechismAttendance: catechismAttendance,
    lessonScores: lessonScores,
    admins: admins,
  };
}

function formatCellDate(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
  }
  return String(val || "").trim();
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
