import fs from "fs/promises";
import path from "path";
import { google } from "googleapis";
import { readSiteSettingsSync } from "./site-settings";
import { getDataFilePath } from "./data-dir";
import { sanitizeSheetCell } from "./security";
import type {
  AdminUser,
  CatechismAttendance,
  DatabaseSnapshot,
  LessonScore,
  Student,
} from "@/types";

export type StorageMode = "google-apps-script" | "google-sheets-api" | "local-demo";

function getLocalDbPath(): string {
  return getDataFilePath("local-db.json");
}

// BUG-17: Cache đọc ngắn (8 giây) cho Google Sheets để tránh gọi getAll liên tục ở mỗi request
const DB_CACHE_TTL_MS = 8_000;
let cachedDb: { data: DatabaseSnapshot; at: number } | null = null;

export function invalidateDatabaseCache(): void {
  cachedDb = null;
}

export function getConfiguredAppsScriptUrl(): string {
  const fromEnv = process.env.GOOGLE_APPS_SCRIPT_URL?.trim();
  if (fromEnv) return fromEnv;
  return readSiteSettingsSync().googleAppsScriptUrl.trim();
}

export function getAppsScriptSecret(): string {
  return process.env.APPS_SCRIPT_SECRET?.trim() || "";
}

export function getStorageMode(): StorageMode {
  if (getConfiguredAppsScriptUrl()) {
    return "google-apps-script";
  }
  if (
    process.env.GOOGLE_SHEET_ID?.trim() &&
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
    process.env.GOOGLE_PRIVATE_KEY?.trim()
  ) {
    return "google-sheets-api";
  }
  return "local-demo";
}

