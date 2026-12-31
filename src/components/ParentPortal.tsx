"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Award,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  Church,
  ExternalLink,
  QrCode,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import QrScanner from "./QrScanner";
import AttendanceCalendar from "./AttendanceCalendar";
import { normalizeStudentCode } from "@/lib/student-code";
import type { PublicSiteSettings } from "@/lib/site-settings";
import type { StudentProfileResponse } from "@/types";

interface ParentPortalProps {
  siteSettings: PublicSiteSettings;
  storageMode: string;
}

export default function ParentPortal({
  siteSettings,
  storageMode,
}: ParentPortalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [profile, setProfile] = useState<StudentProfileResponse | null>(null);

  // Đóng/mở mục quét mã QR
  const [showScanner, setShowScanner] = useState(true);
  // Popup quét thành công / popup chưa có thông tin trong lớp & chế độ xem điểm bài học
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [showNotFoundPopup, setShowNotFoundPopup] = useState(false);
  const [redirectCountdown, setRedirectCountdown] = useState<number>(5);
  const [showScoresSection, setShowScoresSection] = useState(false);
  const [scoreSemesterFilter, setScoreSemesterFilter] = useState<
    "ALL" | "HK1" | "HK2"
  >("ALL");
  const [openScoresCard, setOpenScoresCard] = useState(true);
  const [openAttendanceCard, setOpenAttendanceCard] = useState(true);
  const scoresRef = useRef<HTMLDivElement | null>(null);

  const formatBirthDate = (val?: string): string => {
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
  };

  const cleanBaseUrl = (
    siteSettings.tiniStudentBaseUrl ||
    "https://tini.thongtinxuanloc.com/hv/thaixuan"
  )
    .trim()
    .replace(/\/+$/, "");

  const trackEvent = (type: "parent_visit" | "qr_scan" | "mass_check") => {
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type }),
    }).catch(() => {});
  };

  // Ghi nhận 1 lượt truy cập trang Phụ huynh cho mỗi phiên mở trình duyệt
  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = "gl_tracked_parent_visit";
    if (!window.sessionStorage.getItem(key)) {
      window.sessionStorage.setItem(key, "1");
      trackEvent("parent_visit");
    }
  }, []);

  const buildMassCheckUrl = (code: string) =>
    `${cleanBaseUrl}/${encodeURIComponent(code.trim())}`;

  const lookupStudent = async (rawCode: string) => {
    const code = normalizeStudentCode(rawCode);
    if (!code) return;
    trackEvent("qr_scan");
    setLastScannedCode(code);
    // Đóng mục quét & hiện popup loading ngay lập tức khi vừa nhận mã QR
    setShowScanner(false);
    setLoading(true);
    setError(null);
    setProfile(null);
    setShowSuccessPopup(true);
    setShowNotFoundPopup(false);
    setShowScoresSection(false);
    try {
      const res = await fetch(`/api/student/${encodeURIComponent(code)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setProfile(null);
        setShowSuccessPopup(false);
        if (res.status === 404) {
          setRedirectCountdown(5);
          setShowNotFoundPopup(true);
          setError(
            "Chưa có thông tin trong lớp, vui lòng liên hệ giáo lý viên đứng lớp."
          );
        } else {
          setError(data.error || "Không tìm thấy thông tin thiếu nhi.");
        }
        return;
      }
      setProfile(data as StudentProfileResponse);
    } catch {
      setShowSuccessPopup(false);
      setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  const activeCode = profile?.student.maThe || lastScannedCode;
  // BUG-22: Chỉ ghép link TINI và tự chuyển hướng khi mã có định dạng hợp lệ (tránh mã rác)
  const isValidStudentCode = Boolean(
    activeCode && /^[a-zA-Z0-9._-]{2,32}$/.test(activeCode)
  );
  const tiniStudentUrl =
    activeCode && isValidStudentCode ? buildMassCheckUrl(activeCode) : null;

  // Đếm ngược 5 giây để tự động chuyển sang trang kiểm tra đi lễ khi mã chưa có trong lớp
  useEffect(() => {
    if (!showNotFoundPopup || !tiniStudentUrl) return;

    if (redirectCountdown <= 0) {
      window.location.href = tiniStudentUrl;
      return;
    }

    const timer = window.setTimeout(() => {
      setRedirectCountdown((prev) => prev - 1);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [showNotFoundPopup, redirectCountdown, tiniStudentUrl]);

  const handleOpenMassCheck = () => {
    if (!tiniStudentUrl) return;
    trackEvent("mass_check");
    window.open(tiniStudentUrl, "_blank", "noopener,noreferrer");
  };

  const handleViewLessonScores = () => {
    setShowSuccessPopup(false);
    setOpenScoresCard(true);
    setOpenAttendanceCard(true);
    setShowScoresSection(true);
    setTimeout(() => {
      scoresRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  };

  const handleReopenScanner = () => {
    setShowSuccessPopup(false);
    setShowNotFoundPopup(false);
    setShowScanner(true);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const studentFullDisplayName = profile
    ? `${profile.student.tenThanh ? `${profile.student.tenThanh} ` : ""}${
        profile.student.hoTen
      }`
    : "";

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-blue-50/70 via-slate-50 to-slate-100 pb-[env(safe-area-inset-bottom)]">
      {/* Thanh menu trên cùng (cố định khi cuộn) */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 pt-[env(safe-area-inset-top)] shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <button
            type="button"
            onClick={handleReopenScanner}
            title="Về trang chủ"
            className="flex min-w-0 items-center gap-2 text-left transition hover:opacity-85 active:scale-[0.99]"
          >
            {siteSettings.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={siteSettings.logoUrl}
                alt={siteSettings.siteName}
                className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-sm sm:h-10 sm:w-10"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm sm:h-10 sm:w-10">
                <Church className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold leading-tight text-slate-900 sm:text-base">
                {siteSettings.siteName}
              </h1>
              <p className="truncate text-[11px] text-slate-500 sm:text-xs">
                {siteSettings.siteSubtitle}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Khi mục quét mã đang đóng -> hiện nút trên menu để mở lại */}
            {!showScanner && (
              <button
                type="button"
                onClick={handleReopenScanner}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-600 px-2.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 active:scale-95 sm:px-3"
              >
                <QrCode className="h-4 w-4" />
                <span>Quét QR</span>
              </button>
            )}

            <Link
              href="/admin"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-700 active:scale-95 sm:px-3.5"
            >
              <ShieldCheck className="h-4 w-4" />
              <span className="hidden xs:inline sm:inline">Admin</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-3 py-4 sm:space-y-6 sm:px-4 sm:py-6">
        {/* Khung Camera Quét QR (tự đóng khi quét thành công) */}
        {showScanner && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Quét mã QR của thiếu nhi
                </h2>
                <p className="text-xs text-slate-500">
                  Quét mã thẻ để kiểm tra đi lễ và xem điểm bài học giáo lý
                </p>
              </div>
              {profile && (
                <button
                  type="button"
                  onClick={() => setShowScanner(false)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Đóng quét mã
                </button>
              )}
            </div>

            <QrScanner
              onScan={(code) => void lookupStudent(code)}
              autoStart={true}
              placeholder="Nhập mã số học viên (VD: 2025065, GL001)"
            />

            {/* Gợi ý test nhanh */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Thử nhanh mã mẫu:</span>
              {["GL001", "GL002", "GL003"].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => void lookupStudent(sample)}
                  className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-700 hover:bg-blue-100 hover:text-blue-700"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && !showNotFoundPopup && (
          <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center shadow-sm">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div className="text-sm font-bold text-amber-900">{error}</div>
            {tiniStudentUrl && (
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleOpenMassCheck}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
                >
                  <CalendarCheck2 className="h-4 w-4" />
                  Chuyển qua trang kiểm tra đi lễ
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleReopenScanner}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <QrCode className="h-4 w-4" />
                  Quét mã khác
                </button>
              </div>
            )}
          </div>
        )}

        {/* Nếu đã đóng mục quét và đóng popup mà chưa mở điểm -> hiện thẻ tóm tắt để phụ huynh chọn */}
        {profile && !showScanner && !showSuccessPopup && !showScoresSection && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
              Xin chào phụ huynh của em
            </p>
            <h3 className="mt-1 text-xl font-extrabold text-slate-900">
              {studentFullDisplayName}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Mã HV:{" "}
              <span className="font-mono font-bold text-slate-700">
                {profile.student.maThe}
              </span>
              {profile.student.lop && ` • Lớp: ${profile.student.lop}`}
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handleOpenMassCheck}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-700"
              >
                <CalendarCheck2 className="h-4 w-4" />
                Kiểm tra đi lễ
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleViewLessonScores}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-amber-600"
              >
                <Award className="h-4 w-4" />
                Kiểm tra điểm bài học
              </button>
            </div>
          </div>
        )}

        {/* HỒ SƠ ĐIỂM BÀI HỌC GIÁO LÝ (HIỆN KHI BẤM "KIỂM TRA ĐIỂM BÀI HỌC") */}
        {profile && showScoresSection && (
          <div ref={scoresRef} className="space-y-4">
            {/* Thông tin Thiếu Nhi + nút mở nhanh Kiểm tra đi lễ */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                    <User className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                      Mã {profile.student.maThe}
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {studentFullDisplayName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Lớp:{" "}
                      <span className="font-semibold text-slate-700">
                        {profile.student.lop}
                      </span>
                      {profile.student.ngaySinh && (
                        <>
                          {" • "}NS:{" "}
                          <span className="font-semibold text-slate-700">
                            {formatBirthDate(profile.student.ngaySinh)}
                          </span>
                        </>
                      )}
                      {profile.student.gioiTinh && (
                        <>
                          {" • "}
                          <span className="font-semibold text-slate-700">
                            {profile.student.gioiTinh}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleOpenMassCheck}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
                >
                  <CalendarCheck2 className="h-4 w-4" />
                  Kiểm tra đi lễ
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Nút đổ xuống: Hồ sơ điểm bài học giáo lý */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => setOpenScoresCard((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-slate-50"
              >
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-amber-500" />
                  <h4 className="font-bold text-slate-900">
                    Hồ sơ điểm bài học giáo lý ({profile.diemBaiHoc.length})
                  </h4>
                </div>
                <ChevronDown
                  className={`h-5 w-5 text-slate-500 transition-transform ${
                    openScoresCard ? "rotate-180" : ""
                  }`}
                />
              </button>

              {openScoresCard && (
                <div className="border-t border-slate-100 p-5">
                  <div className="mb-4 flex justify-end">
                    <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
                      {(
                        [
                          { id: "ALL", label: "Tất cả" },
                          { id: "HK1", label: "Học kì 1" },
                          { id: "HK2", label: "Học kì 2" },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setScoreSemesterFilter(tab.id)}
                          className={`rounded-lg px-2.5 py-1 transition ${
                            scoreSemesterFilter === tab.id
                              ? "bg-white text-amber-700 shadow-sm"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(() => {
                    const filteredScores =
                      scoreSemesterFilter === "ALL"
                        ? profile.diemBaiHoc
                        : profile.diemBaiHoc.filter(
                            (s) => (s.hocKy || "HK1") === scoreSemesterFilter
                          );
                    const avg =
                      filteredScores.length > 0
                        ? Number(
                            (
                              filteredScores.reduce(
                                (sum, item) => sum + Number(item.diem || 0),
                                0
                              ) / filteredScores.length
                            ).toFixed(2)
                          )
                        : null;

                    if (filteredScores.length === 0) {
                      return (
                        <p className="text-sm text-slate-500">
                          Chưa có điểm bài học nào trong mục này.
                        </p>
                      );
                    }

                    return (
                      <>
                        {avg !== null && (
                          <div className="mb-3 flex justify-end">
                            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                              Điểm trung bình: {avg}
                            </span>
                          </div>
                        )}
                        <div className="divide-y divide-slate-100">
                          {filteredScores.map((score) => (
                            <div
                              key={score.id}
                              className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                            >
                              <div>
                                <div className="flex items-center gap-2 font-semibold text-slate-800">
                                  <span>{score.tenBaiHoc}</span>
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                                      score.hocKy === "HK2"
                                        ? "bg-violet-100 text-violet-700"
                                        : "bg-blue-100 text-blue-700"
                                    }`}
                                  >
                                    {score.hocKy === "HK2" ? "HK2" : "HK1"}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs text-slate-500">
                                  Ngày {score.ngay}
                                  {score.ghiChu ? ` • ${score.ghiChu}` : ""}
                                </div>
                              </div>
                              <div
                                className={`min-w-[52px] rounded-xl px-3 py-1.5 text-center text-base font-extrabold ${
                                  score.diem >= 8
                                    ? "bg-emerald-100 text-emerald-700"
                                    : score.diem >= 5
                                    ? "bg-blue-100 text-blue-700"
                                    : "bg-red-100 text-red-700"
                                }`}
                              >
                                {score.diem}
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Nút đổ xuống: Lịch điểm danh học giáo lý */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => setOpenAttendanceCard((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-slate-50"
              >
                <div className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-blue-600" />
                  <h4 className="font-bold text-slate-900">
                    Lịch điểm danh giáo lý ({profile.lichSuDiemDanhGiaoLy.length})
                  </h4>
                </div>
                <ChevronDown
                  className={`h-5 w-5 text-slate-500 transition-transform ${
                    openAttendanceCard ? "rotate-180" : ""
                  }`}
                />
              </button>

              {openAttendanceCard && (
                <div className="border-t border-slate-100 p-4">
                  <AttendanceCalendar
                    classNameLabel={profile.student.lop}
                    records={profile.lichSuDiemDanhGiaoLy}
                    scheduleConfig={profile.lichHocConfig}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Trạng thái kết nối cơ sở dữ liệu */}
        <footer className="pt-4 text-center text-xs text-slate-400">
          Nguồn dữ liệu:{" "}
          <span className="font-semibold text-slate-600">
            {storageMode === "google-apps-script"
              ? "Google Trang tính (Apps Script)"
              : storageMode === "google-sheets-api"
              ? "Google Trang tính (API)"
              : "Chế độ Demo Local (chưa cấu hình Google Sheets)"}
          </span>
        </footer>
      </main>

      {/* POPUP KHI MÃ QUÉT CHƯA CÓ TRONG DỮ LIỆU LỚP */}
      {showNotFoundPopup && activeCode && (
        <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="relative w-full max-w-md rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center shadow-2xl sm:rounded-3xl sm:pb-6">
            <button
              type="button"
              onClick={() => setShowNotFoundPopup(false)}
              className="absolute right-4 top-4 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Đóng"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <AlertCircle className="h-8 w-8" />
            </div>

            <h3 className="text-lg font-extrabold text-slate-900">
              Chưa có thông tin trong lớp
            </h3>

            <p className="mt-2 text-sm text-slate-600">
              Chưa có thông tin trong lớp, vui lòng liên hệ giáo lý viên đứng lớp.
            </p>

            {tiniStudentUrl && (
              <p className="mt-2 text-xs font-semibold text-blue-600">
                Tự động chuyển sang trang kiểm tra đi lễ sau{" "}
                <span className="font-mono text-sm font-extrabold">
                  {redirectCountdown}s
                </span>
                ...
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2.5">
              {tiniStudentUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setShowNotFoundPopup(false);
                    handleOpenMassCheck();
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-blue-700"
                >
                  <CalendarCheck2 className="h-5 w-5" />
                  Kiểm tra đi lễ ngay ({redirectCountdown}s)
                  <ExternalLink className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={handleReopenScanner}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <QrCode className="h-4 w-4" />
                Quét mã khác
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP QUÉT THÀNH CÔNG (CÓ HOẠT ẢNH LOADING NGAY KHI VỪA QUÉT) */}
      {showSuccessPopup && (loading || profile) && (
        <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="relative w-full max-w-md rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center shadow-2xl sm:rounded-3xl sm:pb-6">
            {loading || !profile ? (
              <div className="py-6">
                <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-blue-400/30" />
                  <span className="h-14 w-14 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
                  <QrCode className="absolute h-6 w-6 text-blue-600" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Đã quét mã thành công!
                </h3>
                <p className="mt-1.5 text-xs font-medium text-slate-500">
                  Đang tải thông tin thiếu nhi, vui lòng chờ giây lát...
                </p>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setShowSuccessPopup(false)}
                  className="absolute right-4 top-4 rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  title="Đóng"
                >
                  <X className="h-5 w-5" />
                </button>

                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <CheckCircle2 className="h-8 w-8" />
                </div>

                <h3 className="text-lg font-extrabold text-emerald-700">
                  Quét thành công!
                </h3>

                <p className="mt-2 text-sm text-slate-600">
                  Xin chào phụ huynh của em:
                </p>
                <div className="mt-1 text-xl font-extrabold text-slate-900">
                  {studentFullDisplayName}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  Mã HV:{" "}
                  <span className="font-mono font-bold text-slate-700">
                    {profile.student.maThe}
                  </span>
                  {profile.student.lop && (
                    <>
                      {" • "}Lớp:{" "}
                      <span className="font-semibold text-slate-700">
                        {profile.student.lop}
                      </span>
                    </>
                  )}
                </div>

                {/* 2 Nút chức năng chính cho phụ huynh */}
                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleOpenMassCheck}
                    className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-blue-200 bg-blue-600 px-4 py-4 text-white shadow-sm transition hover:bg-blue-700"
                  >
                    <div className="flex items-center gap-1.5 text-sm font-extrabold">
                      <CalendarCheck2 className="h-5 w-5" />
                      <span>Kiểm tra đi lễ</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-blue-100">
                      Mở trang tra cứu
                      <ExternalLink className="h-3 w-3" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleViewLessonScores}
                    className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-500 px-4 py-4 text-white shadow-sm transition hover:bg-amber-600"
                  >
                    <div className="flex items-center gap-1.5 text-sm font-extrabold">
                      <Award className="h-5 w-5" />
                      <span>Kiểm tra điểm bài học</span>
                    </div>
                    <span className="text-[11px] text-amber-100">
                      Xem bảng điểm giáo lý
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
