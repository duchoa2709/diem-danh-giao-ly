"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  ChevronDown,
  ExternalLink,
  Filter,
  RefreshCw,
  Search,
  User,
  Users,
  X,
} from "lucide-react";
import AttendanceCalendar from "./AttendanceCalendar";
import type { Student, StudentProfileResponse } from "@/types";

interface StudentDirectoryPanelProps {
  tiniStudentBaseUrl: string;
}

function formatBirthDate(val?: string): string {
  if (!val) return "";
  const s = val.trim();
  if (!s) return "";
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-");
    return `${d}/${m}/${y}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const d = String(parsed.getDate()).padStart(2, "0");
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const y = parsed.getFullYear();
    return `${d}/${m}/${y}`;
  }
  return s;
}

export default function StudentDirectoryPanel({
  tiniStudentBaseUrl,
}: StudentDirectoryPanelProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedClass, setSelectedClass] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Popup xem thông tin chi tiết 1 thiếu nhi
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailProfile, setDetailProfile] =
    useState<StudentProfileResponse | null>(null);
  const [openScoresDropdown, setOpenScoresDropdown] = useState(false);
  const [openAttendanceDropdown, setOpenAttendanceDropdown] = useState(false);

  const loadStudents = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/students", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể tải danh sách thiếu nhi.");
        return;
      }
      setStudents((data.students || []) as Student[]);
    } catch {
      setError("Lỗi kết nối máy chủ khi tải danh sách thiếu nhi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStudents();
  }, []);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.lop?.trim()) set.add(s.lop.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (selectedClass !== "ALL" && s.lop.trim() !== selectedClass) {
        return false;
      }
      if (!q) return true;
      return (
        s.maThe.toLowerCase().includes(q) ||
        s.hoTen.toLowerCase().includes(q) ||
        s.tenThanh.toLowerCase().includes(q) ||
        s.lop.toLowerCase().includes(q) ||
        (s.sdtPhuHuynh || "").toLowerCase().includes(q)
      );
    });
  }, [students, selectedClass, searchQuery]);

  const maleCount = filteredStudents.filter((s) => s.gioiTinh === "Nam").length;
  const femaleCount = filteredStudents.filter((s) => s.gioiTinh === "Nữ").length;

  const openStudentDetail = async (student: Student) => {
    setSelectedStudent(student);
    setDetailProfile(null);
    setOpenScoresDropdown(false);
    setOpenAttendanceDropdown(false);
    setDetailLoading(true);
    try {
      const res = await fetch(
        `/api/student/${encodeURIComponent(student.maThe)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as StudentProfileResponse;
        setDetailProfile(data);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const cleanBaseUrl = tiniStudentBaseUrl.replace(/\/+$/, "");

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {/* Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Danh sách thiếu nhi trong lớp
              </h2>
              <p className="text-xs text-slate-500">
                Tổng hiển thị: <strong>{filteredStudents.length}</strong> em
                {(maleCount > 0 || femaleCount > 0) && (
                  <>
                    {" "}
                    (Nam: <strong>{maleCount}</strong>, Nữ:{" "}
                    <strong>{femaleCount}</strong>)
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadStudents()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
        </div>

        {/* Bộ lọc lớp & tìm kiếm */}
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo mã học viên, tên thánh, họ tên, SĐT..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>

          <div className="relative sm:w-56">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="ALL">Tất cả các lớp ({students.length})</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  {cls} ({students.filter((s) => s.lop.trim() === cls).length})
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        {/* Danh sách thiếu nhi: Dạng thẻ trên điện thoại, dạng bảng trên PC */}
        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">
            Đang tải danh sách thiếu nhi...
          </p>
        ) : filteredStudents.length === 0 ? (
          <p className="rounded-xl bg-slate-50 py-8 text-center text-sm text-slate-500">
            Không tìm thấy thiếu nhi nào phù hợp.
          </p>
        ) : (
          <>
            {/* Giao diện thẻ thân thiện trên điện thoại */}
            <div className="space-y-2.5 md:hidden">
              {filteredStudents.map((st, idx) => (
                <button
                  key={st.maThe}
                  type="button"
                  onClick={() => void openStudentDetail(st)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition active:scale-[0.99] active:bg-sky-50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-400">
                        #{idx + 1}
                      </span>
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-extrabold text-blue-700">
                        {st.maThe}
                      </span>
                      {st.gioiTinh && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            st.gioiTinh === "Nam"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-pink-100 text-pink-700"
                          }`}
                        >
                          {st.gioiTinh}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 truncate text-sm font-extrabold text-slate-900">
                      {st.tenThanh ? `${st.tenThanh} ` : ""}
                      {st.hoTen}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-700">
                        {st.lop || "Chưa có lớp"}
                      </span>
                      {st.ngaySinh && <span>• NS: {formatBirthDate(st.ngaySinh)}</span>}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700">
                    Hồ sơ
                  </span>
                </button>
              ))}
            </div>

            {/* Giao diện bảng trên Tablet / PC */}
            <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-center">#</th>
                    <th className="px-3 py-2.5">Mã HV</th>
                    <th className="px-3 py-2.5">Tên thánh &amp; Họ tên</th>
                    <th className="px-3 py-2.5">Ngày sinh</th>
                    <th className="px-3 py-2.5">Giới tính</th>
                    <th className="px-3 py-2.5">Lớp</th>
                    <th className="px-3 py-2.5 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredStudents.map((st, idx) => (
                    <tr
                      key={st.maThe}
                      onClick={() => void openStudentDetail(st)}
                      className="cursor-pointer transition hover:bg-sky-50/50"
                    >
                      <td className="px-3 py-2.5 text-center font-semibold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-blue-700">
                        {st.maThe}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-900">
                          {st.tenThanh ? `${st.tenThanh} ` : ""}
                          {st.hoTen}
                        </div>
                        {st.sdtPhuHuynh && (
                          <div className="text-[11px] text-slate-400">
                            SĐT PH: {st.sdtPhuHuynh}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {formatBirthDate(st.ngaySinh) || "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        {st.gioiTinh ? (
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              st.gioiTinh === "Nam"
                                ? "bg-blue-100 text-blue-700"
                                : "bg-pink-100 text-pink-700"
                            }`}
                          >
                            {st.gioiTinh}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-700">
                        {st.lop || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void openStudentDetail(st);
                          }}
                          className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-100"
                        >
                          Xem hồ sơ
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* POPUP XEM HỒ SƠ CHI TIẾT THIẾU NHI (Bottom sheet trên điện thoại) */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase text-blue-600">
                    Mã {selectedStudent.maThe} • {selectedStudent.lop}
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {selectedStudent.tenThanh ? `${selectedStudent.tenThanh} ` : ""}
                    {selectedStudent.hoTen}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Thông tin cơ bản */}
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3.5 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-slate-400">Ngày sinh</div>
                  <div className="mt-0.5 font-bold text-slate-800">
                    {formatBirthDate(selectedStudent.ngaySinh) || "Chưa có"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Giới tính</div>
                  <div className="mt-0.5 font-bold text-slate-800">
                    {selectedStudent.gioiTinh || "Chưa có"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Lớp</div>
                  <div className="mt-0.5 font-bold text-slate-800">
                    {selectedStudent.lop || "Chưa có"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">SĐT phụ huynh</div>
                  <div className="mt-0.5 font-bold text-slate-800">
                    {selectedStudent.sdtPhuHuynh || "Chưa có"}
                  </div>
                </div>
              </div>

              {/* Link mở nhanh trang TINI */}
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3">
                <span className="truncate text-xs font-medium text-blue-900">
                  {cleanBaseUrl}/{selectedStudent.maThe}
                </span>
                <a
                  href={`${cleanBaseUrl}/${encodeURIComponent(
                    selectedStudent.maThe
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Mở TINI
                </a>
              </div>

              {detailLoading ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  Đang tải điểm và lịch sử điểm danh...
                </p>
              ) : detailProfile ? (
                <>
                  {/* Nút đổ xuống: Điểm bài học */}
                  <div className="overflow-hidden rounded-2xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setOpenScoresDropdown((v) => !v)}
                      className="flex w-full items-center justify-between bg-slate-50 px-4 py-3 text-left transition hover:bg-slate-100"
                    >
                      <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <Award className="h-4 w-4 text-amber-500" />
                        Điểm bài học ({detailProfile.diemBaiHoc.length})
                        {detailProfile.diemTrungBinh !== null && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">
                            TB: {detailProfile.diemTrungBinh}
                          </span>
                        )}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-500 transition-transform ${
                          openScoresDropdown ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {openScoresDropdown && (
                      <div className="border-t border-slate-200 bg-white p-3.5">
                        {detailProfile.diemBaiHoc.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            Chưa có điểm bài học.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {detailProfile.diemBaiHoc.map((sc) => (
                              <div
                                key={sc.id}
                                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                              >
                                <div>
                                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                                    <span>{sc.tenBaiHoc}</span>
                                    <span
                                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                                        sc.hocKy === "HK2"
                                          ? "bg-violet-100 text-violet-700"
                                          : "bg-blue-100 text-blue-700"
                                      }`}
                                    >
                                      {sc.hocKy === "HK2" ? "HK2" : "HK1"}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {sc.ngay}
                                    {sc.ghiChu ? ` • ${sc.ghiChu}` : ""}
                                  </div>
                                </div>
                                <span className="rounded-lg bg-amber-100 px-2.5 py-1 font-extrabold text-amber-800">
                                  {sc.diem}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Nút đổ xuống: Lịch điểm danh giáo lý */}
                  <div className="overflow-hidden rounded-2xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setOpenAttendanceDropdown((v) => !v)}
                      className="flex w-full items-center justify-between bg-slate-50 px-4 py-3 text-left transition hover:bg-slate-100"
                    >
                      <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <BookOpen className="h-4 w-4 text-blue-600" />
                        Điểm danh giáo lý (
                        {detailProfile.lichSuDiemDanhGiaoLy.length})
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-500 transition-transform ${
                          openAttendanceDropdown ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {openAttendanceDropdown && (
                      <div className="border-t border-slate-200 bg-white p-3">
                        <AttendanceCalendar
                          classNameLabel={selectedStudent.lop}
                          records={detailProfile.lichSuDiemDanhGiaoLy}
                          scheduleConfig={detailProfile.lichHocConfig}
                        />
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