export function getVietnamDateString(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function getVietnamTimeString(date = new Date()): string {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

function buildSeedData(): DatabaseSnapshot {
  const today = getVietnamDateString();
  const now = new Date();
  const twoDaysAgoDate = new Date(now.getTime() - 86400000 * 2);
  const twoDaysAgo = getVietnamDateString(twoDaysAgoDate);

  const isProd = Boolean(process.env.VERCEL || process.env.NODE_ENV === "production");
  const envAdminUser = process.env.ADMIN_DEFAULT_USERNAME?.trim();
  const envAdminPass = process.env.ADMIN_DEFAULT_PASSWORD?.trim();

  // BUG-11: Không tạo sẵn tài khoản yếu admin/admin123 hay glv1/123456 trên production
  const admins: AdminUser[] = [];
  if (envAdminUser && envAdminPass) {
    admins.push({
      username: envAdminUser,
      password: envAdminPass,
      fullName: "Quản trị Giáo Lý",
      role: "admin",
    });
  } else if (!isProd) {
    admins.push(
      {
        username: "admin",
        password: process.env.ADMIN_DEFAULT_PASSWORD || "admin123",
        fullName: "Quản trị Giáo Lý (Demo)",
        role: "admin",
      },
      {
        username: "glv1",
        password: "123456",
        fullName: "GLV Giuse Minh (Demo)",
        role: "glv",
      }
    );
  }

  return {
    students: [
      {
        maThe: "GL001",
        tenThanh: "Giuse",
        hoTen: "Nguyễn Văn An",
        ngaySinh: "15/05/2018",
        gioiTinh: "Nam",
        lop: "Thêm Sức 1",
        sdtPhuHuynh: "0901234567",
      },
      {
        maThe: "GL002",
        tenThanh: "Maria",
        hoTen: "Trần Thị Bình",
        ngaySinh: "20/08/2018",
        gioiTinh: "Nữ",
        lop: "Thêm Sức 1",
        sdtPhuHuynh: "0912345678",
      },
      {
        maThe: "GL003",
        tenThanh: "Phêrô",
        hoTen: "Lê Minh Cường",
        ngaySinh: "10/03/2019",
        gioiTinh: "Nam",
        lop: "Xưng Tội 2",
        sdtPhuHuynh: "0987654321",
      },
    ],
    catechismAttendance: [
      {
        id: "DD-1",
        ngay: today,
        gio: "07:15:00",
        maThe: "GL001",
        hoTen: "Nguyễn Văn An",
        lop: "Thêm Sức 1",
        trangThai: "Có mặt",
        nguoiDiemDanh: "GLV Minh",
      },
    ],
    lessonScores: [
      {
        id: "SC-1",
        ngay: twoDaysAgo,
        maThe: "GL001",
        hoTen: "Nguyễn Văn An",
        tenBaiHoc: "Bài 1: Thiên Chúa tạo dựng",
        hocKy: "HK1",
        diem: 9.5,
        ghiChu: "Thuộc bài tốt, hăng hái phát biểu",
        nguoiNhap: "GLV Minh",
      },
      {
        id: "SC-2",
        ngay: today,
        maThe: "GL001",
        hoTen: "Nguyễn Văn An",
        tenBaiHoc: "Bài 2: Bí tích Thánh Thể",
        hocKy: "HK1",
        diem: 8.5,
        ghiChu: "Chăm chú nghe giảng",
        nguoiNhap: "GLV Minh",
      },
      {
        id: "SC-3",
        ngay: twoDaysAgo,
        maThe: "GL002",
        hoTen: "Trần Thị Bình",
        tenBaiHoc: "Bài 1: Thiên Chúa tạo dựng",
        hocKy: "HK1",
        diem: 10,
        ghiChu: "Xuất sắc",
        nguoiNhap: "GLV Minh",
      },
    ],
    admins,
  };
}

async function readLocalDb(): Promise<DatabaseSnapshot> {
  try {
    const raw = await fs.readFile(getLocalDbPath(), "utf8");
    return JSON.parse(raw) as DatabaseSnapshot;
  } catch {
    const seed = buildSeedData();
    try {
      await writeLocalDb(seed);
    } catch {
      // ignore
    }
    return seed;
  }
}

async function writeLocalDb(db: DatabaseSnapshot): Promise<void> {
  const dbPath = getLocalDbPath();
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  await fs.writeFile(dbPath, JSON.stringify(db, null, 2), "utf8");
}

// ======================================================
// Google Sheets API Helper
// ======================================================
function getSheetsClient() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL!;
  const key = process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n");
  const auth = new google.auth.JWT({
    email,
    key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  return google.sheets({ version: "v4", auth });
}

async function readGoogleSheetsApi(): Promise<DatabaseSnapshot> {
  const sheets = getSheetsClient();
  const spreadsheetId = process.env.GOOGLE_SHEET_ID!;

  const ranges = [
    "ThieuNhi!A2:G",
    "DiemDanhGiaoLy!A2:H",
    "DiemBaiHoc!A2:I",
    "Admin!A2:D",
  ];

  const res = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges,
  });

  const valueRanges = res.data.valueRanges || [];
  const rows = (idx: number): string[][] =>
    ((valueRanges[idx]?.values as string[][]) || []).filter((r) => r.length > 0);

  const students: Student[] = rows(0).map((r) => ({
    maThe: (r[0] || "").trim(),
    tenThanh: (r[1] || "").trim(),
    hoTen: (r[2] || "").trim(),
    ngaySinh: (r[3] || "").trim(),
    gioiTinh: ((r[4] || "").trim() as Student["gioiTinh"]),
    lop: (r[5] || "").trim(),
    sdtPhuHuynh: (r[6] || "").trim(),
  }));

  const catechismAttendance: CatechismAttendance[] = rows(1).map((r) => ({
    id: (r[0] || "").trim(),
    ngay: (r[1] || "").trim(),
    gio: (r[2] || "").trim(),
    maThe: (r[3] || "").trim(),
    hoTen: (r[4] || "").trim(),
    lop: (r[5] || "").trim(),
    trangThai: ((r[6] || "Có mặt").trim() as CatechismAttendance["trangThai"]),
    nguoiDiemDanh: (r[7] || "").trim(),
  }));

  const lessonScores: LessonScore[] = rows(2).map((r) => ({
    id: (r[0] || "").trim(),
    ngay: (r[1] || "").trim(),
    maThe: (r[2] || "").trim(),
    hoTen: (r[3] || "").trim(),
    tenBaiHoc: (r[4] || "").trim(),
    diem: Number(r[5] || 0),
    ghiChu: (r[6] || "").trim(),
    nguoiNhap: (r[7] || "").trim(),
    hocKy: r[8]?.trim() === "HK2" ? "HK2" : "HK1",
  }));

  const admins: AdminUser[] = rows(3).map((r) => ({
    username: (r[0] || "").trim(),
    password: (r[1] || "").trim(),
    fullName: (r[2] || "").trim(),
    role: ((r[3] || "glv").trim() as AdminUser["role"]),
  }));

  return {
    students,
    catechismAttendance,
    lessonScores,
    admins,
  };
}

// ======================================================
// Google Apps Script Helper (BUG-02: gửi kèm APPS_SCRIPT_SECRET)
// ======================================================
export async function callAppsScript<T>(
  action: string,
  payload?: Record<string, unknown>
): Promise<T> {
  const url = getConfiguredAppsScriptUrl();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action,
      payload,
      secret: getAppsScriptSecret(),
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Google Apps Script trả về lỗi HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok: boolean; data?: T; error?: string };
  if (!data.ok) {
    throw new Error(data.error || "Google Apps Script lỗi không xác định");
  }
  return data.data as T;
}

