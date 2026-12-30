"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  LogOut,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import QrScanner from "./QrScanner";
import StudentDirectoryPanel from "./StudentDirectoryPanel";
import AdminSettingsHub from "./AdminSettingsHub";
import type { AttendanceGateStatus } from "@/lib/attendance-schedule";
import type { SiteSettings } from "@/lib/site-settings";
import type {
  AttendanceStatus,
  CatechismAttendance,
  LessonItem,
  LessonScore,
  Semester,
} from "@/types";

type AdminMode = "attendance" | "score" | "students" | "settings" | null;

interface AdminUserInfo {
  username: string;
  fullName: string;
  role: "admin" | "glv";
}

export default function AdminPortal() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AdminUserInfo | null>(null);
  const [storageMode, setStorageMode] = useState<string>("local-demo");
  const [siteSettings, setSiteSettings] = useState<SiteSettings>({
    siteName: "Giáo Lý Thiếu Nhi",
    siteSubtitle: "Điểm danh QR & Tra cứu phụ huynh",
    logoUrl: "",
    tiniStudentBaseUrl: "https://tini.thongtinxuanloc.com/hv/thaixuan",
    googleAppsScriptUrl: "",
    geminiApiKey: "",
  });

  // Login form state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Popup chọn chế độ sau đăng nhập & dropdown menu đổi chức năng
  const [showModePopup, setShowModePopup] = useState(false);
  const [showModeDropdown, setShowModeDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<AdminMode>(null);

  // Attendance mode state (3 trạng thái: Có mặt, Có phép, Không phép)
  const [attendanceStatus, setAttendanceStatus] =
    useState<AttendanceStatus>("Có mặt");
  const [attendanceGate, setAttendanceGate] =
    useState<AttendanceGateStatus | null>(null);
  const [attendanceList, setAttendanceList] = useState<CatechismAttendance[]>([]);
  const [todayCount, setTodayCount] = useState(0);
  const [totalStudents, setTotalStudents] = useState(0);

  // Score mode state
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [selectedSemester, setSelectedSemester] = useState<Semester>("HK1");
  const [lessonName, setLessonName] = useState("");
  const [scannedStudentCode, setScannedStudentCode] = useState<string>("");
  const [scannedStudentName, setScannedStudentName] = useState<string>("");
  const [scoreValue, setScoreValue] = useState<string>("9");
  const [scoreNote, setScoreNote] = useState<string>("");
  const [scoreList, setScoreList] = useState<LessonScore[]>([]);

  // Feedback state
  const [feedback, setFeedback] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const restoreSavedMode = (role: "admin" | "glv"): Exclude<AdminMode, null> | null => {
    if (typeof window === "undefined") return null;
    const hashMatch = window.location.hash.match(/mode=(attendance|score|students|settings)/);
    const saved =
      (hashMatch?.[1] as AdminMode) ||
      (window.sessionStorage.getItem("gl_admin_active_mode") as AdminMode);
    if (!saved) return null;
    if (saved === "settings" && role !== "admin") return null;
    if (["attendance", "score", "students", "settings"].includes(saved)) {
      return saved;
    }
    return null;
  };

  const loadSession = async () => {
    setCheckingAuth(true);
    try {
      const [meRes, settingsRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch("/api/settings?includeSecrets=1", { cache: "no-store" }),
      ]);
      const data = await meRes.json();
      setStorageMode(data.storageMode || "local-demo");
      if (settingsRes.ok) {
        const sData = (await settingsRes.json()) as Partial<SiteSettings>;
        setSiteSettings((prev) => ({ ...prev, ...sData }));
      }
      if (data.authenticated && data.user) {
        setUser(data.user);
        const savedMode = restoreSavedMode(data.user.role);
        if (savedMode) {
          setMode(savedMode);
          setShowModePopup(false);
          if (savedMode === "attendance") {
            void loadAttendance();
          } else if (savedMode === "score") {
            void loadScores();
            void loadLessons();
          }
        } else {
          setShowModePopup(true);
        }
      }
    } finally {
      setCheckingAuth(false);
    }
  };

  useEffect(() => {
    void loadSession();
    if (typeof window !== "undefined") {
      const key = "gl_tracked_admin_visit";
      if (!window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, "1");
        void fetch("/api/analytics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "admin_visit" }),
        }).catch(() => {});
      }
    }
  }, []);

  // Đóng dropdown menu khi click ra ngoài hoặc bấm ESC
  useEffect(() => {
    if (!showModeDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setShowModeDropdown(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowModeDropdown(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showModeDropdown]);

  const loadAttendance = async () => {
    const res = await fetch("/api/admin/attendance", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setAttendanceList(data.records || []);
      setTodayCount(data.todayCount || 0);
      setTotalStudents(data.totalStudents || 0);
      if (data.gate) setAttendanceGate(data.gate as AttendanceGateStatus);
    }
  };

  const loadLessons = async (semesterOverride?: Semester) => {
    const res = await fetch("/api/admin/lessons", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      const list = (data.lessons || []) as LessonItem[];
      setLessons(list);
      const targetSem = semesterOverride || selectedSemester;
      const inSem = list.filter((l) => l.hocKy === targetSem);
      if (inSem.length > 0) {
        setLessonName((prev) =>
          inSem.some((l) => l.tenBaiHoc === prev) ? prev : inSem[0].tenBaiHoc
        );
      } else {
        setLessonName("");
      }
    }
  };

  const loadScores = async () => {
    const res = await fetch("/api/admin/scores", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setScoreList(data.records || []);
    }
  };

  const isSuperAdmin = user?.role === "admin";

  const selectMode = (nextMode: Exclude<AdminMode, null>) => {
    if (nextMode === "settings" && !isSuperAdmin) {
      setFeedback({
        type: "error",
        text: "Tài khoản Giáo lý viên không có quyền truy cập phần Cài đặt trang web.",
      });
      return;
    }
    setMode(nextMode);
    setShowModePopup(false);
    setShowModeDropdown(false);
    setFeedback(null);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("gl_admin_active_mode", nextMode);
      window.history.replaceState(null, "", `#mode=${nextMode}`);
    }
    if (nextMode === "attendance") {
      void loadAttendance();
    } else if (nextMode === "score") {
      void loadScores();
      void loadLessons();
    }
  };

  const handleSemesterChange = (sem: Semester) => {
    setSelectedSemester(sem);
    const inSem = lessons.filter((l) => l.hocKy === sem);
    setLessonName(inSem[0]?.tenBaiHoc || "");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Đăng nhập thất bại.");
        return;
      }
      setUser(data.user);
      setShowModePopup(true);
      setUsername("");
      setPassword("");
      // Tải thêm cấu hình API Key / Google Sheets nếu là tài khoản admin
      if (data.user?.role === "admin") {
        const sRes = await fetch("/api/settings?includeSecrets=1", {
          cache: "no-store",
        });
        if (sRes.ok) {
          const sData = (await sRes.json()) as Partial<SiteSettings>;
          setSiteSettings((prev) => ({ ...prev, ...sData }));
        }
      }
    } catch {
      setLoginError("Lỗi kết nối máy chủ.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("gl_admin_active_mode");
      window.history.replaceState(null, "", window.location.pathname);
    }
    setUser(null);
    setMode(null);
    setShowModePopup(false);
    setFeedback(null);
  };

  const handleAttendanceScan = async (code: string) => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maThe: code, trangThai: attendanceStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Lỗi điểm danh." });
        return;
      }
      if (data.alreadyExists) {
        setFeedback({ type: "warning", text: data.message });
      } else {
        setFeedback({ type: "success", text: data.message });
        void loadAttendance();
      }
    } catch {
      setFeedback({ type: "error", text: "Không thể kết nối máy chủ." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleScoreQrScan = async (code: string) => {
    setFeedback(null);
    setScannedStudentCode(code);
    setScannedStudentName("Đang kiểm tra...");
    try {
      const res = await fetch(`/api/student/${encodeURIComponent(code)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setScannedStudentName("");
        setFeedback({
          type: "error",
          text: data.error || `Không tìm thấy thiếu nhi mã ${code}`,
        });
        return;
      }
      const st = data.student;
      setScannedStudentCode(st.maThe);
      setScannedStudentName(
        `${st.tenThanh ? `${st.tenThanh} ` : ""}${st.hoTen} (${st.lop})`
      );
      setFeedback({
        type: "success",
        text: `Đã nhận diện: ${st.tenThanh} ${st.hoTen}. Nhập điểm bên dưới và bấm Lưu.`,
      });
    } catch {
      setScannedStudentName("");
      setFeedback({ type: "error", text: "Lỗi tra cứu thông tin thiếu nhi." });
    }
  };

  const handleScoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedStudentCode) {
      setFeedback({
        type: "error",
        text: "Vui lòng quét mã QR thiếu nhi trước khi lưu điểm.",
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maThe: scannedStudentCode,
          tenBaiHoc: lessonName,
          hocKy: selectedSemester,
          diem: Number(scoreValue),
          ghiChu: scoreNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Lỗi lưu điểm." });
        return;
      }
      setFeedback({ type: "success", text: data.message });
      setScannedStudentCode("");
      setScannedStudentName("");
      setScoreNote("");
      void loadScores();
    } catch {
      setFeedback({ type: "error", text: "Lỗi kết nối khi lưu điểm." });
    } finally {
      setSubmitting(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Đang kiểm tra phiên đăng nhập...
      </div>
    );
  }

  // ======================================================
  // MÀN HÌNH ĐĂNG NHẬP ADMIN
  // ======================================================
  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-slate-100 to-blue-50 px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-lg">
          <div className="mb-6 flex flex-col items-center text-center">
            {siteSettings.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={siteSettings.logoUrl}
                alt={siteSettings.siteName}
                className="mb-3 h-14 w-14 rounded-2xl border border-slate-200 bg-white object-contain p-1 shadow-md"
              />
            ) : (
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
                <ShieldCheck className="h-7 w-7" />
              </div>
            )}
            <h1 className="text-xl font-extrabold text-slate-900">
              {siteSettings.siteName} — Admin
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Quét mã điểm danh giáo lý, nhập điểm và quản trị cài đặt trang web
            </p>
          </div>

          {loginError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên đăng nhập
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mật khẩu
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {loggingIn ? "Đang đăng nhập..." : "Đăng nhập"}
            </button>
          </form>

          <div className="mt-5 space-y-1 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
            <div>
              Admin (toàn quyền):{" "}
              <span className="font-mono font-bold text-slate-800">admin</span> /{" "}
              <span className="font-mono font-bold text-slate-800">admin123</span>
            </div>
            <div>
              Giáo lý viên (chỉ điểm danh &amp; nhập điểm):{" "}
              <span className="font-mono font-bold text-slate-800">glv1</span> /{" "}
              <span className="font-mono font-bold text-slate-800">123456</span>
            </div>
          </div>

          <div className="mt-5 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại trang Phụ huynh
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ======================================================
  // GIAO DIỆN QUẢN TRỊ SAU KHI ĐĂNG NHẬP
  // ======================================================
  return (
    <div className="min-h-[100dvh] bg-slate-50 pb-[env(safe-area-inset-bottom)]">
      {/* Header Admin cố định khi cuộn */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 pt-[env(safe-area-inset-top)] shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              href="/"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 active:scale-95"
              title="Về trang chủ"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            {siteSettings.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={siteSettings.logoUrl}
                alt={siteSettings.siteName}
                className="hidden h-9 w-9 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-0.5 sm:block"
              />
            )}
            <div className="min-w-0">
              <h1 className="truncate text-xs font-extrabold text-slate-900 sm:text-sm">
                {siteSettings.siteName} • {user.fullName}
              </h1>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 sm:text-xs">
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span className="truncate">
                  {storageMode === "google-apps-script"
                    ? "Google Sheets (Apps Script)"
                    : storageMode === "google-sheets-api"
                    ? "Google Sheets (API)"
                    : "Chế độ Demo Local"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Menu cột đổ xuống chọn chức năng, cố định theo thanh header khi cuộn */}
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setShowModeDropdown((v) => !v)}
                aria-expanded={showModeDropdown}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {mode === "attendance"
                    ? "Điểm danh"
                    : mode === "score"
                    ? "Nhập điểm"
                    : mode === "students"
                    ? "Danh sách"
                    : mode === "settings"
                    ? "Cài đặt"
                    : "Đổi chức năng"}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    showModeDropdown ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showModeDropdown && (
                <div className="absolute right-0 mt-2 w-48 origin-top-right overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5">
                  <button
                    type="button"
                    onClick={() => selectMode("attendance")}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                      mode === "attendance"
                        ? "bg-emerald-50 text-emerald-800"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                        <ClipboardCheck className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-bold">Điểm danh</span>
                    </div>
                    {mode === "attendance" && (
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => selectMode("score")}
                    className={`mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                      mode === "score"
                        ? "bg-amber-50 text-amber-900"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                        <GraduationCap className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-bold">Nhập điểm</span>
                    </div>
                    {mode === "score" && (
                      <Check className="h-4 w-4 shrink-0 text-amber-600" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => selectMode("students")}
                    className={`mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                      mode === "students"
                        ? "bg-sky-50 text-sky-900"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                        <Users className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-bold">Danh sách</span>
                    </div>
                    {mode === "students" && (
                      <Check className="h-4 w-4 shrink-0 text-sky-600" />
                    )}
                  </button>

                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => selectMode("settings")}
                      className={`mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                        mode === "settings"
                          ? "bg-violet-50 text-violet-900"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                          <Settings className="h-4 w-4" />
                        </div>
                        <span className="text-xs font-bold">Cài đặt</span>
                      </div>
                      {mode === "settings" && (
                        <Check className="h-4 w-4 shrink-0 text-violet-600" />
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 active:scale-95 sm:px-3"
              title="Đăng xuất"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      {/* POPUP CHỌN CHỨC NĂNG KHI ADMIN / GLV ĐĂNG NHẬP VÀO */}
      {showModePopup && (
        <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:p-6">
            <div className="mb-5 text-center">
              <div className="mx-auto mb-2 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">
                Chọn chức năng làm việc
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Xin chào <span className="font-semibold">{user.fullName}</span>, bạn
                muốn thực hiện thao tác nào?
              </p>
            </div>

            <div
              className={`grid gap-3 ${
                isSuperAdmin
                  ? "sm:grid-cols-2"
                  : "sm:grid-cols-3"
              }`}
            >
              <button
                type="button"
                onClick={() => selectMode("attendance")}
                className="group flex flex-col items-center rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 p-5 text-center transition hover:border-emerald-500 hover:bg-emerald-50"
              >
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm transition group-hover:scale-105">
                  <ClipboardCheck className="h-6 w-6" />
                </div>
                <div className="text-sm font-extrabold text-emerald-900">
                  Điểm danh học giáo lý
                </div>
                <p className="mt-1 text-xs text-emerald-700">
                  Quét mã QR liên tục ghi nhận có mặt vào Google Sheets
                </p>
              </button>

              <button
                type="button"
                onClick={() => selectMode("score")}
                className="group flex flex-col items-center rounded-2xl border-2 border-amber-200 bg-amber-50/60 p-5 text-center transition hover:border-amber-500 hover:bg-amber-50"
              >
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-sm transition group-hover:scale-105">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <div className="text-sm font-extrabold text-amber-900">
                  Quét mã nhập điểm bài học
                </div>
                <p className="mt-1 text-xs text-amber-800">
                  Quét QR thiếu nhi rồi nhập điểm bài học &amp; ghi chú
                </p>
              </button>

              <button
                type="button"
                onClick={() => selectMode("students")}
                className="group flex flex-col items-center rounded-2xl border-2 border-sky-200 bg-sky-50/60 p-5 text-center transition hover:border-sky-500 hover:bg-sky-50"
              >
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-sm transition group-hover:scale-105">
                  <Users className="h-6 w-6" />
                </div>
                <div className="text-sm font-extrabold text-sky-900">
                  Danh sách thiếu nhi
                </div>
                <p className="mt-1 text-xs text-sky-800">
                  Xem danh sách theo lớp và thông tin chi tiết từng em
                </p>
              </button>

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => selectMode("settings")}
                  className="group flex flex-col items-center rounded-2xl border-2 border-violet-200 bg-violet-50/60 p-5 text-center transition hover:border-violet-500 hover:bg-violet-50"
                >
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-sm transition group-hover:scale-105">
                    <Settings className="h-6 w-6" />
                  </div>
                  <div className="text-sm font-extrabold text-violet-900">
                    Quản trị &amp; Cài đặt web
                  </div>
                  <p className="mt-1 text-xs text-violet-800">
                    Đổi tên, logo, tài khoản GLV, bài học &amp; lịch nghỉ
                  </p>
                </button>
              )}
            </div>

            {mode && (
              <button
                type="button"
                onClick={() => setShowModePopup(false)}
                className="mt-4 w-full rounded-xl py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100"
              >
                Đóng popup
              </button>
            )}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-4xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-4 sm:py-6">
        {/* Thông báo kết quả */}
        {feedback && (
          <div
            className={`rounded-2xl border p-4 text-sm font-semibold ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : feedback.type === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* CHẾ ĐỘ 3: DANH SÁCH THIẾU NHI TRONG LỚP (CẢ ADMIN VÀ GLV ĐỀU XEM ĐƯỢC) */}
        {mode === "students" && (
          <StudentDirectoryPanel
            tiniStudentBaseUrl={siteSettings.tiniStudentBaseUrl}
          />
        )}

        {/* CHẾ ĐỘ 4: QUẢN TRỊ & CÀI ĐẶT TRANG WEB (CHỈ ADMIN MỚI TRUY CẬP ĐƯỢC) */}
        {mode === "settings" && isSuperAdmin && (
          <AdminSettingsHub
            siteSettings={siteSettings}
            currentUsername={user.username}
            onSettingsUpdated={(next) => {
              setSiteSettings(next);
              if (next.googleAppsScriptUrl) {
                setStorageMode("google-apps-script");
              } else {
                void fetch("/api/auth/me", { cache: "no-store" })
                  .then((r) => r.json())
                  .then((d) => setStorageMode(d.storageMode || "local-demo"))
                  .catch(() => {});
              }
            }}
            onAttendanceUpdated={() => void loadAttendance()}
            onLessonsUpdated={() => void loadLessons()}
            onFeedback={(fb) => setFeedback(fb)}
          />
        )}

        {/* CHẾ ĐỘ 1: ĐIỂM DANH HỌC GIÁO LÝ */}
        {mode === "attendance" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-emerald-600" />
                  <h2 className="font-bold text-slate-900">
                    Điểm danh học giáo lý
                  </h2>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                  Hôm nay: {todayCount}/{totalStudents}
                </span>
              </div>

              {/* Nếu hôm nay không phải 2 ngày học hoặc là ngày nghỉ -> tạm khóa điểm danh */}
              {attendanceGate && !attendanceGate.allowed ? (
                <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-6 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                    <Lock className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-extrabold text-amber-900">
                    {attendanceGate.holiday
                      ? "Hôm nay có lịch nghỉ"
                      : "Chức năng điểm danh đang tạm khóa"}
                  </h3>
                  <p className="mt-1.5 text-xs font-medium text-amber-800">
                    {attendanceGate.reason}
                  </p>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => selectMode("settings")}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-700"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Chỉnh lịch học / ngày nghỉ trong Cài đặt
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="mb-3 flex gap-2">
                    {(["Có mặt", "Có phép", "Không phép"] as const).map(
                      (st) => {
                        const activeStyle =
                          st === "Có mặt"
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : st === "Có phép"
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-red-600 bg-red-600 text-white";
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setAttendanceStatus(st)}
                            className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                              attendanceStatus === st
                                ? activeStyle
                                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {st}
                          </button>
                        );
                      }
                    )}
                  </div>

                  <QrScanner
                    onScan={(code) => void handleAttendanceScan(code)}
                    autoStart={true}
                    placeholder="Nhập mã thẻ điểm danh (VD: GL001)"
                  />
                  {submitting && (
                    <p className="mt-2 text-center text-xs text-blue-600">
                      Đang ghi vào Google Trang tính...
                    </p>
                  )}
                </>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 font-bold text-slate-900">
                Danh sách vừa điểm danh
              </h3>
              {attendanceList.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có lượt điểm danh nào.</p>
              ) : (
                <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                  {attendanceList.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5"
                    >
                      <div>
                        <div className="text-sm font-bold text-slate-800">
                          {item.hoTen}
                        </div>
                        <div className="text-xs text-slate-500">
                          {item.maThe} • {item.lop} • {item.ngay} {item.gio}
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                          item.trangThai === "Có mặt"
                            ? "bg-emerald-100 text-emerald-700"
                            : item.trangThai === "Có phép"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {item.trangThai}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* CHẾ ĐỘ 2: QUÉT MÃ NHẬP ĐIỂM BÀI HỌC */}
        {mode === "score" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-amber-500" />
                <h2 className="font-bold text-slate-900">
                  Quét mã QR để nhập điểm bài học
                </h2>
              </div>

              <QrScanner
                onScan={(code) => void handleScoreQrScan(code)}
                autoStart={true}
                placeholder="Nhập mã thẻ để nhập điểm (VD: GL001)"
              />

              <form
                onSubmit={handleScoreSubmit}
                className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-4"
              >
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Thiếu nhi đã quét
                  </label>
                  <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800">
                    {scannedStudentCode
                      ? `${scannedStudentCode} — ${scannedStudentName}`
                      : "Chưa quét mã QR nào"}
                  </div>
                </div>

                {/* Chọn Học kì 1 / Học kì 2 */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Học kì
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: "HK1", label: "Học kì 1" },
                        { id: "HK2", label: "Học kì 2" },
                      ] as const
                    ).map((sem) => (
                      <button
                        key={sem.id}
                        type="button"
                        onClick={() => handleSemesterChange(sem.id)}
                        className={`rounded-xl border py-2 text-xs font-bold transition ${
                          selectedSemester === sem.id
                            ? "border-amber-500 bg-amber-500 text-white shadow-sm"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {sem.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Menu chọn Tên bài học / Cột điểm theo học kì */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Tên bài học / Cột điểm
                  </label>
                  {lessons.filter((l) => l.hocKy === selectedSemester).length >
                  0 ? (
                    <select
                      required
                      value={lessonName}
                      onChange={(e) => setLessonName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-amber-500 focus:outline-none"
                    >
                      {lessons
                        .filter((l) => l.hocKy === selectedSemester)
                        .map((item) => (
                          <option key={item.id} value={item.tenBaiHoc}>
                            {item.tenBaiHoc}
                          </option>
                        ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      required
                      value={lessonName}
                      onChange={(e) => setLessonName(e.target.value)}
                      placeholder="Chưa có bài học trong học kì này — nhập tay hoặc thêm trong Cài đặt"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                    />
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Điểm (0 - 10)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="10"
                      required
                      value={scoreValue}
                      onChange={(e) => setScoreValue(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Ghi chú (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={scoreNote}
                      onChange={(e) => setScoreNote(e.target.value)}
                      placeholder="VD: Thuộc bài tốt"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !scannedStudentCode}
                  className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-amber-600 disabled:opacity-50"
                >
                  {submitting ? "Đang lưu điểm..." : "Lưu điểm vào Google Trang tính"}
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 font-bold text-slate-900">
                Điểm bài học vừa nhập
              </h3>
              {scoreList.length === 0 ? (
                <p className="text-sm text-slate-500">Chưa có điểm nào được nhập.</p>
              ) : (
                <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
                  {scoreList.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                          <span>
                            {s.hoTen} ({s.maThe})
                          </span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                              s.hocKy === "HK2"
                                ? "bg-violet-100 text-violet-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {s.hocKy === "HK2" ? "HK2" : "HK1"}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {s.tenBaiHoc} • {s.ngay}
                          {s.ghiChu ? ` • ${s.ghiChu}` : ""}
                        </div>
                      </div>
                      <span className="rounded-xl bg-amber-100 px-3 py-1 text-sm font-extrabold text-amber-800">
                        {s.diem}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
