/**
 * GOOGLE APPS SCRIPT - KẾT NỐI & CHUẨN HÓA IN ẤN GOOGLE TRANG TÍNH CHO WEB APP ĐIỂM DANH GIÁO LÝ
 * Phát triển bởi: PX Phan Đức Hòa
 *
 * Cách cài đặt & cập nhật:
 * 1. Mở file Google Trang tính -> Tiện ích mở rộng (Extensions) -> Apps Script.
 * 2. Xóa code cũ và dán toàn bộ đoạn code này vào -> Lưu (Ctrl + S).
 * 3. Thiết lập khóa bí mật trong "Cài đặt dự án" (Project Settings) -> "Thuộc tính tập lệnh" (Script Properties):
 *    - Thuộc tính: APPS_SCRIPT_SECRET
 *    - Giá trị: khớp với biến APPS_SCRIPT_SECRET trong .env.local / Vercel.
 * 4. Chọn hàm `setupSheets` trên thanh công cụ và bấm "Chạy" (Run) để tự động thiết kế lại giao diện bảng chuẩn in A4
 *    và tạo thêm 2 trang mẫu in tự động: `In_DanhSachLop` & `In_BangTongHop` (không làm mất dữ liệu cũ).
 * 5. Triển khai (Deploy):
 *    - Nếu mới tạo lần đầu: Triển khai -> Tạo bản triển khai mới -> Ứng dụng web (Thực thi: Tôi / Truy cập: Bất kỳ ai).
 *    - Nếu cập nhật code mới: Triển khai -> Quản lý các bản triển khai -> Chỉnh sửa (cây bút) -> Phiên bản mới -> Triển khai.
 */

var FONT_FAMILY = "Arial";

/**
 * Tự động tạo menu "🖨️ In Ấn Giáo Lý" ngay trên thanh công cụ của Google Trang tính
 */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("🖨️ In Ấn Giáo Lý")
      .addItem("✨ Chuẩn hóa & Làm đẹp toàn bộ trang in", "setupSheets")
      .addItem("📐 Căn lại khung bảng & chữ ký vừa khít dữ liệu", "refreshPrintLayouts")
      .addItem("🔄 Cập nhật danh sách Lớp vào ô lọc in", "updatePrintDropdowns")
      .addToUi();
  } catch (err) {
    // Bỏ qua khi gọi từ Web App không có UI context
  }
}

/**
 * Tự động căn lại khung viền & chữ ký mỗi khi người dùng đổi Lớp (ô C4) hoặc Học kỳ (ô F4) trên 2 trang In
 */
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var sheet = e.range.getSheet();
    var name = sheet.getName();
    var a1 = e.range.getA1Notation();
    if (name === "In_DanhSachLop" && a1 === "C4") {
      adjustPrintSheetLayout_(sheet, 9, "DanhSach");
    } else if (name === "In_BangTongHop" && (a1 === "C4" || a1 === "F4")) {
      adjustPrintSheetLayout_(sheet, 10, "TongHop");
    }
  } catch (err) {
    // ignore
  }
}