// ======================================================
// BUG-03: Lưu & Đọc cấu hình bền vững qua sheet CauHinh (khi kết nối Google Sheets)
// ======================================================
export async function readRemoteConfig<T>(key: string): Promise<T | null> {
  const mode = getStorageMode();
  if (mode !== "google-apps-script") return null;
  try {
    const raw = await callAppsScript<string | null>("getConfig", { key });
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function writeRemoteConfig(
  key: string,
  value: unknown
): Promise<boolean> {
  const mode = getStorageMode();
  if (mode !== "google-apps-script") return false;
  try {
    await callAppsScript("setConfig", { key, value: JSON.stringify(value) });
    return true;
  } catch {
    return false;
  }
}

// ======================================================
// Public Unified Database API
// ======================================================
export async function getDatabase(forceFresh = false): Promise<DatabaseSnapshot> {
  const mode = getStorageMode();
  if (mode === "local-demo") {
    return await readLocalDb();
  }

  if (
    !forceFresh &&
    cachedDb &&
    Date.now() - cachedDb.at < DB_CACHE_TTL_MS
  ) {
    return cachedDb.data;
  }

  const data =
    mode === "google-apps-script"
      ? await callAppsScript<DatabaseSnapshot>("getAll")
      : await readGoogleSheetsApi();

  cachedDb = { data, at: Date.now() };
  return data;
}

export async function addCatechismAttendance(
  record: CatechismAttendance
): Promise<CatechismAttendance> {
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    await callAppsScript("addAttendance", { record });
    return record;
  }
  if (mode === "google-sheets-api") {
    const sheets = getSheetsClient();
    await sheets.spreadsheets.values.append({
      spreadsheetId: process.env.GOOGLE_SHEET_ID!,
      range: "DiemDanhGiaoLy!A:H",
      valueInputOption: "RAW",
      requestBody: {
        values: [
          [
            sanitizeSheetCell(record.id),
            sanitizeSheetCell(record.ngay),
            sanitizeSheetCell(record.gio),
            sanitizeSheetCell(record.maThe),
            sanitizeSheetCell(record.hoTen),
            sanitizeSheetCell(record.lop),
            sanitizeSheetCell(record.trangThai),
            sanitizeSheetCell(record.nguoiDiemDanh),
          ],
        ],
      },
    });
    return record;
  }
  const db = await readLocalDb();
  db.catechismAttendance.unshift(record);
  await writeLocalDb(db);
  return record;
}

export async function addCatechismAttendanceBatch(
  records: CatechismAttendance[]
): Promise<number> {
  if (records.length === 0) return 0;
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    try {
      await callAppsScript("addAttendanceBatch", { records });
      return records.length;
    } catch (err) {
      // BUG-16: Chỉ fallback sang ghi từng dòng khi lỗi do bản Code.gs cũ chưa có action addAttendanceBatch
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("Action không hợp lệ")) {
        for (const r of records) {
          await callAppsScript("addAttendance", { record: r });
        }
        return records.length;
      }
      throw err;
    }
  }
  if (mode === "google-sheets-api") {
    const sheets = getSheetsClient();
    await sheets.spreadsheets.values.append({
      spreadsheetId: process.env.GOOGLE_SHEET_ID!,
      range: "DiemDanhGiaoLy!A:H",
      valueInputOption: "RAW",
      requestBody: {
        values: records.map((record) => [
          sanitizeSheetCell(record.id),
          sanitizeSheetCell(record.ngay),
          sanitizeSheetCell(record.gio),
          sanitizeSheetCell(record.maThe),
          sanitizeSheetCell(record.hoTen),
          sanitizeSheetCell(record.lop),
          sanitizeSheetCell(record.trangThai),
          sanitizeSheetCell(record.nguoiDiemDanh),
        ]),
      },
    });
    return records.length;
  }
  const db = await readLocalDb();
  db.catechismAttendance = [...records, ...db.catechismAttendance];
  await writeLocalDb(db);
  return records.length;
}

