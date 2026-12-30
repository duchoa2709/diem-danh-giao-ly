export interface Student {
  maThe: string;
  tenThanh: string;
  hoTen: string;
  ngaySinh?: string; // DD/MM/YYYY
  gioiTinh?: "Nam" | "Nữ" | "";
  lop: string;
  sdtPhuHuynh: string;
}

export type AttendanceStatus = "Có mặt" | "Có phép" | "Không phép";

export interface CatechismAttendance {
  id: string;
  ngay: string; // YYYY-MM-DD
  gio: string; // HH:mm:ss
  maThe: string;
  hoTen: string;
  lop: string;
  trangThai: AttendanceStatus;
  nguoiDiemDanh: string;
}

export interface HolidayEntry {
  id: string;
  date: string; // YYYY-MM-DD
  reason: string;
}

export interface AttendanceScheduleConfig {
  allowedWeekdays: number[]; // 0=CN, 1=T2, 2=T3, 3=T4, 4=T5, 5=T6, 6=T7 (tối đa 2 ngày)
  holidays: HolidayEntry[];
}

export type Semester = "HK1" | "HK2";

export interface LessonItem {
  id: string;
  tenBaiHoc: string;
  hocKy: Semester;
}

export interface LessonScore {
  id: string;
  ngay: string; // YYYY-MM-DD
  maThe: string;
  hoTen: string;
  tenBaiHoc: string;
  hocKy?: Semester;
  diem: number;
  ghiChu: string;
  nguoiNhap: string;
}

export interface AdminUser {
  username: string;
  password: string;
  fullName: string;
  role: "admin" | "glv";
}

export interface StudentProfileResponse {
  student: Student;
  diemBaiHoc: LessonScore[];
  diemTrungBinh: number | null;
  lichSuDiemDanhGiaoLy: CatechismAttendance[];
  lichHocConfig?: AttendanceScheduleConfig;
  nguonDuLieu: "google-apps-script" | "google-sheets-api" | "local-demo";
}

export interface DatabaseSnapshot {
  students: Student[];
  catechismAttendance: CatechismAttendance[];
  lessonScores: LessonScore[];
  admins: AdminUser[];
}
