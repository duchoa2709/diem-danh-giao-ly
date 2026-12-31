import fs from "fs/promises";
import path from "path";
import type { LessonItem } from "@/types";
import { getDataFilePath } from "./data-dir";
import { readRemoteConfig, writeRemoteConfig } from "./db";

function getLessonsPath(): string {
  return getDataFilePath("lessons-config.json");
}

export function getDefaultLessons(): LessonItem[] {
  return [
    { id: "LS-1", tenBaiHoc: "Bài 1: Thiên Chúa tạo dựng", hocKy: "HK1" },
    { id: "LS-2", tenBaiHoc: "Bài 2: Bí tích Thánh Thể", hocKy: "HK1" },
    { id: "LS-3", tenBaiHoc: "Kiểm tra giữa Học kì 1", hocKy: "HK1" },
    { id: "LS-4", tenBaiHoc: "Kiểm tra cuối Học kì 1", hocKy: "HK1" },
    { id: "LS-5", tenBaiHoc: "Bài 3: Mười Điều Răn", hocKy: "HK2" },
    { id: "LS-6", tenBaiHoc: "Kiểm tra giữa Học kì 2", hocKy: "HK2" },
    { id: "LS-7", tenBaiHoc: "Kiểm tra cuối Học kì 2", hocKy: "HK2" },
  ];
}

let remoteLessonsCache: { data: LessonItem[]; at: number } | null = null;

export async function readLessons(): Promise<LessonItem[]> {
  // BUG-03: Ưu tiên đọc từ sheet CauHinh trên Google Sheets
  if (remoteLessonsCache && Date.now() - remoteLessonsCache.at < 15_000) {
    return remoteLessonsCache.data;
  }
  const remote = await readRemoteConfig<LessonItem[]>("lessons");
  if (Array.isArray(remote)) {
    remoteLessonsCache = { data: remote, at: Date.now() };
    return remote;
  }

  try {
    const raw = await fs.readFile(getLessonsPath(), "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as LessonItem[];
    }
    const defaults = getDefaultLessons();
    try {
      await writeLessons(defaults);
    } catch {
      // ignore
    }
    return defaults;
  } catch {
    const defaults = getDefaultLessons();
    try {
      await writeLessons(defaults);
    } catch {
      // ignore
    }
    return defaults;
  }
}

export async function writeLessons(lessons: LessonItem[]): Promise<void> {
  remoteLessonsCache = { data: lessons, at: Date.now() };
  const lessonsPath = getLessonsPath();
  try {
    await fs.mkdir(path.dirname(lessonsPath), { recursive: true });
    await fs.writeFile(lessonsPath, JSON.stringify(lessons, null, 2), "utf8");
  } catch {
    // ignore read-only fs
  }
  await writeRemoteConfig("lessons", lessons);
}