export async function upsertCatechismAttendance(
  record: CatechismAttendance
): Promise<CatechismAttendance> {
  const codeUpper = record.maThe.trim().toUpperCase();
  const targetDate = record.ngay.trim();
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    return await callAppsScript<CatechismAttendance>("upsertAttendance", {
      record,
    });
  }
  if (mode === "google-sheets-api") {
    const db = await readGoogleSheetsApi();
    const idx = db.catechismAttendance.findIndex(
      (a) =>
        a.ngay.trim() === targetDate &&
        a.maThe.trim().toUpperCase() === codeUpper
    );
    const saved =
      idx >= 0 ? { ...record, id: db.catechismAttendance[idx].id } : record;
    if (idx >= 0) {
      db.catechismAttendance[idx] = saved;
    } else {
      db.catechismAttendance.unshift(saved);
    }
    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID!;
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: "DiemDanhGiaoLy!A2:H",
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "DiemDanhGiaoLy!A2:H",
      valueInputOption: "RAW",
      requestBody: {
        values: db.catechismAttendance.map((r) => [
          sanitizeSheetCell(r.id),
          sanitizeSheetCell(r.ngay),
          sanitizeSheetCell(r.gio),
          sanitizeSheetCell(r.maThe),
          sanitizeSheetCell(r.hoTen),
          sanitizeSheetCell(r.lop),
          sanitizeSheetCell(r.trangThai),
          sanitizeSheetCell(r.nguoiDiemDanh),
        ]),
      },
    });
    return saved;
  }

  const db = await readLocalDb();
  const idx = db.catechismAttendance.findIndex(
    (a) =>
      a.ngay.trim() === targetDate &&
      a.maThe.trim().toUpperCase() === codeUpper
  );
  const saved =
    idx >= 0 ? { ...record, id: db.catechismAttendance[idx].id } : record;
  if (idx >= 0) {
    db.catechismAttendance[idx] = saved;
  } else {
    db.catechismAttendance.unshift(saved);
  }
  await writeLocalDb(db);
  return saved;
}

export async function deleteCatechismAttendance(
  maThe: string,
  ngay: string
): Promise<boolean> {
  const codeUpper = maThe.trim().toUpperCase();
  const targetDate = ngay.trim();
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    return await callAppsScript<boolean>("deleteAttendance", {
      maThe: maThe.trim(),
      ngay: targetDate,
    });
  }
  if (mode === "google-sheets-api") {
    const db = await readGoogleSheetsApi();
    const filtered = db.catechismAttendance.filter(
      (a) =>
        !(
          a.ngay.trim() === targetDate &&
          a.maThe.trim().toUpperCase() === codeUpper
        )
    );
    if (filtered.length === db.catechismAttendance.length) return false;
    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID!;
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: "DiemDanhGiaoLy!A2:H",
    });
    if (filtered.length > 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: "DiemDanhGiaoLy!A2:H",
        valueInputOption: "RAW",
        requestBody: {
          values: filtered.map((r) => [
            sanitizeSheetCell(r.id),
            sanitizeSheetCell(r.ngay),
            sanitizeSheetCell(r.gio),
            sanitizeSheetCell(r.maThe),
            sanitizeSheetCell(r.hoTen),
            sanitizeSheetCell(r.lop),
            sanitizeSheetCell(r.trangThai),
            sanitizeSheetCell(r.nguoiDiemDanh),
          ]),
        },
      });
    }
    return true;
  }

  const db = await readLocalDb();
  const before = db.catechismAttendance.length;
  db.catechismAttendance = db.catechismAttendance.filter(
    (a) =>
      !(
        a.ngay.trim() === targetDate &&
        a.maThe.trim().toUpperCase() === codeUpper
      )
  );
  if (db.catechismAttendance.length === before) return false;
  await writeLocalDb(db);
  return true;
}

export async function addLessonScore(record: LessonScore): Promise<LessonScore> {
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    await callAppsScript("addScore", { record });
    return record;
  }
  if (mode === "google-sheets-api") {
    const sheets = getSheetsClient();
    await sheets.spreadsheets.values.append({
      spreadsheetId: process.env.GOOGLE_SHEET_ID!,
      range: "DiemBaiHoc!A:I",
      valueInputOption: "RAW",
      requestBody: {
        values: [
          [
            sanitizeSheetCell(record.id),
            sanitizeSheetCell(record.ngay),
            sanitizeSheetCell(record.maThe),
            sanitizeSheetCell(record.hoTen),
            sanitizeSheetCell(record.tenBaiHoc),
            record.diem,
            sanitizeSheetCell(record.ghiChu),
            sanitizeSheetCell(record.nguoiNhap),
            sanitizeSheetCell(record.hocKy || "HK1"),
          ],
        ],
      },
    });
    return record;
  }
  const db = await readLocalDb();
  db.lessonScores.unshift(record);
  await writeLocalDb(db);
  return record;
}

