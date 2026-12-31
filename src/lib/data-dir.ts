import os from "os";
import path from "path";

/**
 * Xác định đường dẫn lưu tệp dữ liệu cục bộ:
 * 1. Nếu có biến môi trường DATA_DIR (dùng cho môi trường kiểm thử / staging độc lập): ưu tiên dùng DATA_DIR.
 * 2. Trên Vercel Serverless (/var/task chỉ đọc): tự động chuyển sang os.tmpdir() để tránh lỗi EROFS.
 * 3. Mặc định khi chạy local: lưu trong thư mục ./data.
 */
export function getDataFilePath(filename: string): string {
  const customDir = process.env.DATA_DIR?.trim();
  const baseDir = customDir
    ? path.resolve(customDir)
    : process.env.VERCEL
    ? path.join(os.tmpdir(), "diem-danh-giao-ly-data")
    : path.join(process.cwd(), "data");
  return path.join(baseDir, filename);
}