/**
 * Thiết lập & làm đẹp toàn bộ 5 sheet dữ liệu + 2 sheet Mẫu In A4 (an toàn 100% cho dữ liệu đang có)
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var schemas = getSheetSchemas_();

  schemas.forEach(function (schema) {
    var sheet = ss.getSheetByName(schema.name);
    if (!sheet) {
      sheet = ss.insertSheet(schema.name);
    }

    // Cập nhật dòng tiêu đề tiếng Việt có dấu rõ ràng để in ấn đẹp (giữ nguyên toàn bộ dữ liệu từ dòng 2)
    sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
    sheet.setFrozenRows(1);
    try {
      sheet.setTabColor(schema.color);
    } catch (e) {}

    // Định dạng dòng tiêu đề (Row 1)
    var headerRange = sheet.getRange(1, 1, 1, schema.headers.length);
    headerRange
      .setBackground(schema.color)
      .setFontColor("#ffffff")
      .setFontFamily(FONT_FAMILY)
      .setFontSize(10)
      .setFontWeight("bold")
      .setHorizontalAlignment("center")
      .setVerticalAlignment("middle")
      .setWrap(true)
      .setBorder(true, true, true, true, true, true, schema.color, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    sheet.setRowHeight(1, 36);

    // Thiết lập độ rộng từng cột vừa khít khổ giấy in A4
    schema.widths.forEach(function (w, idx) {
      sheet.setColumnWidth(idx + 1, w);
    });

    // Định dạng văn bản (@) để bảo toàn số 0 đầu SĐT/mã thẻ và định dạng ngày/giờ
    if (schema.name === "ThieuNhi") {
      sheet.getRange("A:A").setNumberFormat("@");
      sheet.getRange("D:D").setNumberFormat("@");
      sheet.getRange("G:G").setNumberFormat("@");
    } else if (schema.name === "DiemDanhGiaoLy") {
      sheet.getRange("B:D").setNumberFormat("@");
      // Ẩn cột Mã bản ghi kỹ thuật (cột A) để khi bấm Ctrl+P chỉ in các cột thông tin sạch đẹp
      try {
        sheet.hideColumns(1);
      } catch (e) {}
    } else if (schema.name === "DiemBaiHoc") {
      sheet.getRange("B:C").setNumberFormat("@");
      sheet.getRange("F2:F").setNumberFormat("0.##");
      try {
        sheet.hideColumns(1);
      } catch (e) {}
    }

    // Làm đẹp các dòng dữ liệu hiện có (viền khung, căn lề, màu dòng xen kẽ dễ đọc khi in)
    styleDataSheetRows_(sheet, schema);

    // Tô màu nhãn trực quan cho Trạng thái điểm danh / Điểm số / Giới tính
    applyConditionalFormatting_(sheet, schema.name);
  });

  // Tạo tài khoản admin mặc định nếu sheet Admin đang trống
  var adminSheet = ss.getSheetByName("Admin");
  if (adminSheet && adminSheet.getLastRow() === 1) {
    adminSheet.appendRow(["admin", "ThayDoiMatKhauNgay@2026", "Quản trị Giáo Lý", "admin"]);
    styleDataSheetRows_(adminSheet, schemas[3]);
  }

  // Tạo / cập nhật 2 trang Mẫu In A4 chuyên dụng (có STT, lọc theo Lớp, khung chữ ký cuối trang)
  buildPrintRosterSheet_(ss);
  buildPrintSummarySheet_(ss);
  updatePrintDropdowns();
  refreshPrintLayouts();

  return {
    ok: true,
    sheets: ["ThieuNhi", "DiemDanhGiaoLy", "DiemBaiHoc", "In_DanhSachLop", "In_BangTongHop"],
  };
}

function getSheetSchemas_() {
  return [
    {
      name: "ThieuNhi",
      headers: [
        "MÃ HỌC VIÊN",
        "TÊN THÁNH",
        "HỌ VÀ TÊN",
        "NGÀY SINH",
        "GIỚI TÍNH",
        "LỚP GIÁO LÝ",
        "SĐT PHỤ HUYNH",
      ],
      widths: [110, 110, 210, 105, 85, 120, 125],
      aligns: ["center", "center", "left", "center", "center", "center", "center"],
      boldCols: [1, 3],
      color: "#1e3a8a",
    },
    {
      name: "DiemDanhGiaoLy",
      headers: [
        "MÃ BẢN GHI",
        "NGÀY HỌC",
        "GIỜ QUÉT",
        "MÃ HỌC VIÊN",
        "TÊN THÁNH & HỌ TÊN",
        "LỚP GIÁO LÝ",
        "TRẠNG THÁI",
        "NGƯỜI ĐIỂM DANH",
      ],
      widths: [110, 105, 90, 110, 215, 115, 115, 150],
      aligns: ["left", "center", "center", "center", "left", "center", "center", "left"],
      boldCols: [4, 7],
      color: "#065f46",
    },
    {
      name: "DiemBaiHoc",
      headers: [
        "MÃ BẢN GHI",
        "NGÀY CHẤM",
        "MÃ HỌC VIÊN",
        "TÊN THÁNH & HỌ TÊN",
        "TÊN BÀI HỌC / CỘT ĐIỂM",
        "ĐIỂM SỐ",
        "NHẬN XÉT / GHI CHÚ",
        "NGƯỜI NHẬP",
        "HỌC KỲ",
      ],
      widths: [110, 100, 105, 195, 210, 80, 180, 135, 80],
      aligns: ["left", "center", "center", "left", "left", "center", "left", "left", "center"],
      boldCols: [3, 6, 9],
      color: "#92400e",
    },
    {
      name: "Admin",
      headers: ["TÊN ĐĂNG NHẬP", "MẬT KHẨU (MÃ HÓA)", "HỌ TÊN HIỂN THỊ", "PHÂN QUYỀN"],
      widths: [140, 260, 200, 110],
      aligns: ["center", "left", "left", "center"],
      boldCols: [1, 4],
      color: "#334155",
    },
    {
      name: "CauHinh",
      headers: ["TÊN CẤU HÌNH", "GIÁ TRỊ (JSON)"],
      widths: [180, 560],
      aligns: ["left", "left"],
      boldCols: [1],
      color: "#3730a3",
    },
  ];
}

function getSchemaByName_(name) {
  var list = getSheetSchemas_();
  for (var i = 0; i < list.length; i++) {
    if (list[i].name === name) return list[i];
  }
  return null;
}

/**
 * Định dạng bảng dữ liệu chuẩn in ấn: font chữ rõ nét, khung viền mảnh sắc nét, nền xen kẽ dịu mắt
 */
function styleDataSheetRows_(sheet, schema, optStartRow, optNumRows) {
  if (!sheet || !schema) return;
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return;

  var startRow = optStartRow && optStartRow >= 2 ? optStartRow : 2;
  var numRows = optNumRows && optNumRows >= 1 ? optNumRows : lastRow - startRow + 1;
  if (numRows <= 0 || startRow > lastRow) return;

  var cols = schema.headers.length;
  var range = sheet.getRange(startRow, 1, numRows, cols);

  range
    .setFontFamily(FONT_FAMILY)
    .setFontSize(10)
    .setFontColor("#0f172a")
    .setFontWeight("normal")
    .setVerticalAlignment("middle")
    .setWrap(schema.name !== "CauHinh" && schema.name !== "Admin")
    .setBorder(true, true, true, true, true, true, "#94a3b8", SpreadsheetApp.BorderStyle.SOLID);

  // Nền xen kẽ trắng / xám rất nhạt (khi in trắng đen vẫn rõ nét và tiết kiệm mực)
  var bgs = [];
  var alignMatrix = [];
  for (var r = 0; r < numRows; r++) {
    var absRow = startRow + r;
    var rowColor = absRow % 2 === 1 ? "#f8fafc" : "#ffffff";
    var bgRow = [];
    for (var c = 0; c < cols; c++) bgRow.push(rowColor);
    bgs.push(bgRow);
    alignMatrix.push(schema.aligns);
  }
  range.setBackgrounds(bgs);
  range.setHorizontalAlignments(alignMatrix);

  (schema.boldCols || []).forEach(function (col1Based) {
    sheet.getRange(startRow, col1Based, numRows, 1).setFontWeight("bold");
  });

  if (numRows <= 300) {
    sheet.setRowHeights(startRow, numRows, 28);
  }
}