export async function addLessonScoreBatch(
  records: LessonScore[]
): Promise<number> {
  if (records.length === 0) return 0;
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    try {
      await callAppsScript("addScoreBatch", { records });
      return records.length;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("Action không hợp lệ")) {
        for (const r of records) {
          await callAppsScript("addScore", { record: r });
        }
        return records.length;
      }
      throw err;
    }
  }
  if (mode === "google-sheets-api") {
    const sheets = getSheetsClient();
    await sheets.spreadsheets.values.append({
      spreadsheetId: process.env.GOOGLE_SHEET_ID!,
      range: "DiemBaiHoc!A:I",
      valueInputOption: "RAW",
      requestBody: {
        values: records.map((record) => [
          sanitizeSheetCell(record.id),
          sanitizeSheetCell(record.ngay),
          sanitizeSheetCell(record.maThe),
          sanitizeSheetCell(record.hoTen),
          sanitizeSheetCell(record.tenBaiHoc),
          record.diem,
          sanitizeSheetCell(record.ghiChu),
          sanitizeSheetCell(record.nguoiNhap),
          sanitizeSheetCell(record.hocKy || "HK1"),
        ]),
      },
    });
    return records.length;
  }
  const db = await readLocalDb();
  db.lessonScores = [...records, ...db.lessonScores];
  await writeLocalDb(db);
  return records.length;
}

export async function updateLessonScore(
  id: string,
  updates: {
    tenBaiHoc?: string;
    hocKy?: LessonScore["hocKy"];
    diem?: number;
    ghiChu?: string;
  }
): Promise<LessonScore | null> {
  const targetId = id.trim();
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    return await callAppsScript<LessonScore | null>("updateScore", {
      id: targetId,
      updates,
    });
  }
  if (mode === "google-sheets-api") {
    const db = await readGoogleSheetsApi();
    const idx = db.lessonScores.findIndex((s) => s.id.trim() === targetId);
    if (idx === -1) return null;
    const prev = db.lessonScores[idx];
    const next: LessonScore = {
      ...prev,
      tenBaiHoc:
        updates.tenBaiHoc !== undefined ? updates.tenBaiHoc.trim() : prev.tenBaiHoc,
      hocKy: updates.hocKy || prev.hocKy || "HK1",
      diem: updates.diem !== undefined ? updates.diem : prev.diem,
      ghiChu: updates.ghiChu !== undefined ? updates.ghiChu.trim() : prev.ghiChu,
    };
    db.lessonScores[idx] = next;
    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID!;
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: "DiemBaiHoc!A2:I",
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "DiemBaiHoc!A2:I",
      valueInputOption: "RAW",
      requestBody: {
        values: db.lessonScores.map((r) => [
          sanitizeSheetCell(r.id),
          sanitizeSheetCell(r.ngay),
          sanitizeSheetCell(r.maThe),
          sanitizeSheetCell(r.hoTen),
          sanitizeSheetCell(r.tenBaiHoc),
          r.diem,
          sanitizeSheetCell(r.ghiChu),
          sanitizeSheetCell(r.nguoiNhap),
          sanitizeSheetCell(r.hocKy || "HK1"),
        ]),
      },
    });
    return next;
  }

  const db = await readLocalDb();
  const idx = db.lessonScores.findIndex((s) => s.id.trim() === targetId);
  if (idx === -1) return null;
  const prev = db.lessonScores[idx];
  const next: LessonScore = {
    ...prev,
    tenBaiHoc:
      updates.tenBaiHoc !== undefined ? updates.tenBaiHoc.trim() : prev.tenBaiHoc,
    hocKy: updates.hocKy || prev.hocKy || "HK1",
    diem: updates.diem !== undefined ? updates.diem : prev.diem,
    ghiChu: updates.ghiChu !== undefined ? updates.ghiChu.trim() : prev.ghiChu,
  };
  db.lessonScores[idx] = next;
  await writeLocalDb(db);
  return next;
}

