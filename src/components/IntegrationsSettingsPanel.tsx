"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Save,
  XCircle,
} from "lucide-react";
import type { SiteSettings } from "@/lib/site-settings";

interface CheckResult {
  ok: boolean;
  message: string;
}

interface IntegrationsSettingsPanelProps {
  settings: SiteSettings;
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
  const [googleAppsScriptUrl, setGoogleAppsScriptUrl] = useState(
    settings.googleAppsScriptUrl || ""
  );
  const [geminiApiKey, setGeminiApiKey] = useState(settings.geminiApiKey || "");
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checkResults, setCheckResults] = useState<{
    googleSheets?: CheckResult;
    gemini?: CheckResult;
  } | null>(null);

  useEffect(() => {
    setTiniStudentBaseUrl(
      settings.tiniStudentBaseUrl || "https://tini.thongtinxuanloc.com/hv/thaixuan"
    );
    setGoogleAppsScriptUrl(settings.googleAppsScriptUrl || "");
    setGeminiApiKey(settings.geminiApiKey || "");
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
          googleAppsScriptUrl: googleAppsScriptUrl.trim(),
          geminiApiKey: geminiApiKey.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text: data.error || "Lỗi lưu cài đặt kết nối & API.",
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
          text: `Đã lưu nhưng kiểm tra kết nối có lỗi: ${errMsg}`,
        });
      } else {
        const okMsg = [
          checks.googleSheets?.message,
          checks.gemini?.message,
        ]
          .filter(Boolean)
          .join(" • ");
        onFeedback({
          type: "success",
          text:
            okMsg ||
            "Đã lưu cấu hình đường link, Google Trang tính và Gemini API Key!",
        });
      }
    } catch {
      onFeedback({ type: "error", text: "Không thể kết nối máy chủ." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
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

      {/* Google Sheets Apps Script URL */}
      <div>
        <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
          API / Đường link Google Trang tính (Google Apps Script Web App)
        </label>
        <input
          type="url"
          value={googleAppsScriptUrl}
          onChange={(e) => setGoogleAppsScriptUrl(e.target.value)}
          placeholder="https://script.google.com/macros/s/.../exec"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />
        <p className="mt-1 text-[11px] text-slate-400">
          Dán link Web App triển khai từ file <code className="font-mono">Code.gs</code> để truyền dữ liệu trực tiếp với Google Trang tính. Để trống sẽ chạy chế độ Demo Local.
        </p>
      </div>

      {/* Google Gemini API Key */}
      <div>
        <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <KeyRound className="h-3.5 w-3.5 text-amber-600" />
          Google Gemini API Key (dùng cho AI trích xuất học viên từ ảnh)
        </label>
        <div className="relative">
          <input
            type={showGeminiKey ? "text" : "password"}
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder="AIzaSy..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-3 pr-10 text-xs text-slate-800 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
          <button
            type="button"
            onClick={() => setShowGeminiKey((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
            title={showGeminiKey ? "Ẩn API Key" : "Hiện API Key"}
          >
            {showGeminiKey ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
        <p className="mt-1 text-[11px] text-slate-400">
          Lấy miễn phí tại{" "}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-blue-600 hover:underline"
          >
            aistudio.google.com/apikey
          </a>
          . Lưu một lần tại đây để dùng cho tính năng đọc ảnh học viên.
        </p>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-700 disabled:opacity-60"
      >
        <Save className="h-4 w-4" />
        {saving ? "Đang lưu & kiểm tra kết nối..." : "Lưu & Kiểm tra kết nối"}
      </button>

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
