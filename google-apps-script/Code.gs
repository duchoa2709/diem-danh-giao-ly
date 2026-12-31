/**
 * GOOGLE APPS SCRIPT - KẾT NỐI GOOGLE TRANG TÍNH CHO WEB APP ĐIỂM DANH GIÁO LÝ
 *
 * Cách cài đặt & bảo mật (bắt buộc làm Bước 4 để chống truy cập trái phép):
 * 1. Tạo 1 file Google Trang tính mới.
 * 2. Vào menu: Tiện ích mở rộng (Extensions) -> Apps Script.
 * 3. Xóa code cũ và dán toàn bộ đoạn code này vào -> Lưu (Ctrl + S).
 * 4. Thiết lập khóa bí mật (QUAN TRỌNG - sửa BUG-02):
 *    - Vào biểu tượng bánh răng "Cài đặt dự án" (Project Settings) bên trái.
 *    - Kéo xuống mục "Thuộc tính tập lệnh" (Script Properties) -> bấm "Thêm thuộc tính tập lệnh".
 *    - Thuộc tính: APPS_SCRIPT_SECRET
 *    - Giá trị: nhập 1 chuỗi bí mật dài bất kỳ (VD: giaoly-secret-99887766) -> Lưu.
 *    - Nhập ĐÚNG chuỗi đó vào biến môi trường APPS_SCRIPT_SECRET trên Vercel / .env.local.
 * 5. Chạy hàm `setupSheets()` 1 lần để tự động tạo 5 trang tính trực quan có màu sắc:
 *    ThieuNhi, DiemDanhGiaoLy, DiemBaiHoc, Admin, CauHinh.
 * 6. Nhấn "Triển khai" (Deploy) -> "Tạo bản triển khai mới" (New deployment):
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Ai có quyền truy cập: Bất kỳ ai (Anyone)
 * 7. Copy đường link Web App dán vào biến GOOGLE_APPS_SCRIPT_URL trên Vercel / .env.local.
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
    {
      name: "CauHinh",
      headers: ["Key", "Value"],
      color: "#4f46e5",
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

  // Thêm 1 tài khoản admin mẫu nếu sheet Admin trống (HÃY ĐỔI MẬT KHẨU NGAY SAU KHI ĐĂNG NHẬP)
  var adminSheet = ss.getSheetByName("Admin");
  if (adminSheet.getLastRow() === 1) {
    adminSheet.appendRow(["admin", "ThayDoiMatKhauNgay@2026", "Quản trị Giáo Lý", "admin"]);
  }
}

function sanitizeCell(val) {
  var s = String(val === undefined || val === null ? "" : val);
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function ensureConfigSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("CauHinh");
  if (!sheet) {
    sheet = ss.insertSheet("CauHinh");
    sheet.appendRow(["Key", "Value"]);
    var headerRange = sheet.getRange(1, 1, 1, 2);
    headerRange.setBackground("#4f46e5");
    headerRange.setFontColor("#ffffff");
    headerRange.setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || "{}");

    // BUG-02: Xác thực khóa bí mật APPS_SCRIPT_SECRET lưu trong Script Properties
    var expectedSecret = PropertiesService.getScriptProperties().getProperty("APPS_SCRIPT_SECRET");
    if (expectedSecret && String(body.secret || "") !== String(expectedSecret)) {
      return jsonResponse({ ok: false, error: "Unauthorized: Sai hoặc thiếu APPS_SCRIPT_SECRET." });
    }

    var action = body.action;
    var payload = body.payload || {};

    if (action === "getAll") {
      return jsonResponse({ ok: true, data: getAllData() });
    }
    if (action === "getConfig") {
      var cfgSheet = ensureConfigSheet();
      var cfgRows = readRows(cfgSheet);
      var cfgMap = {};
      cfgRows.forEach(function (row) {
        var k = String(row[0] || "").trim();
        if (k) cfgMap[k] = String(row[1] || "");
      });
      if (payload.key) {
        return jsonResponse({ ok: true, data: cfgMap[payload.key] || null });
      }
      return jsonResponse({ ok: true, data: cfgMap });
    }

    // BUG-18: Dùng LockService chống xung đột ghi đồng thời
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      if (action === "setConfig") {
        var key = String(payload.key || "").trim();
        var value = String(payload.value || "");
        if (!key) return jsonResponse({ ok: false, error: "Thiếu key cấu hình" });
        var sheetCfg = ensureConfigSheet();
        var rowsCfg = readRows(sheetCfg);
        var found = false;
        for (var c = 0; c < rowsCfg.length; c++) {
          if (String(rowsCfg[c][0] || "").trim() === key) {
            sheetCfg.getRange(c + 2, 2).setValue(value);
            found = true;
            break;
          }
        }
        if (!found) {
          sheetCfg.appendRow([key, value]);
        }
        return jsonResponse({ ok: true, data: { key: key } });
      }
      if (action === "addAttendance") {
        var r = payload.record;
        var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemDanhGiaoLy");
        sheet.appendRow([
          sanitizeCell(r.id),
          sanitizeCell(r.ngay),
          sanitizeCell(r.gio),
          sanitizeCell(r.maThe),
          sanitizeCell(r.hoTen),
          sanitizeCell(r.lop),
          sanitizeCell(r.trangThai),
          sanitizeCell(r.nguoiDiemDanh),
        ]);
        return jsonResponse({ ok: true, data: r });
      }
      if (action === "addAttendanceBatch") {
        var batch = payload.records || [];
        if (batch.length > 0) {
          var bSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemDanhGiaoLy");
          var bRows = batch.map(function (r) {
            return [
              sanitizeCell(r.id),
              sanitizeCell(r.ngay),
              sanitizeCell(r.gio),
              sanitizeCell(r.maThe),
              sanitizeCell(r.hoTen),
              sanitizeCell(r.lop),
              sanitizeCell(r.trangThai),
              sanitizeCell(r.nguoiDiemDanh),
            ];
          });
          bSheet.getRange(bSheet.getLastRow() + 1, 1, bRows.length, 8).setValues(bRows);
        }
        return jsonResponse({ ok: true, data: { count: batch.length } });
      }
      if (action === "addScore") {
        var s = payload.record;
        var scoreSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemBaiHoc");
        scoreSheet.appendRow([
          sanitizeCell(s.id),
          sanitizeCell(s.ngay),
          sanitizeCell(s.maThe),
          sanitizeCell(s.hoTen),
          sanitizeCell(s.tenBaiHoc),
          Number(s.diem),
          sanitizeCell(s.ghiChu),
          sanitizeCell(s.nguoiNhap),
          sanitizeCell(s.hocKy || "HK1"),
        ]);
        return jsonResponse({ ok: true, data: s });
      }
      if (action === "addAdmin") {
        var u = payload.user;
        var admSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Admin");
        admSheet.appendRow([
          sanitizeCell(u.username),
          String(u.password || ""),
          sanitizeCell(u.fullName),
          sanitizeCell(u.role),
        ]);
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
            if (updates.password) admRows[i][1] = String(updates.password);
            if (updates.fullName) admRows[i][2] = sanitizeCell(updates.fullName);
            if (updates.role) admRows[i][3] = sanitizeCell(updates.role);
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
        list.forEach(function (st) {
          var k = String(st.maThe || "").trim().toUpperCase();
          if (!k) return;
          var prev = stMap[k];
          stMap[k] = [
            sanitizeCell(st.maThe),
            sanitizeCell(st.tenThanh || (prev ? prev[1] : "")),
            sanitizeCell(st.hoTen || (prev ? prev[2] : "")),
            sanitizeCell(st.ngaySinh || (prev ? prev[3] : "")),
            sanitizeCell(st.gioiTinh || (prev ? prev[4] : "")),
            sanitizeCell(st.lop || (prev ? prev[5] : "")),
            sanitizeCell(st.sdtPhuHuynh || (prev ? prev[6] : "")),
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
      if (action === "updateStudent") {
        var origCode = String(payload.originalMaThe || "").trim().toUpperCase();
        var stUpd = payload.student || {};
        var stSheetUpd = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ThieuNhi");
        var stRowsUpd = readRows(stSheetUpd);
        var updatedSt = null;
        for (var uIdx = 0; uIdx < stRowsUpd.length; uIdx++) {
          if (String(stRowsUpd[uIdx][0] || "").trim().toUpperCase() === origCode) {
            var nextRow = [
              sanitizeCell(stUpd.maThe || stRowsUpd[uIdx][0]),
              sanitizeCell(stUpd.tenThanh !== undefined ? stUpd.tenThanh : stRowsUpd[uIdx][1]),
              sanitizeCell(stUpd.hoTen || stRowsUpd[uIdx][2]),
              sanitizeCell(stUpd.ngaySinh !== undefined ? stUpd.ngaySinh : stRowsUpd[uIdx][3]),
              sanitizeCell(stUpd.gioiTinh !== undefined ? stUpd.gioiTinh : stRowsUpd[uIdx][4]),
              sanitizeCell(stUpd.lop !== undefined ? stUpd.lop : stRowsUpd[uIdx][5]),
              sanitizeCell(stUpd.sdtPhuHuynh !== undefined ? stUpd.sdtPhuHuynh : stRowsUpd[uIdx][6]),
            ];
            stSheetUpd.getRange(uIdx + 2, 1, 1, 7).setValues([nextRow]);
            updatedSt = stUpd;
            break;
          }
        }
        return jsonResponse({ ok: true, data: updatedSt });
      }
      if (action === "deleteStudent") {
        var delCode = String(payload.maThe || "").trim().toUpperCase();
        var stSheetDel = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("ThieuNhi");
        var stRowsDel = readRows(stSheetDel);
        var wasDeleted = false;
        for (var dIdx = stRowsDel.length - 1; dIdx >= 0; dIdx--) {
          if (String(stRowsDel[dIdx][0] || "").trim().toUpperCase() === delCode) {
            stSheetDel.deleteRow(dIdx + 2);
            wasDeleted = true;
            break;
          }
        }
        return jsonResponse({ ok: true, data: wasDeleted });
      }

      return jsonResponse({ ok: false, error: "Action không hợp lệ: " + action });
    } finally {
      lock.releaseLock();
    }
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
