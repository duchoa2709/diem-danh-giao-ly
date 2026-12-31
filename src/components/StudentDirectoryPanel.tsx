"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Award,
  BookOpen,
  ChevronDown,
  ExternalLink,
  Filter,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import AttendanceCalendar from "./AttendanceCalendar";
import StudentImageImportPanel from "./StudentImageImportPanel";
import type { Student, StudentProfileResponse } from "@/types";

interface StudentDirectoryPanelProps {
  tiniStudentBaseUrl: string;
  canUseAiImport?: boolean;
}

const STUDENTS_CACHE_STORAGE_KEY = "gl_students_cache_v1";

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

function compareVietnameseName(fullNameA: string, fullNameB: string): number {
  const partsA = (fullNameA || "").trim().split(/\s+/).filter(Boolean);
  const partsB = (fullNameB || "").trim().split(/\s+/).filter(Boolean);
  const givenA = partsA.length > 0 ? partsA[partsA.length - 1] : "";
  const givenB = partsB.length > 0 ? partsB[partsB.length - 1] : "";
  const cmpGiven = givenA.localeCompare(givenB, "vi");
  if (cmpGiven !== 0) return cmpGiven;
  return (fullNameA || "").trim().localeCompare((fullNameB || "").trim(), "vi");
}

function toDateInputValue(val?: string): string {
  if (!val) return "";
  const s = val.trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return "";
}

function fromDateInputValue(iso: string): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

const EMPTY_STUDENT: Student = {
  maThe: "",
  tenThanh: "",
  hoTen: "",
  ngaySinh: "",
  gioiTinh: "",
  lop: "",
  sdtPhuHuynh: "",
};

