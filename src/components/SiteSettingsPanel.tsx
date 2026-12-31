"use client";

import { useState } from "react";
import {
  Church,
  Image as ImageIcon,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import WelcomeOverlay from "./WelcomeOverlay";
import type {
  SiteSettings,
  WelcomeLogoAnimation,
  WelcomeTextAnimation,
} from "@/lib/site-settings";

interface SiteSettingsPanelProps {
  settings: SiteSettings;
  onUpdated: (next: SiteSettings) => void;
  onFeedback: (fb: { type: "success" | "warning" | "error"; text: string }) => void;
}

export default function SiteSettingsPanel({
  settings,
  onUpdated,
  onFeedback,
}: SiteSettingsPanelProps) {
  const [siteName, setSiteName] = useState(settings.siteName);
  const [siteSubtitle, setSiteSubtitle] = useState(settings.siteSubtitle);
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl);
  const [welcomeEnabled, setWelcomeEnabled] = useState<boolean>(
    settings.welcomeEnabled !== false
  );
  const [welcomeLogoAnimation, setWelcomeLogoAnimation] =
    useState<WelcomeLogoAnimation>(settings.welcomeLogoAnimation || "float");
  const [welcomeTextAnimation, setWelcomeTextAnimation] =
    useState<WelcomeTextAnimation>(settings.welcomeTextAnimation || "fade-up");
  const [showWelcomePreview, setShowWelcomePreview] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onFeedback({ type: "error", text: "Vui lòng chọn tệp hình ảnh (PNG, JPG, WebP, SVG)." });
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      onFeedback({ type: "error", text: "Ảnh logo quá lớn. Vui lòng chọn ảnh dưới 1.5MB." });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleLogoTextChange = (raw: string) => {
    const trimmed = raw.trim();
    if (/^<svg[\s>]/i.test(trimmed) && /<\/svg>$/i.test(trimmed)) {
      const cleaned = trimmed
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
        .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
        .replace(/javascript:/gi, "");
      try {
        const bytes = new TextEncoder().encode(cleaned);
        let binary = "";
        bytes.forEach((b) => {
          binary += String.fromCharCode(b);
        });
        setLogoUrl(`data:image/svg+xml;base64,${window.btoa(binary)}`);
        return;
      } catch {
        // fallback send raw to server normalizer
      }
    }
    setLogoUrl(raw);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim()) {
      onFeedback({ type: "error", text: "Tên trang web không được để trống." });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteName: siteName.trim(),
          siteSubtitle: siteSubtitle.trim(),
          logoUrl: logoUrl.trim(),
          welcomeEnabled,
          welcomeLogoAnimation,
          welcomeTextAnimation,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({ type: "error", text: data.error || "Lỗi lưu cài đặt trang web." });
        return;
      }
      onUpdated(data.settings);
      onFeedback({
        type: "success",
        text: "Đã lưu tên và logo trang web! Giao diện đã được cập nhật.",
      });
    } catch {
      onFeedback({ type: "error", text: "Không thể kết nối máy chủ." });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true }),
      });
      const data = await res.json();
      if (res.ok && data.settings) {
        setSiteName(data.settings.siteName);
        setSiteSubtitle(data.settings.siteSubtitle);
        setLogoUrl(data.settings.logoUrl);
        setWelcomeEnabled(data.settings.welcomeEnabled !== false);
        setWelcomeLogoAnimation(data.settings.welcomeLogoAnimation || "float");
        setWelcomeTextAnimation(data.settings.welcomeTextAnimation || "fade-up");
        onUpdated(data.settings);
        onFeedback({ type: "success", text: "Đã khôi phục tên và logo mặc định." });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <ImageIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Cài đặt nhận diện trang web
            </h2>
            <p className="text-xs text-slate-500">
              Đổi tên trang web, mô tả phụ và logo hiển thị ở toàn bộ hệ thống
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleReset()}
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Mặc định
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        {/* Xem trước Logo & Tên */}
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Logo xem trước"
              className="h-12 w-12 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-sm"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Church className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-base font-extrabold text-slate-900">
              {siteName || "Giáo Lý Thiếu Nhi"}
            </div>
            <div className="truncate text-xs text-slate-500">
              {siteSubtitle || "Điểm danh QR & Tra cứu phụ huynh"}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Tên trang web
            </label>
            <input
              type="text"
              required
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="VD: Giáo Xứ Hòa Bình - Thiếu Nhi"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Mô tả ngắn (dòng phụ)
            </label>
            <input
              type="text"
              value={siteSubtitle}
              onChange={(e) => setSiteSubtitle(e.target.value)}
              placeholder="VD: Điểm danh QR & Tra cứu phụ huynh"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {/* Tải ảnh logo hoặc dán URL */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-700">
            Logo trang web (tải ảnh từ máy hoặc dán đường link ảnh)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-100">
              <Upload className="h-3.5 w-3.5" />
              Chọn ảnh từ máy
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {logoUrl && (
              <button
                type="button"
                onClick={() => setLogoUrl("")}
                className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa logo
              </button>
            )}
          </div>

          {logoUrl.startsWith("data:image/") ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-800">
              Đang sử dụng ảnh / SVG đã tải lên. Bấm &quot;Xóa logo&quot; ở trên nếu muốn nhập URL hoặc dán mã SVG mới.
            </div>
          ) : (
            <input
              type="text"
              value={logoUrl}
              onChange={(e) => handleLogoTextChange(e.target.value)}
              placeholder="Hoặc dán URL ảnh (https://.../logo.svg) hay dán trực tiếp mã <svg>...</svg>"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          )}
        </div>

        {/* Cài đặt Lớp phủ chào mừng & Animation */}
        <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <div>
                <div className="text-xs font-extrabold text-indigo-950">
                  Lớp phủ chào mừng khi vào web
                </div>
                <div className="text-[11px] text-indigo-700">
                  Hiển thị logo SVG &amp; tên trang web kèm hiệu ứng chuyển động
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={welcomeEnabled}
              onClick={() => setWelcomeEnabled((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                welcomeEnabled ? "bg-indigo-600" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  welcomeEnabled ? "translate-x-5" : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          {welcomeEnabled && (
            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Hiệu ứng Logo SVG
                </label>
                <select
                  value={welcomeLogoAnimation}
                  onChange={(e) =>
                    setWelcomeLogoAnimation(
                      e.target.value as WelcomeLogoAnimation
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="float">Bay nhẹ lơ lửng (Float)</option>
                  <option value="pulse">Tỏa sáng nhịp nhàng (Pulse Glow)</option>
                  <option value="zoom">Phóng to mượt mà (Zoom In)</option>
                  <option value="spin-slow">Xoay xuất hiện (Spin)</option>
                  <option value="bounce">Nảy vui tươi (Bounce)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Hiệu ứng Tên trang web
                </label>
                <select
                  value={welcomeTextAnimation}
                  onChange={(e) =>
                    setWelcomeTextAnimation(
                      e.target.value as WelcomeTextAnimation
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="fade-up">Trượt lên hiện dần (Fade Up)</option>
                  <option value="glow">Phát sáng nổi bật (Glow)</option>
                  <option value="slide-in">Trượt ngang vào (Slide In)</option>
                  <option value="typing">Đánh máy chữ (Typing)</option>
                </select>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowWelcomePreview(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3.5 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50"
          >
            <Play className="h-3.5 w-3.5" />
            Xem thử lớp phủ chào mừng
          </button>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          {saving ? "Đang lưu..." : "Lưu"}
        </button>
      </form>

      {showWelcomePreview && (
        <WelcomeOverlay
          siteName={siteName || "Giáo Lý Thiếu Nhi"}
          siteSubtitle={siteSubtitle}
          logoUrl={logoUrl}
          logoAnimation={welcomeLogoAnimation}
          textAnimation={welcomeTextAnimation}
          previewMode={true}
          onFinish={() => setShowWelcomePreview(false)}
        />
      )}
    </div>
  );
}