export async function deleteLessonScore(id: string): Promise<boolean> {
  const targetId = id.trim();
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    return await callAppsScript<boolean>("deleteScore", { id: targetId });
  }
  if (mode === "google-sheets-api") {
    const db = await readGoogleSheetsApi();
    const filtered = db.lessonScores.filter((s) => s.id.trim() !== targetId);
    if (filtered.length === db.lessonScores.length) return false;
    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID!;
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: "DiemBaiHoc!A2:I",
    });
    if (filtered.length > 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: "DiemBaiHoc!A2:I",
        valueInputOption: "RAW",
        requestBody: {
          values: filtered.map((r) => [
            sanitizeSheetCell(r.id),
            sanitizeSheetCell(r.ngay),
            sanitizeSheetCell(r.maThe),
            sanitizeSheetCell(r.hoTen),
            sanitizeSheetCell(r.tenBaiHoc),
            r.diem,
            sanitizeSheetCell(r.ghiChu),
            sanitizeSheetCell(r.nguoiNhap),
            sanitizeSheetCell(r.hocKy || "HK1"),
          ]),
        },
      });
    }
    return true;
  }

  const db = await readLocalDb();
  const before = db.lessonScores.length;
  db.lessonScores = db.lessonScores.filter((s) => s.id.trim() !== targetId);
  if (db.lessonScores.length === before) return false;
  await writeLocalDb(db);
  return true;
}

export async function addAdminUser(user: AdminUser): Promise<AdminUser> {
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    await callAppsScript("addAdmin", { user });
    return user;
  }
  if (mode === "google-sheets-api") {
    const sheets = getSheetsClient();
    await sheets.spreadsheets.values.append({
      spreadsheetId: process.env.GOOGLE_SHEET_ID!,
      range: "Admin!A:D",
      valueInputOption: "RAW",
      requestBody: {
        values: [
          [
            sanitizeSheetCell(user.username),
            user.password,
            sanitizeSheetCell(user.fullName),
            sanitizeSheetCell(user.role),
          ],
        ],
      },
    });
    return user;
  }
  const db = await readLocalDb();
  db.admins.push(user);
  await writeLocalDb(db);
  return user;
}

export async function updateAdminUser(
  username: string,
  updates: { fullName?: string; password?: string; role?: AdminUser["role"] }
): Promise<AdminUser | null> {
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    return await callAppsScript<AdminUser | null>("updateAdmin", {
      username,
      updates,
    });
  }
  if (mode === "google-sheets-api") {
    const db = await readGoogleSheetsApi();
    const idx = db.admins.findIndex(
      (a) => a.username.toLowerCase() === username.toLowerCase()
    );
    if (idx === -1) return null;
    const updated: AdminUser = {
      ...db.admins[idx],
      fullName: updates.fullName?.trim() || db.admins[idx].fullName,
      password: updates.password?.trim() || db.admins[idx].password,
      role: updates.role || db.admins[idx].role,
    };
    db.admins[idx] = updated;
    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID!;
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: "Admin!A2:D",
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "Admin!A2:D",
      valueInputOption: "RAW",
      requestBody: {
        values: db.admins.map((a) => [
          sanitizeSheetCell(a.username),
          a.password,
          sanitizeSheetCell(a.fullName),
          sanitizeSheetCell(a.role),
        ]),
      },
    });
    return updated;
  }
  const db = await readLocalDb();
  const idx = db.admins.findIndex(
    (a) => a.username.toLowerCase() === username.toLowerCase()
  );
  if (idx === -1) return null;
  const updated: AdminUser = {
    ...db.admins[idx],
    fullName: updates.fullName?.trim() || db.admins[idx].fullName,
    password: updates.password?.trim() || db.admins[idx].password,
    role: updates.role || db.admins[idx].role,
  };
  db.admins[idx] = updated;
  await writeLocalDb(db);
  return updated;
}

export async function deleteAdminUser(username: string): Promise<boolean> {
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    await callAppsScript("deleteAdmin", { username });
    return true;
  }
  if (mode === "google-sheets-api") {
    const db = await readGoogleSheetsApi();
    const filtered = db.admins.filter(
      (a) => a.username.toLowerCase() !== username.toLowerCase()
    );
    if (filtered.length === db.admins.length) return false;
    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID!;
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: "Admin!A2:D",
    });
    if (filtered.length > 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: "Admin!A2:D",
        valueInputOption: "RAW",
        requestBody: {
          values: filtered.map((a) => [
            sanitizeSheetCell(a.username),
            a.password,
            sanitizeSheetCell(a.fullName),
            sanitizeSheetCell(a.role),
          ]),
        },
      });
    }
    return true;
  }
  const db = await readLocalDb();
  const before = db.admins.length;
  db.admins = db.admins.filter(
    (a) => a.username.toLowerCase() !== username.toLowerCase()
  );
  if (db.admins.length === before) return false;
  await writeLocalDb(db);
  return true;
}

