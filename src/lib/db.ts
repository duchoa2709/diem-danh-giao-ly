import fs from "fs/promises";
import path from "path";
import { google } from "googleapis";
import { readSiteSettingsSync } from "./site-settings";
import { getDataFilePath } from "./data-dir";
import type {
  AdminUser,
  CatechismAttendance,
  DatabaseSnapshot,
  LessonScore,
  Student,
} from "@/types";

export type StorageMode = "google-apps-script" | "google-sheets-api" | "local-demo";

const LOCAL_DB_PATH = getDataFilePath("local-db.json");

function getConfiguredAppsScriptUrl(): string {
  const fromEnv = process.env.GOOGLE_APPS_SCRIPT_URL?.trim();
  if (fromEnv) return fromEnv;
  return readSiteSettingsSync().googleAppsScriptUrl.trim();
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
    admins: [
      {
        username: process.env.ADMIN_DEFAULT_USERNAME || "admin",
        password: process.env.ADMIN_DEFAULT_PASSWORD || "admin123",
        fullName: "Quản trị Giáo Lý",
        role: "admin",
      },
      {
        username: "glv1",
        password: "123456",
        fullName: "GLV Giuse Minh",
        role: "glv",
      },
    ],
  };
}

async function readLocalDb(): Promise<DatabaseSnapshot> {
  try {
    const raw = await fs.readFile(LOCAL_DB_PATH, "utf8");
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
  await fs.mkdir(path.dirname(LOCAL_DB_PATH), { recursive: true });
  await fs.writeFile(LOCAL_DB_PATH, JSON.stringify(db, null, 2), "utf8");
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

  if (admins.length === 0) {
    admins.push({
      username: process.env.ADMIN_DEFAULT_USERNAME || "admin",
      password: process.env.ADMIN_DEFAULT_PASSWORD || "admin123",
      fullName: "Quản trị Giáo Lý",
      role: "admin",
    });
  }

  return {
    students,
    catechismAttendance,
    lessonScores,
    admins,
  };
}

// ======================================================
// Google Apps Script Helper
// ======================================================
async function callAppsScript<T>(
  action: string,
  payload?: Record<string, unknown>
): Promise<T> {
  const url = getConfiguredAppsScriptUrl();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }),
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
// Public Unified Database API
// ======================================================
export async function getDatabase(): Promise<DatabaseSnapshot> {
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    return await callAppsScript<DatabaseSnapshot>("getAll");
  }
  if (mode === "google-sheets-api") {
    return await readGoogleSheetsApi();
  }
  return await readLocalDb();
}

export async function addCatechismAttendance(
  record: CatechismAttendance
): Promise<CatechismAttendance> {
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
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: [
          [
            record.id,
            record.ngay,
            record.gio,
            record.maThe,
            record.hoTen,
            record.lop,
            record.trangThai,
            record.nguoiDiemDanh,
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
  const mode = getStorageMode();
  if (mode === "google-apps-script") {
    try {
      await callAppsScript("addAttendanceBatch", { records });
      return records.length;
    } catch {
      // Fallback nếu người dùng chưa cập nhật Code.gs mới
      for (const r of records) {
        await callAppsScript("addAttendance", { record: r });
      }
      return records.length;
    }
  }
  if (mode === "google-sheets-api") {
    const sheets = getSheetsClient();
    await sheets.spreadsheets.values.append({
      spreadsheetId: process.env.GOOGLE_SHEET_ID!,
      range: "DiemDanhGiaoLy!A:H",
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: records.map((record) => [
          record.id,
          record.ngay,
          record.gio,
          record.maThe,
          record.hoTen,
          record.lop,
          record.trangThai,
          record.nguoiDiemDanh,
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

export async function addLessonScore(record: LessonScore): Promise<LessonScore> {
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
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: [
          [
            record.id,
            record.ngay,
            record.maThe,
            record.hoTen,
            record.tenBaiHoc,
            record.diem,
            record.ghiChu,
            record.nguoiNhap,
            record.hocKy || "HK1",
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

export async function addAdminUser(user: AdminUser): Promise<AdminUser> {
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
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: [[user.username, user.password, user.fullName, user.role]],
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
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values: db.admins.map((a) => [
          a.username,
          a.password,
          a.fullName,
          a.role,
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
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: filtered.map((a) => [
            a.username,
            a.password,
            a.fullName,
            a.role,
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
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: merged.map((s) => [
            s.maThe,
            s.tenThanh,
            s.hoTen,
            s.ngaySinh || "",
            s.gioiTinh || "",
            s.lop,
            s.sdtPhuHuynh,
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