function applyConditionalFormatting_(sheet, name) {
  var rules = [];
  if (name === "DiemDanhGiaoLy") {
    var stRange = sheet.getRange("G2:G2000");
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo("Có mặt")
        .setBackground("#dcfce7")
        .setFontColor("#166534")
        .setBold(true)
        .setRanges([stRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo("Có phép")
        .setBackground("#dbeafe")
        .setFontColor("#1e40af")
        .setBold(true)
        .setRanges([stRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo("Không phép")
        .setBackground("#fee2e2")
        .setFontColor("#991b1b")
        .setBold(true)
        .setRanges([stRange])
        .build()
    );
    sheet.setConditionalFormatRules(rules);
  } else if (name === "DiemBaiHoc") {
    var scRange = sheet.getRange("F2:F2000");
    var hkRange = sheet.getRange("I2:I2000");
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .whenNumberGreaterThanOrEqualTo(8)
        .setBackground("#dcfce7")
        .setFontColor("#166534")
        .setBold(true)
        .setRanges([scRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenNumberLessThan(5)
        .setBackground("#fee2e2")
        .setFontColor("#991b1b")
        .setBold(true)
        .setRanges([scRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo("HK2")
        .setBackground("#ede9fe")
        .setFontColor("#5b21b6")
        .setRanges([hkRange])
        .build()
    );
    sheet.setConditionalFormatRules(rules);
  } else if (name === "ThieuNhi") {
    var gdRange = sheet.getRange("E2:E2000");
    rules.push(
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo("Nam")
        .setFontColor("#1d4ed8")
        .setBold(true)
        .setRanges([gdRange])
        .build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo("Nữ")
        .setFontColor("#be185d")
        .setBold(true)
        .setRanges([gdRange])
        .build()
    );
    sheet.setConditionalFormatRules(rules);
  }
}

function readConfiguredSiteTitle_(ss) {
  try {
    var cfgSheet = ss.getSheetByName("CauHinh");
    if (!cfgSheet || cfgSheet.getLastRow() <= 1) return "BAN GIÁO LÝ THIẾU NHI";
    var rows = readRows(cfgSheet);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0] || "").trim() === "site_settings") {
        var parsed = JSON.parse(String(rows[i][1] || "{}"));
        if (parsed && parsed.siteName) {
          return String(parsed.siteName).trim().toUpperCase();
        }
      }
    }
  } catch (e) {}
  return "BAN GIÁO LÝ THIẾU NHI";
}

/**
 * Trang in 1: In_DanhSachLop — Mẫu in Danh sách thiếu nhi & Sổ điểm danh giấy chuẩn khổ A4
 */
function buildPrintRosterSheet_(ss) {
  var name = "In_DanhSachLop";
  var sheet = ss.getSheetByName(name);
  var prevClass = "TẤT CẢ CÁC LỚP";
  var prevSubtitle = "Năm học: 2026 - 2027   •   Giáo lý viên phụ trách: ................................................";

  if (!sheet) {
    sheet = ss.insertSheet(name);
  } else {
    var c4Val = String(sheet.getRange("C4").getValue() || "").trim();
    if (c4Val) prevClass = c4Val;
    var a3Val = String(sheet.getRange("A3").getValue() || "").trim();
    if (a3Val) prevSubtitle = a3Val;
    sheet.getRange("A1:I7").breakApart();
  }

  try {
    sheet.setTabColor("#2563eb");
    sheet.setHiddenGridlines(true);
  } catch (e) {}

  var widths = [45, 95, 100, 195, 95, 70, 105, 110, 120];
  widths.forEach(function (w, i) {
    sheet.setColumnWidth(i + 1, w);
  });

  var siteTitle = readConfiguredSiteTitle_(ss);

  // Khối Quốc hiệu / Tiêu đề Giáo xứ trang trọng
  sheet.getRange("A1:I1").merge().setValue(siteTitle)
    .setFontFamily(FONT_FAMILY).setFontSize(11).setFontWeight("bold").setFontColor("#1e3a8a")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  sheet.setRowHeight(1, 24);

  sheet.getRange("A2:I2").merge().setValue("DANH SÁCH THIẾU NHI LỚP GIÁO LÝ")
    .setFontFamily(FONT_FAMILY).setFontSize(16).setFontWeight("bold").setFontColor("#0f172a")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  sheet.setRowHeight(2, 34);

  sheet.getRange("A3:I3").merge().setValue(prevSubtitle)
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontStyle("italic").setFontColor("#334155")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  sheet.setRowHeight(3, 24);

  // Thanh chọn lớp cần in
  sheet.getRange("A4:B4").merge().setValue("Chọn lớp cần in:")
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontWeight("bold").setFontColor("#1e3a8a")
    .setHorizontalAlignment("right").setVerticalAlignment("middle");
  sheet.getRange("C4").setValue(prevClass)
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontWeight("bold").setFontColor("#0f172a")
    .setBackground("#eff6ff")
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false, "#3b82f6", SpreadsheetApp.BorderStyle.SOLID);
  sheet.getRange("D4:I4").merge()
    .setValue("← Chọn lớp tại ô C4 (dữ liệu tự động lọc để bấm Ctrl + P in ngay)")
    .setFontFamily(FONT_FAMILY).setFontSize(9).setFontStyle("italic").setFontColor("#64748b")
    .setHorizontalAlignment("left").setVerticalAlignment("middle");
  sheet.setRowHeight(4, 28);

  // Dòng thống kê sĩ số tự động
  sheet.getRange("A5:I5").merge()
    .setFormula('="Sĩ số: " & COUNTA(B8:B500) & " thiếu nhi   |   Nam: " & COUNTIF(F8:F500, "Nam") & "   |   Nữ: " & COUNTIF(F8:F500, "Nữ") & "   |   Ngày xuất bản in: " & TEXT(TODAY(), "dd/MM/yyyy")')
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontWeight("bold").setFontColor("#0f172a")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  sheet.setRowHeight(5, 24);
  sheet.setRowHeight(6, 10);

  // Dòng 7: Tiêu đề cột bảng in (được cố định để lặp lại ở đầu mỗi trang A4 khi danh sách dài nhiều trang)
  var headers = [
    "STT",
    "MÃ HV",
    "TÊN THÁNH",
    "HỌ VÀ TÊN",
    "NGÀY SINH",
    "PHÁI",
    "LỚP",
    "SĐT PHỤ HUYNH",
    "GHI CHÚ",
  ];
  sheet.getRange(7, 1, 1, headers.length).setValues([headers])
    .setBackground("#1e3a8a")
    .setFontColor("#ffffff")
    .setFontFamily(FONT_FAMILY)
    .setFontSize(10)
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle")
    .setWrap(true)
    .setBorder(true, true, true, true, true, true, "#1e3a8a", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.setRowHeight(7, 34);
  sheet.setFrozenRows(7);

  // Dòng 8: Công thức tự động đổ danh sách theo Lớp đã chọn
  sheet.getRange("A8:I500").clearContent().breakApart();
  sheet.getRange("A8").setFormula('=IF(B8="", "", SEQUENCE(COUNTA(B8:B500)))');
  sheet.getRange("B8").setFormula('=IFERROR(IF(C4="TẤT CẢ CÁC LỚP", FILTER(ThieuNhi!A2:G, ThieuNhi!A2:A<>""), FILTER(ThieuNhi!A2:G, ThieuNhi!A2:A<>"", ThieuNhi!F2:F=C4)), "")');
}

/**
 * Trang in 2: In_BangTongHop — Mẫu in Bảng tổng hợp Chuyên cần & Điểm trung bình giáo lý chuẩn A4 ngang
 */
function buildPrintSummarySheet_(ss) {
  var name = "In_BangTongHop";
  var sheet = ss.getSheetByName(name);
  var prevClass = "TẤT CẢ CÁC LỚP";
  var prevSem = "CẢ NĂM";
  var prevSubtitle = "Năm học: 2026 - 2027   •   Đơn vị / Giáo xứ: ................................................";

  if (!sheet) {
    sheet = ss.insertSheet(name);
  } else {
    var c4Val = String(sheet.getRange("C4").getValue() || "").trim();
    if (c4Val) prevClass = c4Val;
    var f4Val = String(sheet.getRange("F4").getValue() || "").trim();
    if (f4Val) prevSem = f4Val;
    var a3Val = String(sheet.getRange("A3").getValue() || "").trim();
    if (a3Val) prevSubtitle = a3Val;
    sheet.getRange("A1:J7").breakApart();
  }

  try {
    sheet.setTabColor("#059669");
    sheet.setHiddenGridlines(true);
  } catch (e) {}

  var widths = [45, 95, 100, 190, 105, 78, 78, 82, 85, 145];
  widths.forEach(function (w, i) {
    sheet.setColumnWidth(i + 1, w);
  });

  var siteTitle = readConfiguredSiteTitle_(ss);

  sheet.getRange("A1:J1").merge().setValue(siteTitle)
    .setFontFamily(FONT_FAMILY).setFontSize(11).setFontWeight("bold").setFontColor("#065f46")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  sheet.setRowHeight(1, 24);

  sheet.getRange("A2:J2").merge().setValue("BẢNG TỔNG HỢP ĐIỂM DANH & KẾT QUẢ HỌC GIÁO LÝ")
    .setFontFamily(FONT_FAMILY).setFontSize(16).setFontWeight("bold").setFontColor("#0f172a")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  sheet.setRowHeight(2, 34);

  sheet.getRange("A3:J3").merge().setValue(prevSubtitle)
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontStyle("italic").setFontColor("#334155")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  sheet.setRowHeight(3, 24);

  // Thanh lọc Lớp & Học kỳ
  sheet.getRange("A4:B4").merge().setValue("Lớp giáo lý:")
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontWeight("bold").setFontColor("#065f46")
    .setHorizontalAlignment("right").setVerticalAlignment("middle");
  sheet.getRange("C4").setValue(prevClass)
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontWeight("bold").setFontColor("#0f172a")
    .setBackground("#ecfdf5")
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false, "#10b981", SpreadsheetApp.BorderStyle.SOLID);

  sheet.getRange("D4:E4").merge().setValue("Học kỳ tính điểm:")
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontWeight("bold").setFontColor("#065f46")
    .setHorizontalAlignment("right").setVerticalAlignment("middle");
  sheet.getRange("F4").setValue(prevSem)
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontWeight("bold").setFontColor("#0f172a")
    .setBackground("#ecfdf5")
    .setHorizontalAlignment("center").setVerticalAlignment("middle")
    .setBorder(true, true, true, true, false, false, "#10b981", SpreadsheetApp.BorderStyle.SOLID);
  var semRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(["CẢ NĂM", "HK1", "HK2"], true)
    .setAllowInvalid(true)
    .build();
  sheet.getRange("F4").setDataValidation(semRule);

  sheet.getRange("G4:J4").merge().setValue("← Chọn Lớp & Học kỳ trước khi bấm Ctrl + P")
    .setFontFamily(FONT_FAMILY).setFontSize(9).setFontStyle("italic").setFontColor("#64748b")
    .setHorizontalAlignment("left").setVerticalAlignment("middle");
  sheet.setRowHeight(4, 28);

  sheet.getRange("A5:J5").merge()
    .setFormula('="Tổng sĩ số: " & COUNTA(B8:B500) & " thiếu nhi   |   Kỳ báo cáo: " & F4 & "   |   Ngày in: " & TEXT(TODAY(), "dd/MM/yyyy")')
    .setFontFamily(FONT_FAMILY).setFontSize(10).setFontWeight("bold").setFontColor("#0f172a")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  sheet.setRowHeight(5, 24);
  sheet.setRowHeight(6, 10);

  var headers = [
    "STT",
    "MÃ HV",
    "TÊN THÁNH",
    "HỌ VÀ TÊN",
    "LỚP",
    "CÓ MẶT",
    "CÓ PHÉP",
    "KHÔNG PHÉP",
    "ĐIỂM TB",
    "NHẬN XÉT",
  ];
  sheet.getRange(7, 1, 1, headers.length).setValues([headers])
    .setBackground("#065f46")
    .setFontColor("#ffffff")
    .setFontFamily(FONT_FAMILY)
    .setFontSize(10)
    .setFontWeight("bold")
    .setHorizontalAlignment("center")
    .setVerticalAlignment("middle")
    .setWrap(true)
    .setBorder(true, true, true, true, true, true, "#065f46", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sheet.setRowHeight(7, 34);
  sheet.setFrozenRows(7);

  sheet.getRange("A8:J500").clearContent().breakApart();
  sheet.getRange("A8").setFormula('=IF(B8="", "", SEQUENCE(COUNTA(B8:B500)))');
  sheet.getRange("B8").setFormula('=IFERROR(IF(C4="TẤT CẢ CÁC LỚP", CHOOSECOLS(FILTER(ThieuNhi!A2:G, ThieuNhi!A2:A<>""), 1, 2, 3, 6), CHOOSECOLS(FILTER(ThieuNhi!A2:G, ThieuNhi!A2:A<>"", ThieuNhi!F2:F=C4), 1, 2, 3, 6)), "")');
  sheet.getRange("F8").setFormula('=IF(B8="", "", MAP(B8:INDEX(B8:B500, COUNTA(B8:B500)), LAMBDA(m, COUNTIFS(DiemDanhGiaoLy!D$2:D, m, DiemDanhGiaoLy!G$2:G, "Có mặt"))))');
  sheet.getRange("G8").setFormula('=IF(B8="", "", MAP(B8:INDEX(B8:B500, COUNTA(B8:B500)), LAMBDA(m, COUNTIFS(DiemDanhGiaoLy!D$2:D, m, DiemDanhGiaoLy!G$2:G, "Có phép"))))');
  sheet.getRange("H8").setFormula('=IF(B8="", "", MAP(B8:INDEX(B8:B500, COUNTA(B8:B500)), LAMBDA(m, COUNTIFS(DiemDanhGiaoLy!D$2:D, m, DiemDanhGiaoLy!G$2:G, "Không phép"))))');
  sheet.getRange("I8").setFormula('=IF(B8="", "", MAP(B8:INDEX(B8:B500, COUNTA(B8:B500)), LAMBDA(m, IFERROR(ROUND(IF($F$4="CẢ NĂM", AVERAGEIF(DiemBaiHoc!C$2:C, m, DiemBaiHoc!F$2:F), AVERAGEIFS(DiemBaiHoc!F$2:F, DiemBaiHoc!C$2:C, m, DiemBaiHoc!I$2:I, $F$4)), 2), "—"))))');
}

/**
 * Cập nhật danh sách các Lớp hiện có vào menu xổ xuống (ô C4) của 2 trang Mẫu In
 */
function updatePrintDropdowns() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var stSheet = ss.getSheetByName("ThieuNhi");
  var classMap = {};
  if (stSheet && stSheet.getLastRow() > 1) {
    var rows = readRows(stSheet);
    rows.forEach(function (r) {
      var cls = String(r[5] || "").trim();
      if (cls) classMap[cls] = true;
    });
  }
  var classes = Object.keys(classMap).sort();
  var options = ["TẤT CẢ CÁC LỚP"].concat(classes).slice(0, 200);
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(options, true)
    .setAllowInvalid(true)
    .build();

  var s1 = ss.getSheetByName("In_DanhSachLop");
  if (s1) s1.getRange("C4").setDataValidation(rule);
  var s2 = ss.getSheetByName("In_BangTongHop");
  if (s2) s2.getRange("F4") && s2.getRange("C4").setDataValidation(rule);
}

/**
 * Kẻ khung viền vừa khít số dòng học viên hiện tại (không dư trang trống) & đặt khung chữ ký ngay cuối bảng
 */
function refreshPrintLayouts() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s1 = ss.getSheetByName("In_DanhSachLop");
  if (s1) adjustPrintSheetLayout_(s1, 9, "DanhSach");
  var s2 = ss.getSheetByName("In_BangTongHop");
  if (s2) adjustPrintSheetLayout_(s2, 10, "TongHop");
}