export default function StudentDirectoryPanel({
  tiniStudentBaseUrl,
  canUseAiImport = false,
}: StudentDirectoryPanelProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);
  const [showAiImport, setShowAiImport] = useState(false);

  const [selectedClass, setSelectedClass] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<
    "default" | "name_asc" | "name_desc" | "code_asc" | "code_desc" | "class_asc"
  >("default");

  // Popup xem thông tin chi tiết 1 thiếu nhi
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailProfile, setDetailProfile] =
    useState<StudentProfileResponse | null>(null);
  const [openScoresDropdown, setOpenScoresDropdown] = useState(false);
  const [openAttendanceDropdown, setOpenAttendanceDropdown] = useState(false);

  // Popup Thêm / Sửa thiếu nhi
  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [originalMaThe, setOriginalMaThe] = useState<string>("");
  const [formStudent, setFormStudent] = useState<Student>(EMPTY_STUDENT);
  const [savingForm, setSavingForm] = useState(false);

  // Popup xác nhận Xóa thiếu nhi
  const [confirmDeleteStudent, setConfirmDeleteStudent] =
    useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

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
      const list = (data.students || []) as Student[];
      setStudents(list);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          STUDENTS_CACHE_STORAGE_KEY,
          JSON.stringify(list)
        );
      }
    } catch {
      setError("Lỗi kết nối máy chủ khi tải danh sách thiếu nhi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStudents();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const ms = notice.type === "success" ? 3000 : 4500;
    const t = window.setTimeout(() => setNotice(null), ms);
    return () => window.clearTimeout(t);
  }, [notice]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.lop?.trim()) set.add(s.lop.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const normalizeVi = (str: string) =>
      (str || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase();
    const q = normalizeVi(searchQuery.trim());
    const list = students.filter((s) => {
      if (selectedClass !== "ALL" && s.lop.trim() !== selectedClass) {
        return false;
      }
      if (!q) return true;
      return normalizeVi(
        `${s.maThe} ${s.tenThanh} ${s.hoTen} ${s.lop} ${s.sdtPhuHuynh || ""}`
      ).includes(q);
    });

    if (sortBy === "default") return list;
    return [...list].sort((a, b) => {
      if (sortBy === "name_asc") return compareVietnameseName(a.hoTen, b.hoTen);
      if (sortBy === "name_desc") return compareVietnameseName(b.hoTen, a.hoTen);
      if (sortBy === "code_asc")
        return a.maThe.localeCompare(b.maThe, "vi", { numeric: true });
      if (sortBy === "code_desc")
        return b.maThe.localeCompare(a.maThe, "vi", { numeric: true });
      if (sortBy === "class_asc") {
        const cmp = (a.lop || "").localeCompare(b.lop || "", "vi");
        return cmp !== 0 ? cmp : compareVietnameseName(a.hoTen, b.hoTen);
      }
      return 0;
    });
  }, [students, selectedClass, searchQuery, sortBy]);

  const maleCount = filteredStudents.filter((s) => s.gioiTinh === "Nam").length;
  const femaleCount = filteredStudents.filter(
    (s) => s.gioiTinh === "Nữ"
  ).length;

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

  const openCreateModal = () => {
    setFormMode("create");
    setOriginalMaThe("");
    setFormStudent({
      ...EMPTY_STUDENT,
      lop: selectedClass !== "ALL" ? selectedClass : "",
    });
  };

  const openEditModal = (st: Student) => {
    setSelectedStudent(null);
    setFormMode("edit");
    setOriginalMaThe(st.maThe);
    setFormStudent({
      maThe: st.maThe,
      tenThanh: st.tenThanh || "",
      hoTen: st.hoTen,
      ngaySinh: formatBirthDate(st.ngaySinh),
      gioiTinh: st.gioiTinh || "",
      lop: st.lop || "",
      sdtPhuHuynh: st.sdtPhuHuynh || "",
    });
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formStudent.maThe.trim() || !formStudent.hoTen.trim()) {
      setNotice({
        type: "error",
        text: "Vui lòng nhập đầy đủ Mã học viên và Họ tên.",
      });
      return;
    }
    setSavingForm(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: formMode === "edit" ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          formMode === "edit"
            ? { originalMaThe, student: formStudent }
            : { student: formStudent }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Không thể lưu thông tin thiếu nhi.",
        });
        return;
      }
      setFormMode(null);
      setNotice({
        type: "success",
        text: data.message || "Đã lưu thông tin thiếu nhi thành công!",
      });
      void loadStudents();
    } catch {
      setNotice({ type: "error", text: "Lỗi kết nối khi lưu thiếu nhi." });
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteStudent) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/admin/students?maThe=${encodeURIComponent(
          confirmDeleteStudent.maThe
        )}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: data.error || "Không thể xóa thiếu nhi.",
        });
        return;
      }
      setConfirmDeleteStudent(null);
      setSelectedStudent(null);
      setNotice({
        type: "success",
        text: data.message || "Đã xóa thiếu nhi khỏi danh sách.",
      });
      void loadStudents();
    } catch {
      setNotice({ type: "error", text: "Lỗi kết nối khi xóa thiếu nhi." });
    } finally {
      setDeleting(false);
    }
  };

  const cleanBaseUrl = tiniStudentBaseUrl.replace(/\/+$/, "");

  return (
    <>
      {/* Thông báo nổi ngắn */}
      {notice && (
        <div className="fixed left-1/2 top-16 z-50 !m-0 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 sm:top-20">
          <div
            className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs font-bold shadow-xl backdrop-blur ${
              notice.type === "success"
                ? "border-emerald-200 bg-emerald-50/95 text-emerald-900"
                : notice.type === "warning"
                ? "border-amber-200 bg-amber-50/95 text-amber-900"
                : "border-red-200 bg-red-50/95 text-red-800"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="rounded-lg p-1 opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-sky-700 active:scale-95"
            >
              <Plus className="h-4 w-4" />
              Thêm thiếu nhi
            </button>
            {canUseAiImport && (
              <button
                type="button"
                onClick={() => setShowAiImport((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition active:scale-95 ${
                  showAiImport
                    ? "bg-indigo-700 text-white hover:bg-indigo-800"
                    : "border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {showAiImport ? "Đóng nhập AI" : "Nhập từ ảnh (AI)"}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadStudents()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>

        {/* Khu vực nhập nhanh thiếu nhi từ ảnh bằng AI ngay trong trang Danh sách */}
        {canUseAiImport && showAiImport && (
          <div className="mb-4">
            <StudentImageImportPanel
              onFeedback={(fb) => setNotice(fb)}
              onSaved={() => {
                void loadStudents();
              }}
            />
          </div>
        )}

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

          <div className="relative sm:w-48">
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

          <div className="relative sm:w-44">
            <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs font-semibold text-slate-700 focus:border-sky-500 focus:outline-none"
            >
              <option value="default">Sắp xếp: Mặc định</option>
              <option value="name_asc">Tên A → Z</option>
              <option value="name_desc">Tên Z → A</option>
              <option value="code_asc">Mã HV tăng dần</option>
              <option value="code_desc">Mã HV giảm dần</option>
              <option value="class_asc">Theo Lớp (A → Z)</option>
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
                <div
                  key={st.maThe}
                  onClick={() => void openStudentDetail(st)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition active:scale-[0.99] active:bg-sky-50"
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
                      {st.ngaySinh && (
                        <span>• NS: {formatBirthDate(st.ngaySinh)}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(st);
                      }}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
                      title="Sửa"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteStudent(st);
                      }}
                      className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-600 hover:bg-red-100"
                      title="Xóa"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Giao diện bảng trên Tablet / PC */}
            <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
              <table className="w-full min-w-[660px] text-left text-xs">
                <thead className="bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-center">#</th>
                    <th className="px-3 py-2.5">Mã HV</th>
                    <th className="px-3 py-2.5">Tên thánh &amp; Họ tên</th>
                    <th className="px-3 py-2.5">Ngày sinh</th>
                    <th className="px-3 py-2.5">Giới tính</th>
                    <th className="px-3 py-2.5">Lớp</th>
                    <th className="px-3 py-2.5 text-right">Thao tác</th>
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
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void openStudentDetail(st);
                            }}
                            className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-100"
                          >
                            Hồ sơ
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(st);
                            }}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Sửa thông tin"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteStudent(st);
                            }}
                            className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                            title="Xóa thiếu nhi"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* POPUP THÊM / SỬA THIẾU NHI */}
      {formMode && (
        <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl sm:pb-0">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-extrabold text-slate-900">
                {formMode === "edit"
                  ? "Sửa thông tin thiếu nhi"
                  : "Thêm thiếu nhi mới"}
              </h3>
              <button
                type="button"
                onClick={() => setFormMode(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitForm}
              className="flex-1 space-y-3 overflow-y-auto p-5"
            >
              {formMode === "create" && canUseAiImport && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5">
                  <span className="text-[11px] font-medium text-indigo-900">
                    Có sẵn ảnh danh sách hoặc thẻ thiếu nhi?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFormMode(null);
                      setShowAiImport(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Nhập từ ảnh (AI)
                  </button>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Mã số học viên *
                  </label>
                  <input
                    type="text"
                    required
                    value={formStudent.maThe}
                    onChange={(e) =>
                      setFormStudent((p) => ({ ...p, maThe: e.target.value }))
                    }
                    placeholder="VD: 2025065"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Tên thánh
                  </label>
                  <input
                    type="text"
                    value={formStudent.tenThanh}
                    onChange={(e) =>
                      setFormStudent((p) => ({
                        ...p,
                        tenThanh: e.target.value,
                      }))
                    }
                    placeholder="VD: Têrêsa, Giuse, Maria..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Họ và tên *
                </label>
                <input
                  type="text"
                  required
                  value={formStudent.hoTen}
                  onChange={(e) =>
                    setFormStudent((p) => ({ ...p, hoTen: e.target.value }))
                  }
                  placeholder="VD: Nguyễn Thùy Hồng Ân"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Ngày sinh
                  </label>
                  <input
                    type="date"
                    value={toDateInputValue(formStudent.ngaySinh)}
                    onChange={(e) =>
                      setFormStudent((p) => ({
                        ...p,
                        ngaySinh: fromDateInputValue(e.target.value),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Giới tính
                  </label>
                  <select
                    value={formStudent.gioiTinh || ""}
                    onChange={(e) =>
                      setFormStudent((p) => ({
                        ...p,
                        gioiTinh: e.target.value as Student["gioiTinh"],
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                  >
                    <option value="">-- Chọn --</option>
                    <option value="Nam">Nam</option>
                    <option value="Nữ">Nữ</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Lớp
                  </label>
                  <input
                    type="text"
                    list="class-suggestions"
                    value={formStudent.lop}
                    onChange={(e) =>
                      setFormStudent((p) => ({ ...p, lop: e.target.value }))
                    }
                    placeholder="VD: ẤU NHI 1B"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                  />
                  <datalist id="class-suggestions">
                    {classOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  SĐT phụ huynh (tùy chọn)
                </label>
                <input
                  type="tel"
                  value={formStudent.sdtPhuHuynh}
                  onChange={(e) =>
                    setFormStudent((p) => ({
                      ...p,
                      sdtPhuHuynh: e.target.value,
                    }))
                  }
                  placeholder="VD: 0901234567"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormMode(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-sky-700 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {savingForm ? "Đang lưu..." : "Lưu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POPUP XÁC NHẬN XÓA THIẾU NHI */}
      {confirmDeleteStudent && (
        <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-sm rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center shadow-2xl sm:rounded-3xl sm:pb-6">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
              <Trash2 className="h-6 w-6" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">
              Xác nhận xóa thiếu nhi?
            </h3>
            <p className="mt-1.5 text-xs text-slate-600">
              Bạn có chắc muốn xóa em{" "}
              <strong>
                {confirmDeleteStudent.tenThanh
                  ? `${confirmDeleteStudent.tenThanh} `
                  : ""}
                {confirmDeleteStudent.hoTen}
              </strong>{" "}
              (Mã <span className="font-mono font-bold">{confirmDeleteStudent.maThe}</span>) khỏi danh sách không?
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteStudent(null)}
                disabled={deleting}
                className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? "Đang xóa..." : "Xóa"}
              </button>
            </div>
          </div>
        </div>
      )}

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
                    Mã {selectedStudent.maThe}
                    {selectedStudent.lop ? ` • ${selectedStudent.lop}` : ""}
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {selectedStudent.tenThanh ? `${selectedStudent.tenThanh} ` : ""}
                    {selectedStudent.hoTen}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditModal(selectedStudent)}
                  className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  title="Sửa thông tin"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteStudent(selectedStudent)}
                  className="rounded-xl p-2 text-red-500 hover:bg-red-50"
                  title="Xóa thiếu nhi"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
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
