import fs from "fs/promises";
import path from "path";
import { getVietnamDateString, getVietnamTimeString } from "./db";
import { getDataFilePath } from "./data-dir";

function getAnalyticsPath(): string {
  return getDataFilePath("analytics.json");
}

export type AnalyticsEventType =
  | "parent_visit"
  | "admin_visit"
  | "qr_scan"
  | "mass_check";

export interface DailyStat {
  date: string; // YYYY-MM-DD
  visits: number;
  parentVisits: number;
  adminVisits: number;
  scans: number;
  massChecks: number;
}

export interface RecentVisitEvent {
  at: string; // YYYY-MM-DD HH:mm:ss
  type: AnalyticsEventType;
  device: "mobile" | "desktop";
}

export interface AnalyticsData {
  totalVisits: number;
  totalScans: number;
  totalMassChecks: number;
  mobileVisits: number;
  desktopVisits: number;
  daily: Record<string, DailyStat>;
  recentEvents: RecentVisitEvent[];
}

function createEmptyAnalytics(): AnalyticsData {
  return {
    totalVisits: 0,
    totalScans: 0,
    totalMassChecks: 0,
    mobileVisits: 0,
    desktopVisits: 0,
    daily: {},
    recentEvents: [],
  };
}

export async function readAnalytics(): Promise<AnalyticsData> {
  try {
    const raw = await fs.readFile(getAnalyticsPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<AnalyticsData>;
    return {
      totalVisits: Number(parsed.totalVisits || 0),
      totalScans: Number(parsed.totalScans || 0),
      totalMassChecks: Number(parsed.totalMassChecks || 0),
      mobileVisits: Number(parsed.mobileVisits || 0),
      desktopVisits: Number(parsed.desktopVisits || 0),
      daily: parsed.daily && typeof parsed.daily === "object" ? parsed.daily : {},
      recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents : [],
    };
  } catch {
    const empty = createEmptyAnalytics();
    try {
      await writeAnalytics(empty);
    } catch {
      // ignore
    }
    return empty;
  }
}

export async function writeAnalytics(data: AnalyticsData): Promise<void> {
  const analyticsPath = getAnalyticsPath();
  await fs.mkdir(path.dirname(analyticsPath), { recursive: true });
  await fs.writeFile(analyticsPath, JSON.stringify(data, null, 2), "utf8");
}

// BUG-19: Tuần tự hóa việc ghi file analytics để tránh tranh chấp (race condition) khi nhiều người truy cập cùng lúc
let analyticsWriteChain: Promise<void> = Promise.resolve();

export async function recordAnalyticsEvent(
  type: AnalyticsEventType,
  device: "mobile" | "desktop"
): Promise<void> {
  analyticsWriteChain = analyticsWriteChain
    .catch(() => {})
    .then(async () => {
      const data = await readAnalytics();
      const today = getVietnamDateString();
      const time = getVietnamTimeString();

      if (!data.daily[today]) {
        data.daily[today] = {
          date: today,
          visits: 0,
          parentVisits: 0,
          adminVisits: 0,
          scans: 0,
          massChecks: 0,
        };
      }

      const day = data.daily[today];
      if (type === "parent_visit" || type === "admin_visit") {
        data.totalVisits += 1;
        day.visits += 1;
        if (type === "parent_visit") day.parentVisits += 1;
        if (type === "admin_visit") day.adminVisits += 1;
        if (device === "mobile") data.mobileVisits += 1;
        else data.desktopVisits += 1;
      } else if (type === "qr_scan") {
        data.totalScans += 1;
        day.scans += 1;
      } else if (type === "mass_check") {
        data.totalMassChecks += 1;
        day.massChecks += 1;
      }

      data.recentEvents.unshift({
        at: `${today} ${time}`,
        type,
        device,
      });
      data.recentEvents = data.recentEvents.slice(0, 30);

      // Giữ tối đa 90 ngày gần nhất để file luôn nhẹ
      const sortedDates = Object.keys(data.daily).sort();
      if (sortedDates.length > 90) {
        const toRemove = sortedDates.slice(0, sortedDates.length - 90);
        for (const d of toRemove) {
          delete data.daily[d];
        }
      }

      await writeAnalytics(data);
    });
  await analyticsWriteChain;
}

export async function resetAnalytics(): Promise<AnalyticsData> {
  const empty = createEmptyAnalytics();
  await writeAnalytics(empty);
  return empty;
}

export function buildLast7Days(data: AnalyticsData): DailyStat[] {
  const todayStr = getVietnamDateString();
  const [y, m, d] = todayStr.split("-").map(Number);
  const todayUtc = new Date(Date.UTC(y, m - 1, d));

  const result: DailyStat[] = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(todayUtc.getTime() - i * 86400000);
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    const key = `${yyyy}-${mm}-${dd}`;
    result.push(
      data.daily[key] || {
        date: key,
        visits: 0,
        parentVisits: 0,
        adminVisits: 0,
        scans: 0,
        massChecks: 0,
      }
    );
  }
  return result;
}