export async function upsertStudents(students: Student[]): Promise<number> {
  const cleaned = students
    .map((s) => ({
      maThe: s.maThe.trim(),
      tenThanh: (s.tenThanh || "").trim(),
      hoTen: s.hoTen.trim(),
      ngaySinh: (s.ngaySinh || "").trim(),
      gioiTinh: (s.gioiTinh || "") as Student["gioiTinh"],
      lop: (s.lop || "").trim(),
      sdtPhuHuynh: (s.sdtPhuHuynh || "").trim(),
    }))
    .filter((s) => s.maThe && s.hoTen);

  if (cleaned.length === 0) return 0;
  invalidateDatabaseCache();

  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    await callAppsScript("upsertStudents", { students: cleaned });
    return cleaned.length;
  }
  if (mode === "google-sheets-api") {
    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID!;
    const existing = await readGoogleSheetsApi();
    const map = new Map<string, Student>();
    for (const s of existing.students) {
      map.set(s.maThe.toUpperCase(), s);
    }
    for (const s of cleaned) {
      const prev = map.get(s.maThe.toUpperCase());
      map.set(s.maThe.toUpperCase(), {
        ...prev,
        ...s,
        sdtPhuHuynh: s.sdtPhuHuynh || prev?.sdtPhuHuynh || "",
      });
    }
    const merged = Array.from(map.values());
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: "ThieuNhi!A2:G",
    });
    if (merged.length > 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: "ThieuNhi!A2:G",
        valueInputOption: "RAW",
        requestBody: {
          values: merged.map((s) => [
            sanitizeSheetCell(s.maThe),
            sanitizeSheetCell(s.tenThanh),
            sanitizeSheetCell(s.hoTen),
            sanitizeSheetCell(s.ngaySinh || ""),
            sanitizeSheetCell(s.gioiTinh || ""),
            sanitizeSheetCell(s.lop),
            sanitizeSheetCell(s.sdtPhuHuynh),
          ]),
        },
      });
    }
    return cleaned.length;
  }

  const db = await readLocalDb();
  const map = new Map<string, Student>();
  for (const s of db.students) {
    map.set(s.maThe.toUpperCase(), s);
  }
  for (const s of cleaned) {
    const prev = map.get(s.maThe.toUpperCase());
    map.set(s.maThe.toUpperCase(), {
      ...prev,
      ...s,
      sdtPhuHuynh: s.sdtPhuHuynh || prev?.sdtPhuHuynh || "",
    });
  }
  db.students = Array.from(map.values());
  await writeLocalDb(db);
  return cleaned.length;
}

