"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronDown,
  Image as ImageIcon,
  KeyRound,
  Maximize2,
  Minimize2,
  Sparkles,
  Users,
} from "lucide-react";
import AnalyticsPanel from "./AnalyticsPanel";
import AttendanceSchedulePanel from "./AttendanceSchedulePanel";
import LessonsManagerPanel, {
  type PendingLessonItem,
} from "./LessonsManagerPanel";
import type { Semester } from "@/types";
import StudentImageImportPanel from "./StudentImageImportPanel";
import AdminUsersPanel from "./AdminUsersPanel";
import SiteSettingsPanel from "./SiteSettingsPanel";
import IntegrationsSettingsPanel from "./IntegrationsSettingsPanel";
import type { SiteSettings } from "@/lib/site-settings";

type SectionKey =
  | "analytics"
  | "schedule"
  | "lessons"
  | "import_image"
  | "users"
  | "branding"
  | "integrations";

const ALL_KEYS: SectionKey[] = [
  "analytics",
  "schedule",
  "lessons",
  "import_image",
  "users",
  "branding",
  "integrations",
];

interface AdminSettingsHubProps {
  siteSettings: SiteSettings;
  currentUsername: string;
  onSettingsUpdated: (next: SiteSettings) => void;
  onAttendanceUpdated: () => void;
  onLessonsUpdated: () => void;
  onFeedback: (fb: { type: "success" | "warning" | "error"; text: string }) => void;
  pendingLessons?: PendingLessonItem[];
  onAddPendingLesson?: (tenBaiHoc: string, hocKy: Semester) => void;
  onRemovePendingLesson?: (localId: string) => void;
  lessonsSyncVersion?: number;
}

