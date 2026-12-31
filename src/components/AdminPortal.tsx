"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpDown,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  CloudUpload,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  LogOut,
  Pencil,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import QrScanner from "./QrScanner";
import StudentDirectoryPanel, {
  type PendingEditItem,
} from "./StudentDirectoryPanel";
import AdminSettingsHub from "./AdminSettingsHub";
import type { PendingLessonItem } from "./LessonsManagerPanel";
import type { AttendanceGateStatus } from "@/lib/attendance-schedule";
import type { SiteSettings } from "@/lib/site-settings";
import type {
  AttendanceStatus,
  CatechismAttendance,
  LessonItem,
  LessonScore,
  Semester,
  Student,
} from "@/types";

interface PendingAttendanceItem {
  localId: string;
  maThe: string;
  hoTen: string;
  lop: string;
  trangThai: AttendanceStatus;
  ngay: string; // YYYY-MM-DD (BUG-06: lưu ngày quét để đồng bộ không bị sai ngày)
  gio: string;
}

interface PendingScoreItem {
  localId: string;
  maThe: string;
  hoTen: string;
  tenBaiHoc: string;
  hocKy: Semester;
  diem: number;
  ghiChu: string;
  ngay: string;
  gio: string;
}

const PENDING_QUEUE_STORAGE_KEY = "gl_pending_attendance_queue";
const PENDING_SCORES_STORAGE_KEY = "gl_pending_scores_queue_v1";
const PENDING_LESSONS_STORAGE_KEY = "gl_pending_lessons_queue_v1";
const PENDING_EDITS_STORAGE_KEY = "gl_pending_edits_queue_v1";
const STUDENTS_CACHE_STORAGE_KEY = "gl_students_cache_v1";

function formatScoreTime(score: LessonScore): string {
  const tsMatch = String(score.id || "").match(/^SC-(\d{12,})$/);
  if (tsMatch) {
    const dt = new Date(Number(tsMatch[1]));
    if (!Number.isNaN(dt.getTime())) {
      const time = new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(dt);
      const date = new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(dt);
      return `${time} (${date})`;
    }
  }
  const raw = String(score.ngay || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-");
    return `${d}/${m}/${y}`;
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(parsed);
  }
  return raw || "—";
}

