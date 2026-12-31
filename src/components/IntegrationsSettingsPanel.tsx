"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Link2, Printer, Save, XCircle } from "lucide-react";
import type { SiteSettings } from "@/lib/site-settings";

interface CheckResult {
  ok: boolean;
  message: string;
}

interface EnvStatus {
  hasEnvGoogleSheets: boolean;
  hasEnvGoogleSheetsApi: boolean;
  hasEnvGeminiKey: boolean;
  hasEnvAuthSecret: boolean;
}

interface IntegrationsSettingsPanelProps {
  settings: SiteSettings & { envStatus?: EnvStatus };
  onUpdated: (next: SiteSettings) => void;
  onFeedback: (fb: { type: "success" | "warning" | "error"; text: string }) => void;
}

export default function IntegrationsSettingsPanel({
  settings,
  onUpdated,
  onFeedback,
}: IntegrationsSettingsPanelProps) {
  const [tiniStudentBaseUrl, setTiniStudentBaseUrl] = useState(
    settings.tiniStudentBaseUrl || "https://tini.thongtinxuanloc.com/hv/thaixuan"
  );
  const [saving, setSaving] = useState(false);
  const [formattingSheets, setFormattingSheets] = useState(false);
  const [checkResults, setCheckResults] = useState<{
    googleSheets?: CheckResult;
    gemini?: CheckResult;
  } | null>(null);

  useEffect(() => {
    setTiniStudentBaseUrl(
      settings.tiniStudentBaseUrl || "https://tini.thongtinxuanloc.com/hv/thaixuan"
    );
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setCheckResults(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tiniStudentBaseUrl: tiniStudentBaseUrl.trim(),
          testConnections: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text: data.error || "Lỗi lưu cài đặt kết nối.",
        });
        return;
      }
      onUpdated(data.settings);
      const checks = (data.checks || {}) as {
        googleSheets?: CheckResult;
        gemini?: CheckResult;
      };
      setCheckResults(checks);

      const hasFailure =
        (checks.googleSheets && !checks.googleSheets.ok) ||
        (checks.gemini && !checks.gemini.ok);

      if (hasFailure) {
        const errMsg = [
          checks.googleSheets && !checks.googleSheets.ok
            ? checks.googleSheets.message
            : "",
          checks.gemini && !checks.gemini.ok ? checks.gemini.message : "",
        ]
          .filter(Boolean)
          .join(" • ");
        onFeedback({
          type: "warning",
          text: `Đã lưu đường link, kiểm tra kết nối có cảnh báo: ${errMsg}`,
        });
      } else {
        onFeedback({
          type: "success",
          text: "Đã lưu đường link kiểm tra đi lễ và xác nhận kết nối hoạt động bình thường!",
        });
      }
    } catch {
      onFeedback({ type: "error", text: "Không thể kết nối máy chủ." });
    } finally {
      setSaving(false);
    }
  };

  const handleFormatSheets = async () => {
    setFormattingSheets(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ formatSheets: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text:
            data.error ||
            "Không thể chuẩn hóa giao diện in trên Google Trang tính.",
        });
        return;
      }
      onFeedback({
        type: "success",
        text:
          data.message ||
          "Đã chuẩn hóa giao diện in A4 cho toàn bộ Google Trang tính!",
      });
    } catch {
      onFeedback({ type: "error", text: "Không thể kết nối máy chủ." });
    } finally {
      setFormattingSheets(false);
    }
  };

  const envStatus = settings.envStatus;
  const sheetsConnected =
    Boolean(envStatus?.hasEnvGoogleSheets) ||
    Boolean(envStatus?.hasEnvGoogleSheetsApi);
  const geminiConnected = Boolean(envStatus?.hasEnvGeminiKey);
  const tiniConfigured = Boolean(tiniStudentBaseUrl.trim());

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {/* Bảng trạng thái kết nối tổng quan (đọc từ Environment Variables) */}
      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs shadow-sm">
          <span className="font-bold text-slate-700">Google Trang tính</span>
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
              sheetsConnected
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {envStatus?.hasEnvGoogleSheets
              ? "Đã nhận (Env)"
              : envStatus?.hasEnvGoogleSheetsApi
              ? "API (Env)"
              : "Chế độ Demo"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs shadow-sm">
          <span className="font-bold text-slate-700">Gemini AI Key</span>
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
              geminiConnected
                ? "bg-emerald-100 text-emerald-700"
                : "bg-red-100 text-red-700"
            }`}
          >
            {envStatus?.hasEnvGeminiKey ? "Đã nhận (Env)" : "Chưa có Key"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs shadow-sm">
          <span className="font-bold text-slate-700">Link kiểm tra đi lễ</span>
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
              tiniConfigured
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {tiniConfigured ? "Đã cấu hình" : "Chưa đặt link"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs shadow-sm">
          <span className="font-bold text-slate-700">Bảo mật (AUTH_SECRET)</span>
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
              envStatus?.hasEnvAuthSecret
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {envStatus?.hasEnvAuthSecret ? "Đã đặt (Env)" : "Mặc định"}
          </span>
        </div>
      </div>

      {/* Link kiểm tra đi lễ (TINI) */}
      <div>
        <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Link2 className="h-3.5 w-3.5 text-blue-600" />
          Đường link kiểm tra đi lễ (tự nối thêm /[Mã học viên])
        </label>
        <input
          type="url"
          value={tiniStudentBaseUrl}
          onChange={(e) => setTiniStudentBaseUrl(e.target.value)}
          placeholder="https://tini.thongtinxuanloc.com/hv/thaixuan"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
        <p className="mt-1 text-[11px] text-slate-400">
          Ví dụ: nhập <code className="font-mono">https://tini.thongtinxuanloc.com/hv/thaixuan</code> → khi quét mã <code className="font-mono">2025065</code> sẽ mở <code className="font-mono">.../thaixuan/2025065</code>.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="submit"
          disabled={saving || formattingSheets}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-700 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? "Đang lưu & kiểm tra kết nối..." : "Lưu & Kiểm tra kết nối"}
        </button>

        {envStatus?.hasEnvGoogleSheets && (
          <button
            type="button"
            onClick={() => void handleFormatSheets()}
            disabled={formattingSheets || saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800 shadow-sm transition hover:bg-emerald-100 disabled:opacity-60"
          >
            <Printer className="h-4 w-4" />
            {formattingSheets
              ? "Đang thiết kế trang in Sheets..."
              : "Chuẩn hóa giao diện in Google Trang tính"}
          </button>
        )}
      </div>

      {/* Kết quả kiểm tra kết nối trực tiếp */}
      {checkResults && (checkResults.googleSheets || checkResults.gemini) && (
        <div className="space-y-2 pt-1">
          {checkResults.googleSheets && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                checkResults.googleSheets.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {checkResults.googleSheets.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              )}
              <span>{checkResults.googleSheets.message}</span>
            </div>
          )}

          {checkResults.gemini && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                checkResults.gemini.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              {checkResults.gemini.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              )}
              <span>{checkResults.gemini.message}</span>
            </div>
          )}
        </div>
      )}
    </form>
  );
}