export default function AdminSettingsHub({
  siteSettings,
  currentUsername,
  onSettingsUpdated,
  onAttendanceUpdated,
  onLessonsUpdated,
  onFeedback,
  pendingLessons = [],
  onAddPendingLesson,
  onRemovePendingLesson,
  lessonsSyncVersion = 0,
}: AdminSettingsHubProps) {
  // Mặc định chỉ mở sẵn "Thống kê truy cập web", và ghi nhớ trạng thái mở/đóng khi tải lại trang
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    analytics: true,
    schedule: false,
    lessons: false,
    import_image: false,
    users: false,
    branding: false,
    integrations: false,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.sessionStorage.getItem("gl_admin_open_settings");
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Record<SectionKey, boolean>>;
        setOpenSections((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore
    }
  }, []);

  const persistOpen = (next: Record<SectionKey, boolean>) => {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(
        "gl_admin_open_settings",
        JSON.stringify(next)
      );
    }
  };

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      persistOpen(next);
      return next;
    });
  };

  const expandAll = () => {
    const next = {} as Record<SectionKey, boolean>;
    for (const k of ALL_KEYS) next[k] = true;
    persistOpen(next);
    setOpenSections(next);
  };

  const collapseAll = () => {
    const next = {} as Record<SectionKey, boolean>;
    for (const k of ALL_KEYS) next[k] = false;
    persistOpen(next);
    setOpenSections(next);
  };

  const renderAccordion = (opts: {
    id: SectionKey;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    iconBg: string;
    badge?: string;
    children: React.ReactNode;
  }) => {
    const isOpen = openSections[opts.id];
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection(opts.id)}
          aria-expanded={isOpen}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50 active:bg-slate-100"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${opts.iconBg}`}
            >
              {opts.icon}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold text-slate-900">
                  {opts.title}
                </span>
                {opts.badge && (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                    {opts.badge}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-500">{opts.subtitle}</p>
            </div>
          </div>

          <ChevronDown
            className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 ${
              isOpen ? "rotate-180 text-blue-600" : ""
            }`}
          />
        </button>

        {isOpen && (
          <div className="border-t border-slate-100 bg-slate-50/40 p-3 sm:p-4">
            {opts.children}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Thanh điều khiển Mở rộng / Thu gọn tất cả */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">
            Cài đặt &amp; Quản trị hệ thống
          </h2>
          <p className="text-xs text-slate-500">
            Bấm vào từng mục để mở rộng hoặc thu gọn
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={expandAll}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Mở tất cả
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Thu gọn
          </button>
        </div>
      </div>

      {/* NHÓM 1: QUẢN LÝ THƯỜNG XUYÊN */}
      <div className="space-y-2.5">
        <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Quản lý lớp học
        </div>

        {renderAccordion({
          id: "analytics",
          title: "Thống kê truy cập web",
          subtitle: "Lượt truy cập hôm nay, 7 ngày gần nhất, lượt quét QR",
          icon: <BarChart3 className="h-4 w-4" />,
          iconBg: "bg-indigo-100 text-indigo-700",
          children: <AnalyticsPanel onFeedback={onFeedback} />,
        })}

        {renderAccordion({
          id: "schedule",
          title: "Lịch điểm danh (2 ngày/tuần) & Lịch nghỉ",
          subtitle: "Chọn 2 ngày học giáo lý và thêm ngày nghỉ Tết / lễ",
          icon: <CalendarDays className="h-4 w-4" />,
          iconBg: "bg-emerald-100 text-emerald-700",
          children: (
            <AttendanceSchedulePanel
              onFeedback={onFeedback}
              onUpdated={onAttendanceUpdated}
            />
          ),
        })}

        {renderAccordion({
          id: "lessons",
          title: "Bài học / Cột điểm (Học kì 1 & 2)",
          subtitle: "Thêm, sửa, xóa danh sách bài học khi ghi điểm",
          icon: <BookOpen className="h-4 w-4" />,
          iconBg: "bg-amber-100 text-amber-700",
          children: (
            <LessonsManagerPanel
              onFeedback={onFeedback}
              onChanged={onLessonsUpdated}
              pendingLessons={pendingLessons}
              onAddPendingLesson={onAddPendingLesson}
              onRemovePendingLesson={onRemovePendingLesson}
              syncVersion={lessonsSyncVersion}
            />
          ),
        })}

        {renderAccordion({
          id: "import_image",
          title: "Lấy thông tin học viên từ ảnh (AI)",
          subtitle: "Tải ảnh danh sách / thẻ → AI tự điền & xác nhận trước khi lưu",
          icon: <Sparkles className="h-4 w-4" />,
          iconBg: "bg-sky-100 text-sky-700",
          children: <StudentImageImportPanel onFeedback={onFeedback} />,
        })}

        {renderAccordion({
          id: "users",
          title: "Tài khoản Giáo lý viên",
          subtitle: "Thêm, sửa, xóa tài khoản GLV (chỉ được điểm danh & nhập điểm)",
          icon: <Users className="h-4 w-4" />,
          iconBg: "bg-blue-100 text-blue-700",
          children: (
            <AdminUsersPanel
              currentUsername={currentUsername}
              onFeedback={onFeedback}
            />
          ),
        })}
      </div>

      {/* NHÓM 2: CÀI ĐẶT NÂNG CAO / ÍT XÀI */}
      <div className="space-y-2.5">
        <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Cài đặt trang web &amp; API (ít thay đổi)
        </div>

        {renderAccordion({
          id: "branding",
          title: "Tên & Logo trang web",
          subtitle: "Đổi tên hiển thị, mô tả ngắn và logo giáo xứ",
          icon: <ImageIcon className="h-4 w-4" />,
          iconBg: "bg-violet-100 text-violet-700",
          badge: "Ít dùng",
          children: (
            <SiteSettingsPanel
              settings={siteSettings}
              onUpdated={onSettingsUpdated}
              onFeedback={onFeedback}
            />
          ),
        })}

        {renderAccordion({
          id: "integrations",
          title: "Kết nối & API (Google Sheets, Gemini, Link đi lễ)",
          subtitle: "Cấu hình đường link kiểm tra đi lễ, API Google Trang tính & Gemini API Key",
          icon: <KeyRound className="h-4 w-4" />,
          iconBg: "bg-slate-200 text-slate-700",
          badge: "Nâng cao",
          children: (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <IntegrationsSettingsPanel
                settings={siteSettings}
                onUpdated={onSettingsUpdated}
                onFeedback={onFeedback}
              />
            </div>
          ),
        })}
      </div>
    </div>
  );
}