function vibrateScan(kind: "ok" | "warn" | "error") {
  if (typeof window === "undefined") return;
  try {
    if (navigator.vibrate) {
      navigator.vibrate(
        kind === "ok" ? 50 : kind === "warn" ? [35, 35, 35] : 120
      );
    }
  } catch {
    // ignore
  }
}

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
    welcomeEnabled: true,
    welcomeLogoAnimation: "float",
    welcomeTextAnimation: "fade-up",
    googleAppsScriptUrl: "",
    geminiApiKey: "",
  });

  // Login form state
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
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
  const [continuousScan, setContinuousScan] = useState(true);
  const [pendingAttendanceStudent, setPendingAttendanceStudent] = useState<{
    maThe: string;
    hoTen: string;
    tenThanh: string;
    lop: string;
  } | null>(null);
  const [studentsCache, setStudentsCache] = useState<Student[]>([]);
  const [todaySyncedCodes, setTodaySyncedCodes] = useState<string[]>([]);
  const [pendingQueue, setPendingQueue] = useState<PendingAttendanceItem[]>([]);
  const pendingQueueRef = useRef<PendingAttendanceItem[]>([]);
  const [pendingScores, setPendingScores] = useState<PendingScoreItem[]>([]);
  const pendingScoresRef = useRef<PendingScoreItem[]>([]);
  const [pendingLessons, setPendingLessons] = useState<PendingLessonItem[]>([]);
  const pendingLessonsRef = useRef<PendingLessonItem[]>([]);
  const [pendingEdits, setPendingEdits] = useState<PendingEditItem[]>([]);
  const pendingEditsRef = useRef<PendingEditItem[]>([]);
  const [lessonsSyncVersion, setLessonsSyncVersion] = useState(0);
  const [directorySyncVersion, setDirectorySyncVersion] = useState(0);
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [leftToast, setLeftToast] = useState<{
    type: "success" | "warning" | "error";
    title: string;
    subtitle: string;
  } | null>(null);
  const leftToastTimerRef = useRef<number | null>(null);
  const [attendanceGate, setAttendanceGate] =
    useState<AttendanceGateStatus | null>(null);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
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

  // Bộ lọc, sắp xếp & Sửa/Xóa điểm bài học
  const [scoreSearch, setScoreSearch] = useState("");
  const [scoreFilterSemester, setScoreFilterSemester] = useState<
    "ALL" | Semester
  >("ALL");
  const [scoreFilterLesson, setScoreFilterLesson] = useState("ALL");
  const [scoreFilterClass, setScoreFilterClass] = useState("ALL");
  const [scoreSortBy, setScoreSortBy] = useState<
    "newest" | "oldest" | "score_desc" | "score_asc" | "name_asc" | "name_desc"
  >("newest");
  const [editingScore, setEditingScore] = useState<LessonScore | null>(null);
  const [editScoreSemester, setEditScoreSemester] = useState<Semester>("HK1");
  const [editScoreLesson, setEditScoreLesson] = useState("");
  const [editScoreValue, setEditScoreValue] = useState("");
  const [editScoreNote, setEditScoreNote] = useState("");
  const [savingScoreEdit, setSavingScoreEdit] = useState(false);
  const [confirmDeleteScore, setConfirmDeleteScore] =
    useState<LessonScore | null>(null);
  const [deletingScore, setDeletingScore] = useState(false);

  // Feedback popup (tự tắt sau 3s hoặc bấm X tắt liền) + lịch sử thông báo để đọc lại
  const [feedback, setFeedback] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);
  const [notificationHistory, setNotificationHistory] = useState<
    Array<{
      id: string;
      type: "success" | "warning" | "error";
      text: string;
      at: string;
    }>
  >([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const notifDropdownRef = useRef<HTMLDivElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pushNotificationHistory = (
    type: "success" | "warning" | "error",
    text: string
  ) => {
    const nowTime = new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());
    setNotificationHistory((prev) =>
      [
        {
          id: `NF-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          type,
          text,
          at: nowTime,
        },
        ...prev,
      ].slice(0, 20)
    );
    setUnreadNotifications((c) => Math.min(99, c + 1));
  };

  const dismissFeedback = () => {
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setFeedback(null);
  };

  useEffect(() => {
    if (!feedback) return;
    pushNotificationHistory(feedback.type, feedback.text);
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, 3000);
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, [feedback]);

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
      try {
        const rawQueue = window.localStorage.getItem(PENDING_QUEUE_STORAGE_KEY);
        if (rawQueue) {
          const parsed = JSON.parse(rawQueue);
          if (Array.isArray(parsed)) {
            pendingQueueRef.current = parsed;
            setPendingQueue(parsed);
          }
        }
        const rawScores = window.localStorage.getItem(PENDING_SCORES_STORAGE_KEY);
        if (rawScores) {
          const parsedSc = JSON.parse(rawScores);
          if (Array.isArray(parsedSc)) {
            pendingScoresRef.current = parsedSc;
            setPendingScores(parsedSc);
          }
        }
        const rawLessons = window.localStorage.getItem(PENDING_LESSONS_STORAGE_KEY);
        if (rawLessons) {
          const parsedLs = JSON.parse(rawLessons);
          if (Array.isArray(parsedLs)) {
            pendingLessonsRef.current = parsedLs;
            setPendingLessons(parsedLs);
          }
        }
        const rawEdits = window.localStorage.getItem(PENDING_EDITS_STORAGE_KEY);
        if (rawEdits) {
          const parsedEd = JSON.parse(rawEdits);
          if (Array.isArray(parsedEd)) {
            pendingEditsRef.current = parsedEd;
            setPendingEdits(parsedEd);
          }
        }
        const rawStudents = window.localStorage.getItem(
          STUDENTS_CACHE_STORAGE_KEY
        );
        if (rawStudents) {
          const parsedSt = JSON.parse(rawStudents);
          if (Array.isArray(parsedSt)) setStudentsCache(parsedSt);
        }
      } catch {
        // ignore
      }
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

  // BUG-23: Dùng functional update + ref để 2 lần quét sát nhau không bao giờ bị mất lượt
  const updatePendingQueue = (
    updater: (prev: PendingAttendanceItem[]) => PendingAttendanceItem[]
  ) => {
    setPendingQueue((prev) => {
      const next = updater(prev);
      pendingQueueRef.current = next;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          PENDING_QUEUE_STORAGE_KEY,
          JSON.stringify(next)
        );
      }
      return next;
    });
  };

  const updatePendingScores = (
    updater: (prev: PendingScoreItem[]) => PendingScoreItem[]
  ) => {
    setPendingScores((prev) => {
      const next = updater(prev);
      pendingScoresRef.current = next;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          PENDING_SCORES_STORAGE_KEY,
          JSON.stringify(next)
        );
      }
      return next;
    });
  };

  const updatePendingLessons = (
    updater: (prev: PendingLessonItem[]) => PendingLessonItem[]
  ) => {
    setPendingLessons((prev) => {
      const next = updater(prev);
      pendingLessonsRef.current = next;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          PENDING_LESSONS_STORAGE_KEY,
          JSON.stringify(next)
        );
      }
      return next;
    });
  };

  const handleAddPendingLesson = (tenBaiHoc: string, hocKy: Semester) => {
    const newItem: PendingLessonItem = {
      localId: `TMPL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenBaiHoc: tenBaiHoc.trim(),
      hocKy,
    };
    updatePendingLessons((prev) => [newItem, ...prev]);
    vibrateScan("ok");
    showScanToast(
      "success",
      tenBaiHoc.trim(),
      `Đã lưu tạm (${hocKy === "HK1" ? "Học kì 1" : "Học kì 2"})`
    );
  };

  const handleRemovePendingLesson = (localId: string) => {
    updatePendingLessons((prev) => prev.filter((l) => l.localId !== localId));
  };

  const handleRemovePendingScore = (localId: string) => {
    updatePendingScores((prev) => prev.filter((s) => s.localId !== localId));
  };

  const updatePendingEdits = (
    updater: (prev: PendingEditItem[]) => PendingEditItem[]
  ) => {
    setPendingEdits((prev) => {
      const next = updater(prev);
      pendingEditsRef.current = next;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          PENDING_EDITS_STORAGE_KEY,
          JSON.stringify(next)
        );
      }
      return next;
    });
  };

  const handleQueueEdit = (item: PendingEditItem) => {
    updatePendingEdits((prev) => {
      const filtered = prev.filter((x) => x.localId !== item.localId);
      return [item, ...filtered];
    });
    vibrateScan("ok");
  };

  const handleRemovePendingEdit = (localId: string) => {
    updatePendingEdits((prev) => prev.filter((e) => e.localId !== localId));
  };

  // Đóng dropdown menu & dropdown thông báo khi click ra ngoài hoặc bấm ESC
  useEffect(() => {
    if (!showModeDropdown && !showNotifDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setShowModeDropdown(false);
      }
      if (
        notifDropdownRef.current &&
        !notifDropdownRef.current.contains(e.target as Node)
      ) {
        setShowNotifDropdown(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowModeDropdown(false);
        setShowNotifDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showModeDropdown, showNotifDropdown]);

  const loadAttendance = async () => {
    setLoadingAttendance(true);
    try {
      const [attRes, stRes] = await Promise.all([
        fetch("/api/admin/attendance", { cache: "no-store" }),
        fetch("/api/admin/students", { cache: "no-store" }),
      ]);
      if (attRes.ok) {
        const data = await attRes.json();
        const recs = (data.records || []) as CatechismAttendance[];
        setAttendanceList(recs);
        setTodayCount(data.todayCount || 0);
        setTotalStudents(data.totalStudents || 0);
        if (Array.isArray(data.todayCodes)) {
          setTodaySyncedCodes(data.todayCodes as string[]);
        } else if (data.today) {
          setTodaySyncedCodes(
            recs
              .filter((r) => r.ngay === data.today)
              .map((r) => r.maThe.trim().toUpperCase())
          );
        }
        if (data.gate) setAttendanceGate(data.gate as AttendanceGateStatus);
      }
      if (stRes.ok) {
        const sData = await stRes.json();
        const list = (sData.students || []) as Student[];
        setStudentsCache(list);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(
            STUDENTS_CACHE_STORAGE_KEY,
            JSON.stringify(list)
          );
        }
      }
    } finally {
      setLoadingAttendance(false);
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
    const [scRes, stRes] = await Promise.all([
      fetch("/api/admin/scores", { cache: "no-store" }),
      fetch("/api/admin/students", { cache: "no-store" }),
    ]);
    if (scRes.ok) {
      const data = await scRes.json();
      setScoreList(data.records || []);
    }
    if (stRes.ok) {
      const sData = await stRes.json();
      const list = (sData.students || []) as Student[];
      setStudentsCache(list);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          STUDENTS_CACHE_STORAGE_KEY,
          JSON.stringify(list)
        );
      }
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

  const combinedLessons = useMemo<LessonItem[]>(() => {
    const merged: LessonItem[] = [...lessons];
    for (const pl of pendingLessons) {
      const exists = merged.some(
        (l) =>
          l.hocKy === pl.hocKy &&
          l.tenBaiHoc.trim().toLowerCase() === pl.tenBaiHoc.trim().toLowerCase()
      );
      if (!exists) {
        merged.push({
          id: pl.localId,
          tenBaiHoc: pl.tenBaiHoc,
          hocKy: pl.hocKy,
        });
      }
    }
    return merged;
  }, [lessons, pendingLessons]);

  const handleSemesterChange = (sem: Semester) => {
    setSelectedSemester(sem);
    const inSem = combinedLessons.filter((l) => l.hocKy === sem);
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

  const getNowDateYYYYMMDD = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  };

  const getNowTimeHHmmss = () =>
    new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());

  const findStudentByCode = async (
    code: string
  ): Promise<{
    maThe: string;
    hoTen: string;
    tenThanh: string;
    lop: string;
  } | null> => {
    const upper = code.trim().toUpperCase();
    const cached = studentsCache.find(
      (s) => s.maThe.trim().toUpperCase() === upper
    );
    if (cached) {
      return {
        maThe: cached.maThe,
        hoTen: cached.hoTen,
        tenThanh: cached.tenThanh || "",
        lop: cached.lop || "",
      };
    }
    try {
      const res = await fetch(`/api/student/${encodeURIComponent(code)}`, {
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data.student) return null;
      return {
        maThe: data.student.maThe,
        hoTen: data.student.hoTen,
        tenThanh: data.student.tenThanh || "",
        lop: data.student.lop || "",
      };
    } catch {
      return null;
    }
  };

  const showScanToast = (
    type: "success" | "warning" | "error",
    title: string,
    subtitle: string
  ) => {
    setLeftToast({ type, title, subtitle });
    pushNotificationHistory(type, `${title} — ${subtitle}`);
    if (leftToastTimerRef.current) {
      window.clearTimeout(leftToastTimerRef.current);
    }
    leftToastTimerRef.current = window.setTimeout(() => {
      setLeftToast(null);
    }, 3000);
  };

  const enqueueTempAttendance = (
    student: { maThe: string; hoTen: string; tenThanh: string; lop: string },
    status: AttendanceStatus
  ) => {
    const upper = student.maThe.trim().toUpperCase();
    const fullDisplay = `${student.tenThanh ? `${student.tenThanh} ` : ""}${
      student.hoTen
    }`;
    if (todaySyncedCodes.includes(upper)) {
      vibrateScan("warn");
      showScanToast("warning", fullDisplay, "Đã điểm danh hôm nay rồi");
      return;
    }
    const todayStr = getNowDateYYYYMMDD();
    const existsInQueue = pendingQueueRef.current.find(
      (q) =>
        q.maThe.trim().toUpperCase() === upper &&
        (q.ngay || todayStr) === todayStr
    );
    if (existsInQueue) {
      vibrateScan("warn");
      showScanToast(
        "warning",
        fullDisplay,
        `Đã lưu tạm (${existsInQueue.trangThai})`
      );
      return;
    }

    const newItem: PendingAttendanceItem = {
      localId: `TMP-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      maThe: student.maThe,
      hoTen: fullDisplay,
      lop: student.lop,
      trangThai: status,
      ngay: todayStr,
      gio: getNowTimeHHmmss(),
    };
    updatePendingQueue((prev) => [newItem, ...prev]);
    vibrateScan("ok");
    showScanToast("success", fullDisplay, `Đã điểm danh • ${status}`);
  };

  const handleAttendanceScan = async (code: string) => {
    if (pendingAttendanceStudent) return;

    // Ưu tiên tra cứu tức thì trong bộ nhớ đệm local (0ms, không chờ mạng!)
    const upper = code.trim().toUpperCase();
    const cached = studentsCache.find(
      (s) => s.maThe.trim().toUpperCase() === upper
    );

    if (cached) {
      const student = {
        maThe: cached.maThe,
        hoTen: cached.hoTen,
        tenThanh: cached.tenThanh || "",
        lop: cached.lop || "",
      };
      if (continuousScan) {
        enqueueTempAttendance(student, attendanceStatus);
      } else {
        vibrateScan("ok");
        setPendingAttendanceStudent(student);
      }
      return;
    }

    // Fallback gọi API nếu bộ nhớ đệm chưa có mã này
    setSubmitting(true);
    setFeedback(null);
    try {
      const student = await findStudentByCode(code);
      if (!student) {
        vibrateScan("error");
        showScanToast("error", `Mã ${code}`, "Không tìm thấy trong lớp");
        return;
      }

      if (continuousScan) {
        enqueueTempAttendance(student, attendanceStatus);
      } else {
        vibrateScan("ok");
        setPendingAttendanceStudent(student);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPopupAttendance = () => {
    if (!pendingAttendanceStudent) return;
    const student = pendingAttendanceStudent;
    setPendingAttendanceStudent(null);
    enqueueTempAttendance(student, attendanceStatus);
  };

  const handleRemoveQueuedItem = (localId: string) => {
    updatePendingQueue((prev) => prev.filter((q) => q.localId !== localId));
  };

  const totalPendingCount =
    pendingQueue.length +
    pendingScores.length +
    pendingLessons.length +
    pendingEdits.length;

  const handleSyncAllPending = async () => {
    const attSnapshot = pendingQueueRef.current;
    const scoreSnapshot = pendingScoresRef.current;
    const lessonSnapshot = pendingLessonsRef.current;
    const editSnapshot = pendingEditsRef.current;
    if (
      (attSnapshot.length === 0 &&
        scoreSnapshot.length === 0 &&
        lessonSnapshot.length === 0 &&
        editSnapshot.length === 0) ||
      syncingQueue
    ) {
      return;
    }

    setSyncingQueue(true);
    setFeedback(null);
    const messages: string[] = [];
    const errors: string[] = [];

    try {
      // 1. Đồng bộ Bài học mới TRƯỚC để Điểm bài học có thể dùng ngay các bài mới thêm
      if (lessonSnapshot.length > 0) {
        try {
          const res = await fetch("/api/admin/lessons", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              lessons: lessonSnapshot.map((l) => ({
                tenBaiHoc: l.tenBaiHoc,
                hocKy: l.hocKy,
              })),
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            errors.push(data.error || "Đồng bộ bài học thất bại.");
          } else {
            const ids = new Set(lessonSnapshot.map((l) => l.localId));
            updatePendingLessons((prev) =>
              prev.filter((l) => !ids.has(l.localId))
            );
            messages.push(
              data.message || `Đã đồng bộ ${lessonSnapshot.length} bài học`
            );
            setLessonsSyncVersion((v) => v + 1);
            void loadLessons();
          }
        } catch {
          errors.push("Lỗi mạng khi đồng bộ bài học.");
        }
      }

      // 2. Đồng bộ Điểm danh lưu tạm
      if (attSnapshot.length > 0) {
        try {
          const res = await fetch("/api/admin/attendance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              records: attSnapshot.map((q) => ({
                maThe: q.maThe,
                trangThai: q.trangThai,
                ngay: q.ngay || getNowDateYYYYMMDD(),
                gio: q.gio,
              })),
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            errors.push(data.error || "Đồng bộ điểm danh thất bại.");
          } else {
            const ids = new Set(attSnapshot.map((s) => s.localId));
            updatePendingQueue((prev) =>
              prev.filter((q) => !ids.has(q.localId))
            );
            messages.push(
              data.message || `Đã đồng bộ ${attSnapshot.length} lượt điểm danh`
            );
            void loadAttendance();
          }
        } catch {
          errors.push("Lỗi mạng khi đồng bộ điểm danh.");
        }
      }

      // 3. Đồng bộ Điểm bài học lưu tạm
      if (scoreSnapshot.length > 0) {
        try {
          const res = await fetch("/api/admin/scores", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              records: scoreSnapshot.map((sc) => ({
                maThe: sc.maThe,
                tenBaiHoc: sc.tenBaiHoc,
                hocKy: sc.hocKy,
                diem: sc.diem,
                ghiChu: sc.ghiChu,
                ngay: sc.ngay,
              })),
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            errors.push(data.error || "Đồng bộ điểm bài học thất bại.");
          } else {
            const ids = new Set(scoreSnapshot.map((s) => s.localId));
            updatePendingScores((prev) =>
              prev.filter((s) => !ids.has(s.localId))
            );
            messages.push(
              data.message || `Đã đồng bộ ${scoreSnapshot.length} điểm bài học`
            );
            void loadScores();
          }
        } catch {
          errors.push("Lỗi mạng khi đồng bộ điểm bài học.");
        }
      }

      // 4. Đồng bộ các thao tác chỉnh sửa lưu tạm (sửa thiếu nhi, sửa điểm danh, sửa điểm)
      if (editSnapshot.length > 0) {
        let editOk = 0;
        const succeededEditIds = new Set<string>();
        let touchedStudents = false;
        let touchedAttendance = false;
        let touchedScores = false;

        for (const ed of editSnapshot) {
          try {
            let res: Response;
            if (ed.kind === "student_update") {
              res = await fetch("/api/admin/students", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  originalMaThe: ed.originalMaThe,
                  student: ed.student,
                }),
              });
              if (res.ok) touchedStudents = true;
            } else if (ed.kind === "attendance_upsert") {
              res = await fetch("/api/admin/attendance", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  maThe: ed.maThe,
                  ngay: ed.ngay,
                  trangThai: ed.trangThai,
                }),
              });
              if (res.ok) touchedAttendance = true;
            } else {
              res = await fetch("/api/admin/scores", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  id: ed.id,
                  hocKy: ed.hocKy,
                  tenBaiHoc: ed.tenBaiHoc,
                  diem: ed.diem,
                  ghiChu: ed.ghiChu,
                }),
              });
              if (res.ok) touchedScores = true;
            }
            if (res.ok) {
              editOk += 1;
              succeededEditIds.add(ed.localId);
            } else {
              const d = await res.json().catch(() => ({}));
              errors.push(d.error || `Lỗi đồng bộ: ${ed.label}`);
            }
          } catch {
            errors.push(`Lỗi mạng khi đồng bộ: ${ed.label}`);
          }
        }

        if (succeededEditIds.size > 0) {
          updatePendingEdits((prev) =>
            prev.filter((e) => !succeededEditIds.has(e.localId))
          );
          messages.push(`Đã đồng bộ ${editOk} thao tác chỉnh sửa`);
          if (touchedStudents) setDirectorySyncVersion((v) => v + 1);
          if (touchedAttendance) void loadAttendance();
          if (touchedScores) void loadScores();
        }
      }

      if (errors.length === 0) {
        setShowQueueDrawer(false);
        setFeedback({
          type: "success",
          text:
            messages.join(" • ") || "Đã đồng bộ tất cả dữ liệu lên hệ thống!",
        });
      } else if (messages.length > 0) {
        setFeedback({
          type: "warning",
          text: `${messages.join(" • ")} | Lỗi: ${errors.join(" • ")}`,
        });
      } else {
        setFeedback({
          type: "error",
          text: errors.join(" • "),
        });
      }
    } finally {
      setSyncingQueue(false);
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
      const fullDisplay = `${st.tenThanh ? `${st.tenThanh} ` : ""}${st.hoTen}`;
      setScannedStudentCode(st.maThe);
      setScannedStudentName(`${fullDisplay} (${st.lop})`);
      setFeedback({
        type: "success",
        text: `Đã nhận diện: ${fullDisplay}. Nhập điểm bên dưới và bấm Lưu.`,
      });
    } catch {
      setScannedStudentName("");
      setFeedback({ type: "error", text: "Lỗi tra cứu thông tin thiếu nhi." });
    }
  };

  const handleScoreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedStudentCode) {
      setFeedback({
        type: "error",
        text: "Vui lòng quét mã QR hoặc tìm tên thiếu nhi trước khi lưu điểm.",
      });
      return;
    }
    const cleanLesson = lessonName.trim();
    if (!cleanLesson) {
      setFeedback({
        type: "error",
        text: "Vui lòng chọn hoặc nhập tên bài học.",
      });
      return;
    }
    if (scoreValue.trim() === "") {
      setFeedback({
        type: "error",
        text: "Vui lòng nhập điểm số (từ 0 đến 10).",
      });
      return;
    }
    const numScore = Math.round(Number(scoreValue) * 100) / 100;
    if (!Number.isFinite(numScore) || numScore < 0 || numScore > 10) {
      setFeedback({
        type: "error",
        text: "Điểm phải nằm trong khoảng từ 0 đến 10.",
      });
      return;
    }

    const codeUpper = scannedStudentCode.trim().toUpperCase();
    const lessonLower = cleanLesson.toLowerCase();

    const dupSaved = scoreList.find(
      (s) =>
        s.maThe.trim().toUpperCase() === codeUpper &&
        (s.hocKy || "HK1") === selectedSemester &&
        s.tenBaiHoc.trim().toLowerCase() === lessonLower
    );
    if (dupSaved) {
      vibrateScan("warn");
      showScanToast(
        "warning",
        scannedStudentName || scannedStudentCode,
        `Đã có điểm (${dupSaved.diem}) cho "${cleanLesson}"`
      );
      return;
    }

    const dupPending = pendingScoresRef.current.find(
      (s) =>
        s.maThe.trim().toUpperCase() === codeUpper &&
        s.hocKy === selectedSemester &&
        s.tenBaiHoc.trim().toLowerCase() === lessonLower
    );
    if (dupPending) {
      vibrateScan("warn");
      showScanToast(
        "warning",
        scannedStudentName || scannedStudentCode,
        `Đã lưu tạm (${dupPending.diem}) cho "${cleanLesson}"`
      );
      return;
    }

    const displayName = scannedStudentName || scannedStudentCode;
    const newPendingScore: PendingScoreItem = {
      localId: `TMPS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      maThe: scannedStudentCode,
      hoTen: displayName,
      tenBaiHoc: cleanLesson,
      hocKy: selectedSemester,
      diem: numScore,
      ghiChu: scoreNote.trim(),
      ngay: getNowDateYYYYMMDD(),
      gio: getNowTimeHHmmss(),
    };
    updatePendingScores((prev) => [newPendingScore, ...prev]);
    vibrateScan("ok");
    showScanToast(
      "success",
      displayName,
      `Đã lưu tạm ${numScore} điểm • ${cleanLesson}`
    );

    // Giữ nguyên mã số, tên thiếu nhi, học kỳ & điểm để nhập bài tiếp theo không cần quét lại!
    // Tự động chuyển sang bài học tiếp theo trong học kỳ nếu có
    setScoreNote("");
    const semLessons = combinedLessons.filter(
      (l) => l.hocKy === selectedSemester
    );
    const curIdx = semLessons.findIndex(
      (l) => l.tenBaiHoc.trim().toLowerCase() === lessonLower
    );
    if (curIdx >= 0 && curIdx + 1 < semLessons.length) {
      setLessonName(semLessons[curIdx + 1].tenBaiHoc);
    }
  };

  const openEditScoreModal = (sc: LessonScore) => {
    setEditingScore(sc);
    setEditScoreSemester(sc.hocKy === "HK2" ? "HK2" : "HK1");
    setEditScoreLesson(sc.tenBaiHoc);
    setEditScoreValue(String(sc.diem));
    setEditScoreNote(sc.ghiChu || "");
  };

  const handleSaveScoreEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingScore) return;
    if (editScoreValue.trim() === "") {
      setFeedback({ type: "error", text: "Vui lòng nhập điểm số (0 đến 10)." });
      return;
    }
    const numScore = Math.round(Number(editScoreValue) * 100) / 100;
    if (!Number.isFinite(numScore) || numScore < 0 || numScore > 10) {
      setFeedback({ type: "error", text: "Điểm phải nằm trong khoảng từ 0 đến 10." });
      return;
    }
    const cleanLesson = editScoreLesson.trim();
    if (!cleanLesson) {
      setFeedback({ type: "error", text: "Vui lòng nhập tên bài học." });
      return;
    }

    handleQueueEdit({
      localId: `ED-SC-${editingScore.id}`,
      kind: "score_update",
      label: `Sửa điểm ${cleanLesson} (${editingScore.hoTen}) → ${numScore}`,
      id: editingScore.id,
      hocKy: editScoreSemester,
      tenBaiHoc: cleanLesson,
      diem: numScore,
      ghiChu: editScoreNote.trim(),
    });
    setScoreList((prev) =>
      prev.map((sc) =>
        sc.id === editingScore.id
          ? {
              ...sc,
              hocKy: editScoreSemester,
              tenBaiHoc: cleanLesson,
              diem: numScore,
              ghiChu: editScoreNote.trim(),
            }
          : sc
      )
    );
    setEditingScore(null);
    setFeedback({
      type: "success",
      text: `Đã lưu tạm chỉnh sửa điểm ${numScore} (${cleanLesson}) — bấm bong bóng góc phải để đồng bộ!`,
    });
  };

  const handleConfirmDeleteScore = async () => {
    if (!confirmDeleteScore) return;
    setDeletingScore(true);
    try {
      const res = await fetch(
        `/api/admin/scores?id=${encodeURIComponent(confirmDeleteScore.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Lỗi xóa điểm." });
        return;
      }
      setConfirmDeleteScore(null);
      setFeedback({ type: "success", text: data.message || "Đã xóa điểm!" });
      void loadScores();
    } catch {
      setFeedback({ type: "error", text: "Lỗi kết nối khi xóa điểm." });
    } finally {
      setDeletingScore(false);
    }
  };

  const studentClassByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of studentsCache) {
      map.set(st.maThe.trim().toUpperCase(), st.lop.trim());
    }
    return map;
  }, [studentsCache]);

  const scoreClassOptions = useMemo(() => {
    const set = new Set<string>();
    for (const st of studentsCache) {
      if (st.lop?.trim()) set.add(st.lop.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [studentsCache]);

  const scoreLessonOptions = useMemo(() => {
    const set = new Set<string>();
    for (const l of lessons) {
      if (l.tenBaiHoc?.trim()) set.add(l.tenBaiHoc.trim());
    }
    for (const sc of scoreList) {
      if (sc.tenBaiHoc?.trim()) set.add(sc.tenBaiHoc.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "vi"));
  }, [lessons, scoreList]);

  const filteredSortedScores = useMemo(() => {
    const normalizeVi = (s: string) =>
      (s || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase();
    const q = normalizeVi(scoreSearch.trim());

    const list = scoreList.filter((s) => {
      if (
        scoreFilterSemester !== "ALL" &&
        (s.hocKy || "HK1") !== scoreFilterSemester
      ) {
        return false;
      }
      if (
        scoreFilterLesson !== "ALL" &&
        s.tenBaiHoc.trim() !== scoreFilterLesson
      ) {
        return false;
      }
      if (scoreFilterClass !== "ALL") {
        const cls = studentClassByCode.get(s.maThe.trim().toUpperCase()) || "";
        if (cls !== scoreFilterClass) return false;
      }
      if (q) {
        const hay = normalizeVi(
          `${s.maThe} ${s.hoTen} ${s.tenBaiHoc} ${s.ghiChu}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (scoreSortBy === "oldest") {
        return `${a.ngay} ${a.id}`.localeCompare(`${b.ngay} ${b.id}`);
      }
      if (scoreSortBy === "score_desc") {
        return Number(b.diem) - Number(a.diem);
      }
      if (scoreSortBy === "score_asc") {
        return Number(a.diem) - Number(b.diem);
      }
      if (scoreSortBy === "name_asc" || scoreSortBy === "name_desc") {
        const partsA = (a.hoTen || "").trim().split(/\s+/).filter(Boolean);
        const partsB = (b.hoTen || "").trim().split(/\s+/).filter(Boolean);
        const givenA = partsA.length > 0 ? partsA[partsA.length - 1] : "";
        const givenB = partsB.length > 0 ? partsB[partsB.length - 1] : "";
        const cmp =
          givenA.localeCompare(givenB, "vi") ||
          a.hoTen.localeCompare(b.hoTen, "vi");
        return scoreSortBy === "name_asc" ? cmp : -cmp;
      }
      return `${b.ngay} ${b.id}`.localeCompare(`${a.ngay} ${a.id}`);
    });
  }, [
    scoreList,
    scoreSearch,
    scoreFilterSemester,
    scoreFilterLesson,
    scoreFilterClass,
    scoreSortBy,
    studentClassByCode,
  ]);

  const filteredScoreAvg = useMemo(() => {
    if (filteredSortedScores.length === 0) return null;
    const sum = filteredSortedScores.reduce(
      (acc, item) => acc + Number(item.diem || 0),
      0
    );
    return Number((sum / filteredSortedScores.length).toFixed(2));
  }, [filteredSortedScores]);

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
            <Link
              href="/"
              title="Về trang chủ"
              className="transition hover:scale-105 active:scale-95"
            >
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
            </Link>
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
              <div className="relative">
                <input
                  type={showLoginPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-3.5 pr-10 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((v) => !v)}
                  aria-label={showLoginPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700"
                >
                  {showLoginPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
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
            <Link
              href="/"
              className="flex min-w-0 items-center gap-2 transition hover:opacity-85"
              title="Về trang chủ"
            >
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
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Nút đọc lại thông báo trên thanh menu */}
            <div ref={notifDropdownRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifDropdown((v) => !v);
                  setShowModeDropdown(false);
                  setUnreadNotifications(0);
                }}
                aria-label="Đọc lại thông báo"
                title="Đọc lại thông báo"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 active:scale-95"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-extrabold text-white ring-2 ring-white">
                    {unreadNotifications > 9 ? "9+" : unreadNotifications}
                  </span>
                )}
              </button>

              {showNotifDropdown && (
                <div className="fixed inset-x-3 top-16 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ring-1 ring-slate-900/5 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 sm:origin-top-right">
                  <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
                    <span className="text-xs font-extrabold text-slate-800">
                      Thông báo gần đây ({notificationHistory.length})
                    </span>
                    {notificationHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setNotificationHistory([])}
                        className="text-[11px] font-semibold text-red-500 hover:underline"
                      >
                        Xóa hết
                      </button>
                    )}
                  </div>

                  {notificationHistory.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-slate-400">
                      Chưa có thông báo nào trong phiên này.
                    </div>
                  ) : (
                    <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                      {notificationHistory.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start gap-2.5 px-3.5 py-2.5 text-left"
                        >
                          <span
                            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                              item.type === "success"
                                ? "bg-emerald-500"
                                : item.type === "warning"
                                ? "bg-amber-500"
                                : "bg-red-500"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold leading-snug text-slate-800">
                              {item.text}
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-400">
                              {item.at}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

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
        {/* Popup thông báo nổi (luôn nằm trên mọi modal, có nút X tắt liền hoặc tự tắt sau 3 giây) */}
        {feedback && (
          <div className="fixed left-1/2 top-16 z-[70] !m-0 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 sm:top-20">
            <div
              className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-2xl backdrop-blur ${
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50/95 text-emerald-900"
                  : feedback.type === "warning"
                  ? "border-amber-200 bg-amber-50/95 text-amber-900"
                  : "border-red-200 bg-red-50/95 text-red-800"
              }`}
            >
              <span className="leading-snug">{feedback.text}</span>
              <button
                type="button"
                onClick={dismissFeedback}
                aria-label="Đóng thông báo"
                title="Đóng"
                className="shrink-0 rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* CHẾ ĐỘ 3: DANH SÁCH THIẾU NHI TRONG LỚP (CẢ ADMIN VÀ GLV ĐỀU XEM ĐƯỢC) */}
        {mode === "students" && (
          <StudentDirectoryPanel
            tiniStudentBaseUrl={siteSettings.tiniStudentBaseUrl}
            canUseAiImport={isSuperAdmin}
            onQueueEdit={handleQueueEdit}
            syncVersion={directorySyncVersion}
          />
        )}

        {/* CHẾ ĐỘ 4: QUẢN TRỊ & CÀI ĐẶT TRANG WEB (CHỈ ADMIN MỚI TRUY CẬP ĐƯỢC) */}
        {mode === "settings" && isSuperAdmin && (
          <AdminSettingsHub
            siteSettings={siteSettings}
            currentUsername={user.username}
            onSettingsUpdated={(next) => {
              setSiteSettings((prev) => ({ ...prev, ...next }));
              void fetch("/api/auth/me", { cache: "no-store" })
                .then((r) => r.json())
                .then((d) => setStorageMode(d.storageMode || "local-demo"))
                .catch(() => {});
            }}
            onAttendanceUpdated={() => void loadAttendance()}
            onLessonsUpdated={() => void loadLessons()}
            onFeedback={(fb) => setFeedback(fb)}
            pendingLessons={pendingLessons}
            onAddPendingLesson={handleAddPendingLesson}
            onRemovePendingLesson={handleRemovePendingLesson}
            lessonsSyncVersion={lessonsSyncVersion}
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
                  {pendingQueue.length > 0 ? ` (+${pendingQueue.length} tạm)` : ""}
                </span>
              </div>

              {/* Nếu đang kiểm tra lịch học hoặc hôm nay tạm khóa */}
              {loadingAttendance && !attendanceGate ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-xs font-medium text-slate-500">
                  Đang kiểm tra lịch học giáo lý hôm nay...
                </div>
              ) : attendanceGate && !attendanceGate.allowed ? (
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
                  {/* Công tắc chọn Quét liên tục */}
                  <div className="mb-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Quét liên tục
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {continuousScan
                          ? "Đang bật: quét mã xong tự lưu tạm ngay"
                          : "Đang tắt: quét xong hiện popup tên thiếu nhi để bấm điểm danh"}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={continuousScan}
                      onClick={() => setContinuousScan((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        continuousScan ? "bg-emerald-600" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          continuousScan ? "translate-x-5" : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>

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
                    autoStart={false}
                    fastMode={true}
                    students={studentsCache}
                    placeholder="Nhập mã thẻ hoặc gõ tên thiếu nhi..."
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
                autoStart={false}
                students={studentsCache}
                placeholder="Nhập mã thẻ hoặc gõ tên thiếu nhi..."
              />

              <form
                onSubmit={handleScoreSubmit}
                className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-4"
              >
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700">
                      Thiếu nhi đã chọn (giữ nguyên để nhập liên tiếp nhiều bài)
                    </label>
                    {scannedStudentCode && (
                      <button
                        type="button"
                        onClick={() => {
                          setScannedStudentCode("");
                          setScannedStudentName("");
                        }}
                        className="text-[11px] font-semibold text-slate-500 hover:text-red-600"
                      >
                        Đổi em khác
                      </button>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800">
                    {scannedStudentCode
                      ? `${scannedStudentCode} — ${scannedStudentName}`
                      : "Chưa chọn thiếu nhi nào"}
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

                {/* Menu chọn Tên bài học / Cột điểm theo học kì (gồm cả bài vừa lưu tạm) */}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Tên bài học / Cột điểm
                  </label>
                  {combinedLessons.filter((l) => l.hocKy === selectedSemester)
                    .length > 0 ? (
                    <select
                      required
                      value={lessonName}
                      onChange={(e) => setLessonName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-amber-500 focus:outline-none"
                    >
                      {combinedLessons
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
                      step="0.1"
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
                  disabled={!scannedStudentCode}
                  className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-amber-600 disabled:opacity-50"
                >
                  Lưu điểm tạm (giữ mã để nhập tiếp)
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900">
                    Danh sách điểm bài học ({filteredSortedScores.length}
                    {filteredSortedScores.length !== scoreList.length
                      ? `/${scoreList.length}`
                      : ""}
                    )
                  </h3>
                  {filteredScoreAvg !== null && (
                    <p className="text-[11px] font-semibold text-amber-700">
                      Điểm trung bình đang lọc: {filteredScoreAvg}
                    </p>
                  )}
                </div>
              </div>

              {/* Bộ lọc & Sắp xếp danh sách điểm */}
              <div className="mb-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={scoreSearch}
                    onChange={(e) => setScoreSearch(e.target.value)}
                    placeholder="Tìm tên thiếu nhi, mã thẻ, tên bài học..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  <select
                    value={scoreFilterSemester}
                    onChange={(e) =>
                      setScoreFilterSemester(e.target.value as "ALL" | Semester)
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700"
                  >
                    <option value="ALL">Tất cả HK</option>
                    <option value="HK1">Học kì 1</option>
                    <option value="HK2">Học kì 2</option>
                  </select>

                  <select
                    value={scoreFilterClass}
                    onChange={(e) => setScoreFilterClass(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700"
                  >
                    <option value="ALL">Tất cả lớp</option>
                    {scoreClassOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <select
                    value={scoreFilterLesson}
                    onChange={(e) => setScoreFilterLesson(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700"
                  >
                    <option value="ALL">Tất cả bài học</option>
                    {scoreLessonOptions.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <ArrowUpDown className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                    <select
                      value={scoreSortBy}
                      onChange={(e) =>
                        setScoreSortBy(
                          e.target.value as typeof scoreSortBy
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-6 pr-2 text-[11px] font-semibold text-slate-700"
                    >
                      <option value="newest">Mới nhất</option>
                      <option value="oldest">Cũ nhất</option>
                      <option value="score_desc">Điểm cao → thấp</option>
                      <option value="score_asc">Điểm thấp → cao</option>
                      <option value="name_asc">Tên A → Z</option>
                      <option value="name_desc">Tên Z → A</option>
                    </select>
                  </div>
                </div>
              </div>

              {filteredSortedScores.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Không có bản ghi điểm nào phù hợp bộ lọc.
                </p>
              ) : (
                <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
                  {filteredSortedScores.map((s) => {
                    const cls = studentClassByCode.get(
                      s.maThe.trim().toUpperCase()
                    );
                    return (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-800">
                            <span className="truncate">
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
                            {cls && (
                              <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                {cls}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">
                            {s.tenBaiHoc} - {s.nguoiNhap || "GLV"} -{" "}
                            {formatScoreTime(s)}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`min-w-[44px] rounded-xl px-2.5 py-1 text-center text-sm font-extrabold ${
                              Number(s.diem) >= 8
                                ? "bg-emerald-100 text-emerald-700"
                                : Number(s.diem) >= 5
                                ? "bg-amber-100 text-amber-800"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {s.diem}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditScoreModal(s)}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Sửa điểm"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteScore(s)}
                            className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                            title="Xóa điểm"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* POPUP SỬA ĐIỂM BÀI HỌC */}
        {editingScore && (
          <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5">
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Sửa điểm bài học
                  </h3>
                  <p className="text-xs text-slate-500">
                    {editingScore.hoTen} ({editingScore.maThe})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingScore(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveScoreEdit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Học kì
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["HK1", "HK2"] as const).map((sem) => (
                      <button
                        key={sem}
                        type="button"
                        onClick={() => setEditScoreSemester(sem)}
                        className={`rounded-xl border py-2 text-xs font-bold ${
                          editScoreSemester === sem
                            ? "border-amber-500 bg-amber-500 text-white"
                            : "border-slate-300 bg-white text-slate-700"
                        }`}
                      >
                        {sem === "HK1" ? "Học kì 1" : "Học kì 2"}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Tên bài học / Cột điểm
                  </label>
                  <input
                    type="text"
                    required
                    list="edit-score-lessons"
                    value={editScoreLesson}
                    onChange={(e) => setEditScoreLesson(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold focus:border-amber-500 focus:outline-none"
                  />
                  <datalist id="edit-score-lessons">
                    {lessons
                      .filter((l) => l.hocKy === editScoreSemester)
                      .map((l) => (
                        <option key={l.id} value={l.tenBaiHoc} />
                      ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Điểm (0 - 10)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      required
                      value={editScoreValue}
                      onChange={(e) => setEditScoreValue(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Ghi chú
                    </label>
                    <input
                      type="text"
                      value={editScoreNote}
                      onChange={(e) => setEditScoreNote(e.target.value)}
                      placeholder="Nhận xét thêm..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingScore(null)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingScoreEdit}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-600 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    {savingScoreEdit ? "Đang lưu..." : "Lưu thay đổi"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* POPUP XÁC NHẬN XÓA ĐIỂM BÀI HỌC */}
        {confirmDeleteScore && (
          <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="w-full max-w-sm rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center shadow-2xl sm:rounded-3xl sm:pb-6">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
                <Trash2 className="h-6 w-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                Xác nhận xóa điểm?
              </h3>
              <p className="mt-1.5 text-xs text-slate-600">
                Bạn có chắc muốn xóa điểm <strong>{confirmDeleteScore.diem}</strong>{" "}
                môn <strong>{confirmDeleteScore.tenBaiHoc}</strong> của em{" "}
                <strong>{confirmDeleteScore.hoTen}</strong> không?
              </p>
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteScore(null)}
                  disabled={deletingScore}
                  className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDeleteScore()}
                  disabled={deletingScore}
                  className="flex-1 rounded-xl bg-red-600 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
                >
                  {deletingScore ? "Đang xóa..." : "Xóa điểm"}
                </button>
              </div>
            </div>
          </div>
        )}
        {/* POPUP XÁC NHẬN ĐIỂM DANH (KHI TẮT QUÉT LIÊN TỤC) */}
        {pendingAttendanceStudent && (
          <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center shadow-2xl sm:rounded-3xl sm:pb-6">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <UserCheck className="h-7 w-7" />
              </div>

              <div className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                Xác nhận điểm danh
              </div>
              <h3 className="mt-1 text-xl font-extrabold text-slate-900">
                {pendingAttendanceStudent.tenThanh
                  ? `${pendingAttendanceStudent.tenThanh} `
                  : ""}
                {pendingAttendanceStudent.hoTen}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Mã HV:{" "}
                <span className="font-mono font-bold text-slate-700">
                  {pendingAttendanceStudent.maThe}
                </span>
                {pendingAttendanceStudent.lop && (
                  <>
                    {" • "}Lớp:{" "}
                    <span className="font-semibold text-slate-700">
                      {pendingAttendanceStudent.lop}
                    </span>
                  </>
                )}
              </p>

              {/* Chọn nhanh trạng thái ngay trong popup */}
              <div className="mt-4 flex gap-2">
                {(["Có mặt", "Có phép", "Không phép"] as const).map((st) => {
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
                })}
              </div>

              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingAttendanceStudent(null)}
                  className="flex-1 rounded-2xl border border-slate-300 bg-white py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPopupAttendance}
                  disabled={submitting}
                  className="flex-1 rounded-2xl bg-emerald-600 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  Điểm danh
                </button>
              </div>
            </div>
          </div>
        )}

        {/* HỘP THOẠI NHỎ GÓC TRÁI MÀN HÌNH: THÔNG BÁO TÊN THIẾU NHI ĐÃ ĐIỂM DANH (tắt liền hoặc tự tắt sau 3s) */}
        {leftToast && (
          <div
            className={`fixed bottom-20 left-4 z-40 !m-0 flex max-w-[290px] items-center gap-2.5 rounded-2xl border py-2.5 pl-3 pr-2 shadow-xl backdrop-blur sm:bottom-20 sm:left-6 ${
              leftToast.type === "success"
                ? "border-emerald-200 bg-white/95 text-slate-900"
                : leftToast.type === "warning"
                ? "border-amber-200 bg-amber-50/95 text-amber-900"
                : "border-red-200 bg-red-50/95 text-red-800"
            }`}
          >
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                leftToast.type === "success"
                  ? "bg-emerald-100 text-emerald-600"
                  : leftToast.type === "warning"
                  ? "bg-amber-100 text-amber-600"
                  : "bg-red-100 text-red-600"
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-extrabold">
                {leftToast.title}
              </div>
              <div className="truncate text-[11px] opacity-80">
                {leftToast.subtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (leftToastTimerRef.current) {
                  window.clearTimeout(leftToastTimerRef.current);
                  leftToastTimerRef.current = null;
                }
                setLeftToast(null);
              }}
              aria-label="Đóng thông báo"
              className="shrink-0 rounded-lg p-1 opacity-60 hover:bg-black/5 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* BONG BÓNG TRÒN KIỂU MESSENGER GÓC PHẢI MÀN HÌNH + BADGE SỐ NHỎ ĐỎ (GỘP ĐIỂM DANH + ĐIỂM + BÀI HỌC + SỬA) */}
        {totalPendingCount > 0 && (
          <button
            type="button"
            onClick={() => setShowQueueDrawer(true)}
            title={`Có ${totalPendingCount} mục lưu tạm chờ đồng bộ lên hệ thống`}
            className="fixed bottom-5 right-4 z-[60] !m-0 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-xl ring-4 ring-blue-500/20 transition hover:scale-105 active:scale-95 sm:bottom-6 sm:right-6"
          >
            <CloudUpload className="h-6 w-6" />
            <span className="absolute -right-1 -top-1 flex h-6 min-w-[24px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-extrabold text-white shadow-md ring-2 ring-white">
              {totalPendingCount > 99 ? "99+" : totalPendingCount}
            </span>
          </button>
        )}

        {/* POPUP / DRAWER DANH SÁCH LƯU TẠM (ĐIỂM DANH + ĐIỂM BÀI HỌC + BÀI HỌC MỚI + CHỈNH SỬA) & NÚT ĐỒNG BỘ 1 LẦN */}
        {showQueueDrawer && (
          <div className="fixed inset-0 z-[65] !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
            <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl sm:pb-0">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <CloudUpload className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Dữ liệu lưu tạm ({totalPendingCount} mục)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Đang lưu trên máy, bấm 1 nút bên dưới để đồng bộ tất cả lên
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQueueDrawer(false)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {/* 0. Thao tác chỉnh sửa lưu tạm */}
                {pendingEdits.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700">
                      Thao tác chỉnh sửa ({pendingEdits.length})
                    </div>
                    {pendingEdits.map((item) => (
                      <div
                        key={item.localId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/50 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-slate-900">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.kind === "score_update"
                              ? "Sửa điểm bài học"
                              : item.kind === "attendance_upsert"
                              ? "Sửa điểm danh theo ngày"
                              : "Sửa thông tin thiếu nhi"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemovePendingEdit(item.localId)}
                          className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                          title="Hủy thao tác sửa này"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* 1. Bài học mới chờ đồng bộ */}
                {pendingLessons.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-violet-700">
                      Bài học mới ({pendingLessons.length})
                    </div>
                    {pendingLessons.map((item) => (
                      <div
                        key={item.localId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50/50 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-slate-900">
                            {item.tenBaiHoc}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.hocKy === "HK1" ? "Học kì 1" : "Học kì 2"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleRemovePendingLesson(item.localId)
                          }
                          className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                          title="Xóa khỏi danh sách tạm"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* 2. Điểm bài học chờ đồng bộ */}
                {pendingScores.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
                      Điểm bài học ({pendingScores.length})
                    </div>
                    {pendingScores.map((item) => (
                      <div
                        key={item.localId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-slate-900">
                            {item.hoTen} ({item.maThe})
                          </div>
                          <div className="truncate text-[11px] text-slate-600">
                            {item.tenBaiHoc} •{" "}
                            {item.hocKy === "HK2" ? "HK2" : "HK1"} • {item.gio}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-800">
                            {item.diem}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemovePendingScore(item.localId)
                            }
                            className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                            title="Xóa khỏi danh sách tạm"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* 3. Điểm danh giáo lý chờ đồng bộ */}
                {pendingQueue.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                      Điểm danh giáo lý ({pendingQueue.length})
                    </div>
                    {pendingQueue.map((item) => (
                      <div
                        key={item.localId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold text-slate-900">
                            {item.hoTen}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.maThe}
                            {item.lop ? ` • ${item.lop}` : ""}
                            {item.ngay ? ` • ${item.ngay}` : ""} • {item.gio}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                              item.trangThai === "Có mặt"
                                ? "bg-emerald-100 text-emerald-700"
                                : item.trangThai === "Có phép"
                                ? "bg-blue-100 text-blue-700"
                                : "bg-red-100 text-red-700"
                            }`}
                          >
                            {item.trangThai}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveQueuedItem(item.localId)
                            }
                            className="rounded-lg p-1 text-red-500 hover:bg-red-50"
                            title="Xóa khỏi danh sách tạm"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => {
                    updatePendingQueue(() => []);
                    updatePendingScores(() => []);
                    updatePendingLessons(() => []);
                    updatePendingEdits(() => []);
                    setShowQueueDrawer(false);
                  }}
                  disabled={syncingQueue}
                  className="rounded-xl border border-red-200 bg-white px-3.5 py-2.5 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  Xóa hết
                </button>
                <button
                  type="button"
                  onClick={() => void handleSyncAllPending()}
                  disabled={syncingQueue || totalPendingCount === 0}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
                >
                  <CloudUpload className="h-4 w-4" />
                  {syncingQueue
                    ? "Đang đồng bộ lên hệ thống..."
                    : `Đồng bộ tất cả (${totalPendingCount})`}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