export async function updateStudentRecord(
  originalMaThe: string,
  student: Student
): Promise<Student | null> {
  const origUpper = originalMaThe.trim().toUpperCase();
  const cleaned: Student = {
    maThe: student.maThe.trim(),
    tenThanh: (student.tenThanh || "").trim(),
    hoTen: student.hoTen.trim(),
    ngaySinh: (student.ngaySinh || "").trim(),
    gioiTinh: (student.gioiTinh || "") as Student["gioiTinh"],
    lop: (student.lop || "").trim(),
    sdtPhuHuynh: (student.sdtPhuHuynh || "").trim(),
  };

  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    return await callAppsScript<Student | null>("updateStudent", {
      originalMaThe,
      student: cleaned,
    });
  }
  if (mode === "google-sheets-api") {
    const db = await readGoogleSheetsApi();
    const idx = db.students.findIndex(
      (s) => s.maThe.trim().toUpperCase() === origUpper
    );
    if (idx === -1) return null;
    db.students[idx] = cleaned;
    const fullDisplay = `${cleaned.tenThanh ? `${cleaned.tenThanh} ` : ""}${cleaned.hoTen}`;
    let attChanged = false;
    db.catechismAttendance = db.catechismAttendance.map((a) => {
      if (a.maThe.trim().toUpperCase() !== origUpper) return a;
      attChanged = true;
      return { ...a, maThe: cleaned.maThe, hoTen: fullDisplay, lop: cleaned.lop };
    });
    let scoreChanged = false;
    db.lessonScores = db.lessonScores.map((sc) => {
      if (sc.maThe.trim().toUpperCase() !== origUpper) return sc;
      scoreChanged = true;
      return { ...sc, maThe: cleaned.maThe, hoTen: fullDisplay };
    });

    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID!;
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: "ThieuNhi!A2:G",
    });
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: "ThieuNhi!A2:G",
      valueInputOption: "RAW",
      requestBody: {
        values: db.students.map((s) => [
          sanitizeSheetCell(s.maThe),
          sanitizeSheetCell(s.tenThanh),
          sanitizeSheetCell(s.hoTen),
          sanitizeSheetCell(s.ngaySinh || ""),
          sanitizeSheetCell(s.gioiTinh || ""),
          sanitizeSheetCell(s.lop),
          sanitizeSheetCell(s.sdtPhuHuynh),
        ]),
      },
    });
    if (attChanged) {
      await sheets.spreadsheets.values.clear({
        spreadsheetId,
        range: "DiemDanhGiaoLy!A2:H",
      });
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: "DiemDanhGiaoLy!A2:H",
        valueInputOption: "RAW",
        requestBody: {
          values: db.catechismAttendance.map((r) => [
            sanitizeSheetCell(r.id),
            sanitizeSheetCell(r.ngay),
            sanitizeSheetCell(r.gio),
            sanitizeSheetCell(r.maThe),
            sanitizeSheetCell(r.hoTen),
            sanitizeSheetCell(r.lop),
            sanitizeSheetCell(r.trangThai),
            sanitizeSheetCell(r.nguoiDiemDanh),
          ]),
        },
      });
    }
    if (scoreChanged) {
      await sheets.spreadsheets.values.clear({
        spreadsheetId,
        range: "DiemBaiHoc!A2:I",
      });
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: "DiemBaiHoc!A2:I",
        valueInputOption: "RAW",
        requestBody: {
          values: db.lessonScores.map((r) => [
            sanitizeSheetCell(r.id),
            sanitizeSheetCell(r.ngay),
            sanitizeSheetCell(r.maThe),
            sanitizeSheetCell(r.hoTen),
            sanitizeSheetCell(r.tenBaiHoc),
            r.diem,
            sanitizeSheetCell(r.ghiChu),
            sanitizeSheetCell(r.nguoiNhap),
            sanitizeSheetCell(r.hocKy || "HK1"),
          ]),
        },
      });
    }
    return cleaned;
  }

  const db = await readLocalDb();
  const idx = db.students.findIndex(
    (s) => s.maThe.trim().toUpperCase() === origUpper
  );
  if (idx === -1) return null;
  db.students[idx] = cleaned;
  const fullDisplay = `${cleaned.tenThanh ? `${cleaned.tenThanh} ` : ""}${cleaned.hoTen}`;
  db.catechismAttendance = db.catechismAttendance.map((a) =>
    a.maThe.trim().toUpperCase() === origUpper
      ? { ...a, maThe: cleaned.maThe, hoTen: fullDisplay, lop: cleaned.lop }
      : a
  );
  db.lessonScores = db.lessonScores.map((sc) =>
    sc.maThe.trim().toUpperCase() === origUpper
      ? { ...sc, maThe: cleaned.maThe, hoTen: fullDisplay }
      : sc
  );
  await writeLocalDb(db);
  return cleaned;
}

export async function deleteStudentRecord(maThe: string): Promise<boolean> {
  const targetUpper = maThe.trim().toUpperCase();
  invalidateDatabaseCache();
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    return await callAppsScript<boolean>("deleteStudent", { maThe });
  }
  if (mode === "google-sheets-api") {
    const db = await readGoogleSheetsApi();
    const filtered = db.students.filter(
      (s) => s.maThe.trim().toUpperCase() !== targetUpper
    );
    if (filtered.length === db.students.length) return false;
    const sheets = getSheetsClient();
    const spreadsheetId = process.env.GOOGLE_SHEET_ID!;
    await sheets.spreadsheets.values.clear({
      spreadsheetId,
      range: "ThieuNhi!A2:G",
    });
    if (filtered.length > 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: "ThieuNhi!A2:G",
        valueInputOption: "RAW",
        requestBody: {
          values: filtered.map((s) => [
            sanitizeSheetCell(s.maThe),
            sanitizeSheetCell(s.tenThanh),
            sanitizeSheetCell(s.hoTen),
            sanitizeSheetCell(s.ngaySinh || ""),
            sanitizeSheetCell(s.gioiTinh || ""),
            sanitizeSheetCell(s.lop),
            sanitizeSheetCell(s.sdtPhuHuynh),
          ]),
        },
      });
    }
    return true;
  }

  const db = await readLocalDb();
  const before = db.students.length;
  db.students = db.students.filter(
    (s) => s.maThe.trim().toUpperCase() !== targetUpper
  );
  if (db.students.length === before) return false;
  await writeLocalDb(db);
  return true;
}
