import os from "os";
import path from "path";

/**
 * Trên Vercel Serverless, thư mục project (/var/task) là chỉ đọc (read-only),
 * nên tự động chuyển sang os.tmpdir() (/tmp) để tránh lỗi EROFS.
 * Khi chạy local trên máy tính vẫn lưu trong thư mục ./data.
 */
export function getDataFilePath(filename: string): string {
  const baseDir = process.env.VERCEL
    ? path.join(os.tmpdir(), "diem-danh-giao-ly-data")
    : path.join(process.cwd(), "data");
  return path.join(baseDir, filename);
}
