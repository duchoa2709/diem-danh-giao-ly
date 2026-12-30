import fs from "fs/promises";
import path from "path";
import type { AttendanceScheduleConfig, HolidayEntry } from "@/types";
import { getVietnamDateString } from "./db";
import { getDataFilePath } from "./data-dir";

const SCHEDULE_PATH = getDataFilePath("attendance-schedule.json");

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

export async function readAttendanceSchedule(): Promise<AttendanceScheduleConfig> {
  try {
    const raw = await fs.readFile(SCHEDULE_PATH, "utf8");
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
  await fs.mkdir(path.dirname(SCHEDULE_PATH), { recursive: true });
  await fs.writeFile(SCHEDULE_PATH, JSON.stringify(config, null, 2), "utf8");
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

export async function getTodayAttendanceGate(): Promise<AttendanceGateStatus> {
  const config = await readAttendanceSchedule();
  const today = getVietnamDateString();
  const todayWeekday = getWeekdayOfDateString(today);
  const todayWeekdayLabel = WEEKDAY_LABELS[todayWeekday] || "";
  const allowedWeekdayLabels = config.allowedWeekdays.map(
    (d) => WEEKDAY_LABELS[d] || ""
  );

  const holiday =
    config.holidays.find((h) => h.date.trim() === today) || null;

  if (holiday) {
    return {
      allowed: false,
      today,
      todayWeekday,
      todayWeekdayLabel,
      allowedWeekdayLabels,
      holiday,
      reason: `Hôm nay (${todayWeekdayLabel}, ${today}) có lịch nghỉ: ${
        holiday.reason || "Nghỉ học giáo lý"
      }.`,
    };
  }

  if (!config.allowedWeekdays.includes(todayWeekday)) {
    const daysText =
      allowedWeekdayLabels.length > 0
        ? allowedWeekdayLabels.join(" và ")
        : "chưa cấu hình";
    return {
      allowed: false,
      today,
      todayWeekday,
      todayWeekdayLabel,
      allowedWeekdayLabels,
      holiday: null,
      reason: `Tạm khóa điểm danh: Hôm nay là ${todayWeekdayLabel}, không thuộc lịch học giáo lý (${daysText}).`,
    };
  }

  return {
    allowed: true,
    today,
    todayWeekday,
    todayWeekdayLabel,
    allowedWeekdayLabels,
    holiday: null,
  };
}
