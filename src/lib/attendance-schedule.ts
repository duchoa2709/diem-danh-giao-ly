import fs from "fs/promises";
import path from "path";
import type { AttendanceScheduleConfig, HolidayEntry } from "@/types";
import { getVietnamDateString, readRemoteConfig, writeRemoteConfig } from "./db";
import { getDataFilePath } from "./data-dir";

function getSchedulePath(): string {
  return getDataFilePath("attendance-schedule.json");
}

export const WEEKDAY_LABELS: Record<number, string> = {
  1: "Thứ 2",
  2: "Thứ 3",
  3: "Thứ 4",
  4: "Thứ 5",
  5: "Thứ 6",
  6: "Thứ 7",
  0: "Chúa Nhật",
};

export function getDefaultAttendanceSchedule(): AttendanceScheduleConfig {
  return {
    // Mặc định 2 ngày học giáo lý: Thứ 4 (3) và Chúa Nhật (0)
    allowedWeekdays: [3, 0],
    holidays: [],
  };
}

let remoteScheduleCache: { data: AttendanceScheduleConfig; at: number } | null =
  null;

export async function readAttendanceSchedule(): Promise<AttendanceScheduleConfig> {
  // BUG-03: Ưu tiên đọc từ sheet CauHinh trên Google Sheets khi đã kết nối
  if (remoteScheduleCache && Date.now() - remoteScheduleCache.at < 15_000) {
    return remoteScheduleCache.data;
  }
  const remote = await readRemoteConfig<Partial<AttendanceScheduleConfig>>(
    "attendance_schedule"
  );
  if (remote && Array.isArray(remote.allowedWeekdays)) {
    const normalized: AttendanceScheduleConfig = {
      allowedWeekdays: remote.allowedWeekdays.filter(
        (d) => typeof d === "number" && d >= 0 && d <= 6
      ),
      holidays: Array.isArray(remote.holidays) ? remote.holidays : [],
    };
    remoteScheduleCache = { data: normalized, at: Date.now() };
    return normalized;
  }

  try {
    const raw = await fs.readFile(getSchedulePath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<AttendanceScheduleConfig>;
    return {
      allowedWeekdays: Array.isArray(parsed.allowedWeekdays)
        ? parsed.allowedWeekdays.filter(
            (d) => typeof d === "number" && d >= 0 && d <= 6
          )
        : [3, 0],
      holidays: Array.isArray(parsed.holidays) ? parsed.holidays : [],
    };
  } catch {
    const defaults = getDefaultAttendanceSchedule();
    try {
      await writeAttendanceSchedule(defaults);
    } catch {
      // ignore
    }
    return defaults;
  }
}

export async function writeAttendanceSchedule(
  config: AttendanceScheduleConfig
): Promise<void> {
  remoteScheduleCache = { data: config, at: Date.now() };
  const schedulePath = getSchedulePath();
  try {
    await fs.mkdir(path.dirname(schedulePath), { recursive: true });
    await fs.writeFile(schedulePath, JSON.stringify(config, null, 2), "utf8");
  } catch {
    // ignore read-only fs
  }
  await writeRemoteConfig("attendance_schedule", config);
}

export function getWeekdayOfDateString(yyyyMmDd: string): number {
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
}

export interface AttendanceGateStatus {
  allowed: boolean;
  today: string;
  todayWeekday: number;
  todayWeekdayLabel: string;
  allowedWeekdayLabels: string[];
  holiday: HolidayEntry | null;
  reason?: string;
}

/**
 * BUG-06: Kiểm tra lịch học & lịch nghỉ cho BẤT KỲ ngày nào (YYYY-MM-DD),
 * dùng chung cho cả điểm danh trực tiếp hôm nay lẫn đồng bộ hàng chờ offline quét từ ngày học trước.
 */
export async function getAttendanceGateForDate(
  dateStr: string
): Promise<AttendanceGateStatus> {
  const config = await readAttendanceSchedule();
  const targetWeekday = getWeekdayOfDateString(dateStr);
  const weekdayLabel = WEEKDAY_LABELS[targetWeekday] || "";
  const allowedWeekdayLabels = config.allowedWeekdays.map(
    (d) => WEEKDAY_LABELS[d] || ""
  );

  const holiday =
    config.holidays.find((h) => h.date.trim() === dateStr) || null;

  if (holiday) {
    return {
      allowed: false,
      today: dateStr,
      todayWeekday: targetWeekday,
      todayWeekdayLabel: weekdayLabel,
      allowedWeekdayLabels,
      holiday,
      reason: `Ngày ${weekdayLabel} (${dateStr}) có lịch nghỉ: ${
        holiday.reason || "Nghỉ học giáo lý"
      }.`,
    };
  }

  if (!config.allowedWeekdays.includes(targetWeekday)) {
    const daysText =
      allowedWeekdayLabels.length > 0
        ? allowedWeekdayLabels.join(" và ")
        : "chưa cấu hình";
    return {
      allowed: false,
      today: dateStr,
      todayWeekday: targetWeekday,
      todayWeekdayLabel: weekdayLabel,
      allowedWeekdayLabels,
      holiday: null,
      reason: `Tạm khóa điểm danh: ${weekdayLabel} (${dateStr}) không thuộc lịch học giáo lý (${daysText}).`,
    };
  }

  return {
    allowed: true,
    today: dateStr,
    todayWeekday: targetWeekday,
    todayWeekdayLabel: weekdayLabel,
    allowedWeekdayLabels,
    holiday: null,
  };
}

export async function getTodayAttendanceGate(): Promise<AttendanceGateStatus> {
  return await getAttendanceGateForDate(getVietnamDateString());
}