function adjustPrintSheetLayout_(sheet, totalCols, mode) {
  // Xóa chữ ký cũ từ dòng 9 trở xuống (không đụng dòng 8 chứa công thức gốc) để công thức tự bung không vướng #REF!
  var maxClearRows = Math.max(20, sheet.getMaxRows() - 8);
  var belowRange = sheet.getRange(9, 1, maxClearRows, totalCols);
  belowRange
    .breakApart()
    .clearContent()
    .setBackground("#ffffff")
    .setBorder(false, false, false, false, false, false);
  SpreadsheetApp.flush();

  // Đếm số dòng dữ liệu thực tế từ B8 trở xuống
  var colB = sheet.getRange(8, 2, 493, 1).getValues();
  var count = 0;
  for (var i = 0; i < colB.length; i++) {
    if (String(colB[i][0] || "").trim() !== "") {
      count = i + 1;
    }
  }
  var dataRows = Math.max(1, count);
  var tableRange = sheet.getRange(8, 1, dataRows, totalCols);

  tableRange
    .setFontFamily(FONT_FAMILY)
    .setFontSize(10)
    .setFontColor("#0f172a")
    .setFontWeight("normal")
    .setFontStyle("normal")
    .setVerticalAlignment("middle")
    .setWrap(true)
    .setBorder(true, true, true, true, true, true, "#64748b", SpreadsheetApp.BorderStyle.SOLID);

  var aligns =
    mode === "DanhSach"
      ? ["center", "center", "center", "left", "center", "center", "center", "center", "left"]
      : ["center", "center", "center", "left", "center", "center", "center", "center", "center", "left"];

  var bgMatrix = [];
  var alignMatrix = [];
  for (var r = 0; r < dataRows; r++) {
    var bg = r % 2 === 1 ? "#f8fafc" : "#ffffff";
    var bgRow = [];
    for (var c = 0; c < totalCols; c++) bgRow.push(bg);
    bgMatrix.push(bgRow);
    alignMatrix.push(aligns);
  }
  tableRange.setBackgrounds(bgMatrix);
  tableRange.setHorizontalAlignments(alignMatrix);

  // In đậm cột Mã HV, Họ Tên, Điểm TB
  sheet.getRange(8, 2, dataRows, 1).setFontWeight("bold");
  sheet.getRange(8, 4, dataRows, 1).setFontWeight("bold");
  if (mode === "TongHop") {
    sheet.getRange(8, 9, dataRows, 1).setFontWeight("bold");
  }
  if (dataRows <= 300) {
    sheet.setRowHeights(8, dataRows, 28);
  }

  // Đặt Khung Chữ Ký trang trọng ngay bên dưới dòng học viên cuối cùng
  var sigStartRow = 8 + dataRows + 2;
  var leftEndCol = Math.floor(totalCols / 2);
  var rightStartCol = leftEndCol + 1;
  var rightNumCols = totalCols - leftEndCol;

  sheet.getRange(sigStartRow, rightStartCol, 1, rightNumCols)
    .merge()
    .setValue("Ngày ...... tháng ...... năm 20......")
    .setFontFamily(FONT_FAMILY)
    .setFontSize(10)
    .setFontStyle("italic")
    .setFontColor("#334155")
    .setHorizontalAlignment("center");

  sheet.getRange(sigStartRow + 1, 1, 1, leftEndCol)
    .merge()
    .setValue("XÁC NHẬN CỦA BAN ĐIỀU HÀNH")
    .setFontFamily(FONT_FAMILY)
    .setFontSize(10)
    .setFontWeight("bold")
    .setFontColor("#0f172a")
    .setHorizontalAlignment("center");

  sheet.getRange(sigStartRow + 1, rightStartCol, 1, rightNumCols)
    .merge()
    .setValue("GIÁO LÝ VIÊN PHỤ TRÁCH")
    .setFontFamily(FONT_FAMILY)
    .setFontSize(10)
    .setFontWeight("bold")
    .setFontColor("#0f172a")
    .setHorizontalAlignment("center");

  sheet.getRange(sigStartRow + 2, 1, 1, leftEndCol)
    .merge()
    .setValue("(Ký và ghi rõ họ tên)")
    .setFontFamily(FONT_FAMILY)
    .setFontSize(9)
    .setFontStyle("italic")
    .setFontColor("#64748b")
    .setHorizontalAlignment("center");

  sheet.getRange(sigStartRow + 2, rightStartCol, 1, rightNumCols)
    .merge()
    .setValue("(Ký và ghi rõ họ tên)")
    .setFontFamily(FONT_FAMILY)
    .setFontSize(9)
    .setFontStyle("italic")
    .setFontColor("#64748b")
    .setHorizontalAlignment("center");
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
    sheet.appendRow(["TÊN CẤU HÌNH", "GIÁ TRỊ (JSON)"]);
    var headerRange = sheet.getRange(1, 1, 1, 2);
    headerRange.setBackground("#3730a3");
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
      if (action === "formatSheets") {
        var fmtRes = setupSheets();
        return jsonResponse({ ok: true, data: fmtRes });
      }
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
        sheet.getRange("B:D").setNumberFormat("@");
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
        styleDataSheetRows_(sheet, getSchemaByName_("DiemDanhGiaoLy"), sheet.getLastRow(), 1);
        return jsonResponse({ ok: true, data: r });
      }
      if (action === "addAttendanceBatch") {
        var batch = payload.records || [];
        if (batch.length > 0) {
          var bSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemDanhGiaoLy");
          bSheet.getRange("B:D").setNumberFormat("@");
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
          var startAttRow = bSheet.getLastRow() + 1;
          bSheet.getRange(startAttRow, 1, bRows.length, 8).setValues(bRows);
          styleDataSheetRows_(bSheet, getSchemaByName_("DiemDanhGiaoLy"), startAttRow, bRows.length);
        }
        return jsonResponse({ ok: true, data: { count: batch.length } });
      }
      if (action === "upsertAttendance") {
        var recUp = payload.record || {};
        var attSheetUp = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemDanhGiaoLy");
        attSheetUp.getRange("B:D").setNumberFormat("@");
        var tzUp = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || "Asia/Ho_Chi_Minh";
        var attRowsUp = readRows(attSheetUp);
        var targetDateUp = String(recUp.ngay || "").trim();
        var targetCodeUp = String(recUp.maThe || "").trim().toUpperCase();
        var foundAttIdx = -1;
        for (var ai = 0; ai < attRowsUp.length; ai++) {
          var rowDate = formatCellDate(attRowsUp[ai][1], tzUp);
          var rowCode = String(attRowsUp[ai][3] || "").trim().toUpperCase();
          if (rowDate === targetDateUp && rowCode === targetCodeUp) {
            foundAttIdx = ai;
            break;
          }
        }
        if (foundAttIdx >= 0) {
          var nextAttRow = [
            attRowsUp[foundAttIdx][0],
            sanitizeCell(targetDateUp),
            sanitizeCell(recUp.gio || formatCellTime(attRowsUp[foundAttIdx][2], tzUp)),
            sanitizeCell(recUp.maThe),
            sanitizeCell(recUp.hoTen),
            sanitizeCell(recUp.lop),
            sanitizeCell(recUp.trangThai),
            sanitizeCell(recUp.nguoiDiemDanh),
          ];
          attSheetUp.getRange(foundAttIdx + 2, 1, 1, 8).setValues([nextAttRow]);
          styleDataSheetRows_(attSheetUp, getSchemaByName_("DiemDanhGiaoLy"), foundAttIdx + 2, 1);
          recUp.id = String(nextAttRow[0]);
        } else {
          attSheetUp.appendRow([
            sanitizeCell(recUp.id),
            sanitizeCell(targetDateUp),
            sanitizeCell(recUp.gio),
            sanitizeCell(recUp.maThe),
            sanitizeCell(recUp.hoTen),
            sanitizeCell(recUp.lop),
            sanitizeCell(recUp.trangThai),
            sanitizeCell(recUp.nguoiDiemDanh),
          ]);
          styleDataSheetRows_(attSheetUp, getSchemaByName_("DiemDanhGiaoLy"), attSheetUp.getLastRow(), 1);
        }
        return jsonResponse({ ok: true, data: recUp });
      }
      if (action === "deleteAttendance") {
        var delAttCode = String(payload.maThe || "").trim().toUpperCase();
        var delAttDate = String(payload.ngay || "").trim();
        var attSheetDel = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemDanhGiaoLy");
        var tzDel = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || "Asia/Ho_Chi_Minh";
        var attRowsDel = readRows(attSheetDel);
        var attDeleted = false;
        for (var ad = attRowsDel.length - 1; ad >= 0; ad--) {
          var dRowDate = formatCellDate(attRowsDel[ad][1], tzDel);
          var dRowCode = String(attRowsDel[ad][3] || "").trim().toUpperCase();
          if (dRowDate === delAttDate && dRowCode === delAttCode) {
            attSheetDel.deleteRow(ad + 2);
            attDeleted = true;
          }
        }
        if (attDeleted && attSheetDel.getLastRow() > 1) {
          styleDataSheetRows_(attSheetDel, getSchemaByName_("DiemDanhGiaoLy"));
        }
        return jsonResponse({ ok: true, data: attDeleted });
      }
      if (action === "addScore") {
        var s = payload.record;
        var scoreSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemBaiHoc");
        scoreSheet.getRange("B:C").setNumberFormat("@");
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
        styleDataSheetRows_(scoreSheet, getSchemaByName_("DiemBaiHoc"), scoreSheet.getLastRow(), 1);
        return jsonResponse({ ok: true, data: s });
      }
      if (action === "addScoreBatch") {
        var scoreBatch = payload.records || [];
        if (scoreBatch.length > 0) {
          var sbSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemBaiHoc");
          sbSheet.getRange("B:C").setNumberFormat("@");
          var sbRows = scoreBatch.map(function (s) {
            return [
              sanitizeCell(s.id),
              sanitizeCell(s.ngay),
              sanitizeCell(s.maThe),
              sanitizeCell(s.hoTen),
              sanitizeCell(s.tenBaiHoc),
              Number(s.diem),
              sanitizeCell(s.ghiChu),
              sanitizeCell(s.nguoiNhap),
              sanitizeCell(s.hocKy || "HK1"),
            ];
          });
          var startScoreRow = sbSheet.getLastRow() + 1;
          sbSheet.getRange(startScoreRow, 1, sbRows.length, 9).setValues(sbRows);
          styleDataSheetRows_(sbSheet, getSchemaByName_("DiemBaiHoc"), startScoreRow, sbRows.length);
        }
        return jsonResponse({ ok: true, data: { count: scoreBatch.length } });
      }
      if (action === "updateScore") {
        var targetScoreId = String(payload.id || "").trim();
        var scoreUpd = payload.updates || {};
        var scSheetUpd = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemBaiHoc");
        var scRowsUpd = readRows(scSheetUpd);
        var updatedScore = null;
        for (var scIdx = 0; scIdx < scRowsUpd.length; scIdx++) {
          if (String(scRowsUpd[scIdx][0] || "").trim() === targetScoreId) {
            var nextTenBai = scoreUpd.tenBaiHoc !== undefined ? String(scoreUpd.tenBaiHoc).trim() : String(scRowsUpd[scIdx][4] || "").trim();
            var nextDiem = scoreUpd.diem !== undefined ? Number(scoreUpd.diem) : Number(scRowsUpd[scIdx][5] || 0);
            var nextGhiChu = scoreUpd.ghiChu !== undefined ? String(scoreUpd.ghiChu).trim() : String(scRowsUpd[scIdx][6] || "").trim();
            var nextHocKy = scoreUpd.hocKy === "HK2" ? "HK2" : scoreUpd.hocKy === "HK1" ? "HK1" : (String(scRowsUpd[scIdx][8] || "").trim() === "HK2" ? "HK2" : "HK1");
            var nextRowSc = [
              scRowsUpd[scIdx][0],
              scRowsUpd[scIdx][1],
              scRowsUpd[scIdx][2],
              scRowsUpd[scIdx][3],
              sanitizeCell(nextTenBai),
              nextDiem,
              sanitizeCell(nextGhiChu),
              scRowsUpd[scIdx][7],
              sanitizeCell(nextHocKy),
            ];
            scSheetUpd.getRange(scIdx + 2, 1, 1, 9).setValues([nextRowSc]);
            styleDataSheetRows_(scSheetUpd, getSchemaByName_("DiemBaiHoc"), scIdx + 2, 1);
            updatedScore = {
              id: String(nextRowSc[0]),
              ngay: formatCellDate(nextRowSc[1]),
              maThe: String(nextRowSc[2]),
              hoTen: String(nextRowSc[3]),
              tenBaiHoc: nextTenBai,
              diem: nextDiem,
              ghiChu: nextGhiChu,
              nguoiNhap: String(nextRowSc[7]),
              hocKy: nextHocKy,
            };
            break;
          }
        }
        return jsonResponse({ ok: true, data: updatedScore });
      }
      if (action === "deleteScore") {
        var delScoreId = String(payload.id || "").trim();
        var scSheetDel = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("DiemBaiHoc");
        var scRowsDel = readRows(scSheetDel);
        var scoreDeleted = false;
        for (var sdIdx = scRowsDel.length - 1; sdIdx >= 0; sdIdx--) {
          if (String(scRowsDel[sdIdx][0] || "").trim() === delScoreId) {
            scSheetDel.deleteRow(sdIdx + 2);
            scoreDeleted = true;
            break;
          }
        }
        if (scoreDeleted && scSheetDel.getLastRow() > 1) {
          styleDataSheetRows_(scSheetDel, getSchemaByName_("DiemBaiHoc"));
        }
        return jsonResponse({ ok: true, data: scoreDeleted });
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
        styleDataSheetRows_(admSheet, getSchemaByName_("Admin"), admSheet.getLastRow(), 1);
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
        stSheet.getRange("A:A").setNumberFormat("@");
        stSheet.getRange("D:D").setNumberFormat("@");
        stSheet.getRange("G:G").setNumberFormat("@");
        var mergedSt = Object.keys(stMap).map(function (k) { return stMap[k]; });
        if (mergedSt.length > 0) {
          stSheet.getRange(2, 1, mergedSt.length, 7).setValues(mergedSt);
          styleDataSheetRows_(stSheet, getSchemaByName_("ThieuNhi"), 2, mergedSt.length);
        }
        try {
          updatePrintDropdowns();
          refreshPrintLayouts();
        } catch (e) {}
        return jsonResponse({ ok: true, data: { count: list.length } });
      }
      if (action === "updateStudent") {
        var origCode = String(payload.originalMaThe || "").trim().toUpperCase();
        var stUpd = payload.student || {};
        var ssUpd = SpreadsheetApp.getActiveSpreadsheet();
        var stSheetUpd = ssUpd.getSheetByName("ThieuNhi");
        stSheetUpd.getRange("A:A").setNumberFormat("@");
        stSheetUpd.getRange("D:D").setNumberFormat("@");
        stSheetUpd.getRange("G:G").setNumberFormat("@");
        var stRowsUpd = readRows(stSheetUpd);
        var updatedSt = null;
        for (var uIdx = 0; uIdx < stRowsUpd.length; uIdx++) {
          if (String(stRowsUpd[uIdx][0] || "").trim().toUpperCase() === origCode) {
            var nextMaThe = String(stUpd.maThe || stRowsUpd[uIdx][0]).trim();
            var nextTenThanh = stUpd.tenThanh !== undefined ? String(stUpd.tenThanh).trim() : String(stRowsUpd[uIdx][1] || "").trim();
            var nextHoTen = String(stUpd.hoTen || stRowsUpd[uIdx][2]).trim();
            var nextLop = stUpd.lop !== undefined ? String(stUpd.lop).trim() : String(stRowsUpd[uIdx][5] || "").trim();
            var nextRow = [
              sanitizeCell(nextMaThe),
              sanitizeCell(nextTenThanh),
              sanitizeCell(nextHoTen),
              sanitizeCell(stUpd.ngaySinh !== undefined ? stUpd.ngaySinh : stRowsUpd[uIdx][3]),
              sanitizeCell(stUpd.gioiTinh !== undefined ? stUpd.gioiTinh : stRowsUpd[uIdx][4]),
              sanitizeCell(nextLop),
              sanitizeCell(stUpd.sdtPhuHuynh !== undefined ? stUpd.sdtPhuHuynh : stRowsUpd[uIdx][6]),
            ];
            stSheetUpd.getRange(uIdx + 2, 1, 1, 7).setValues([nextRow]);
            styleDataSheetRows_(stSheetUpd, getSchemaByName_("ThieuNhi"), uIdx + 2, 1);
            updatedSt = stUpd;

            // Đồng bộ mã thẻ / họ tên / lớp sang bảng điểm danh & bảng điểm bài học
            var fullDisplay = (nextTenThanh ? nextTenThanh + " " : "") + nextHoTen;
            var attSheetSync = ssUpd.getSheetByName("DiemDanhGiaoLy");
            var attRowsSync = readRows(attSheetSync);
            for (var aIdx = 0; aIdx < attRowsSync.length; aIdx++) {
              if (String(attRowsSync[aIdx][3] || "").trim().toUpperCase() === origCode) {
                attSheetSync.getRange(aIdx + 2, 4, 1, 3).setValues([[
                  sanitizeCell(nextMaThe),
                  sanitizeCell(fullDisplay),
                  sanitizeCell(nextLop),
                ]]);
              }
            }
            var scSheetSync = ssUpd.getSheetByName("DiemBaiHoc");
            var scRowsSync = readRows(scSheetSync);
            for (var sIdx = 0; sIdx < scRowsSync.length; sIdx++) {
              if (String(scRowsSync[sIdx][2] || "").trim().toUpperCase() === origCode) {
                scSheetSync.getRange(sIdx + 2, 3, 1, 2).setValues([[
                  sanitizeCell(nextMaThe),
                  sanitizeCell(fullDisplay),
                ]]);
              }
            }
            break;
          }
        }
        try {
          updatePrintDropdowns();
          refreshPrintLayouts();
        } catch (e) {}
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
        if (wasDeleted && stSheetDel.getLastRow() > 1) {
          styleDataSheetRows_(stSheetDel, getSchemaByName_("ThieuNhi"));
        }
        try {
          updatePrintDropdowns();
          refreshPrintLayouts();
        } catch (e) {}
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
  var tz = ss.getSpreadsheetTimeZone() || "Asia/Ho_Chi_Minh";

  var students = readRows(ss.getSheetByName("ThieuNhi")).map(function (r) {
    return {
      maThe: String(r[0] || "").trim(),
      tenThanh: String(r[1] || "").trim(),
      hoTen: String(r[2] || "").trim(),
      ngaySinh: formatCellBirthDate(r[3], tz),
      gioiTinh: String(r[4] || "").trim(),
      lop: String(r[5] || "").trim(),
      sdtPhuHuynh: formatPhoneCell(r[6]),
    };
  }).filter(function (s) { return s.maThe !== ""; });

  var catechismAttendance = readRows(ss.getSheetByName("DiemDanhGiaoLy")).map(function (r) {
    return {
      id: String(r[0] || ""),
      ngay: formatCellDate(r[1], tz),
      gio: formatCellTime(r[2], tz),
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
      ngay: formatCellDate(r[1], tz),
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

function formatCellDate(val, tz) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz || "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
  }
  return String(val || "").trim();
}

function formatCellBirthDate(val, tz) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz || "Asia/Ho_Chi_Minh", "dd/MM/yyyy");
  }
  return String(val || "").trim();
}

function formatCellTime(val, tz) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, tz || "Asia/Ho_Chi_Minh", "HH:mm:ss");
  }
  return String(val || "").trim();
}

function formatPhoneCell(val) {
  var s = String(val === undefined || val === null ? "" : val).trim();
  if (/^[1-9]\d{8}$/.test(s)) {
    return "0" + s;
  }
  return s;
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
