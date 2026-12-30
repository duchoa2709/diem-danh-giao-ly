import fs from "fs/promises";
import path from "path";
import type { LessonItem } from "@/types";
import { getDataFilePath } from "./data-dir";

const LESSONS_PATH = getDataFilePath("lessons-config.json");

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

export async function readLessons(): Promise<LessonItem[]> {
  try {
    const raw = await fs.readFile(LESSONS_PATH, "utf8");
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
  await fs.mkdir(path.dirname(LESSONS_PATH), { recursive: true });
  await fs.writeFile(LESSONS_PATH, JSON.stringify(lessons, null, 2), "utf8");
}
