"use client";

import { useEffect, useState } from "react";
import { Church } from "lucide-react";
import type {
  WelcomeLogoAnimation,
  WelcomeTextAnimation,
} from "@/lib/site-settings";

interface WelcomeOverlayProps {
  siteName: string;
  siteSubtitle?: string;
  logoUrl?: string;
  logoAnimation: WelcomeLogoAnimation;
  textAnimation: WelcomeTextAnimation;
  /** Nếu true: luôn hiện (dùng cho nút Xem thử trong Admin), không kiểm tra sessionStorage */
  previewMode?: boolean;
  onFinish?: () => void;
}

// Lưu trong bộ nhớ của lần tải trang hiện tại:
// - F5 / Ctrl+F5 / Shift+F5 sẽ reset biến này -> luôn hiện lại màn hình chào mừng
// - Chuyển trang qua lại trong app (không reload) sẽ không hiện lặp lại gây phiền
let hasShownInThisPageLoad = false;

export default function WelcomeOverlay({
  siteName,
  siteSubtitle,
  logoUrl,
  logoAnimation,
  textAnimation,
  previewMode = false,
  onFinish,
}: WelcomeOverlayProps) {
  const [mounted, setMounted] = useState(
    () => previewMode || !hasShownInThisPageLoad
  );
  const [fadingOut, setFadingOut] = useState(false);

  const dismiss = () => {
    if (!previewMode) {
      hasShownInThisPageLoad = true;
    }
    setFadingOut(true);
    window.setTimeout(() => {
      setMounted(false);
      onFinish?.();
    }, 450);
  };

  useEffect(() => {
    if (!mounted) return;

    const timer = window.setTimeout(() => {
      dismiss();
    }, 2400);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, previewMode]);

  if (!mounted) return null;

  const logoAnimClass =
    logoAnimation === "pulse"
      ? "anim-logo-pulse"
      : logoAnimation === "zoom"
      ? "anim-logo-zoom"
      : logoAnimation === "spin-slow"
      ? "anim-logo-spin-slow"
      : logoAnimation === "bounce"
      ? "anim-logo-bounce"
      : "anim-logo-float";

  const textAnimClass =
    textAnimation === "glow"
      ? "anim-text-glow"
      : textAnimation === "slide-in"
      ? "anim-text-slide-in"
      : textAnimation === "typing"
      ? "anim-text-typing"
      : "anim-text-fade-up";

  return (
    <div
      onClick={dismiss}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape" || e.key === " ") {
          dismiss();
        }
      }}
      className={`fixed inset-0 z-[60] !m-0 flex flex-col items-center justify-center bg-gradient-to-br from-blue-600 via-indigo-700 to-slate-900 px-6 text-center text-white transition-all duration-500 ${
        fadingOut ? "pointer-events-none scale-105 opacity-0" : "opacity-100"
      }`}
    >
      {/* Vầng sáng nền dịu nhẹ */}
      <div className="pointer-events-none absolute h-72 w-72 rounded-full bg-blue-400/20 blur-3xl" />

      <div className="relative z-10 flex max-w-md flex-col items-center">
        {/* Logo SVG / Hình ảnh có animation */}
        <div
          className={`mb-5 flex h-24 w-24 items-center justify-center rounded-3xl border border-white/25 bg-white/15 p-3 shadow-2xl backdrop-blur-md sm:h-28 sm:w-28 ${logoAnimClass}`}
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={siteName}
              className="h-full w-full object-contain drop-shadow-md"
            />
          ) : (
            <Church className="h-14 w-14 text-white drop-shadow-md" />
          )}
        </div>

        {/* Tên trang web có animation */}
        <div className="max-w-full overflow-hidden">
          <h2
            className={`text-2xl font-extrabold tracking-tight text-white sm:text-3xl ${textAnimClass}`}
          >
            {siteName}
          </h2>
        </div>

        {siteSubtitle && (
          <p className="mt-2.5 text-xs font-medium text-blue-100/90 opacity-90 sm:text-sm anim-text-fade-up">
            {siteSubtitle}
          </p>
        )}

        <span className="mt-8 text-[11px] font-medium text-white/55">
          Chạm vào màn hình để tiếp tục
        </span>
      </div>

      <p className="pointer-events-none absolute bottom-6 left-0 right-0 z-10 px-4 text-center text-[11px] font-medium text-blue-100/75 sm:text-xs">
        Được phát triển bởi{" "}
        <span className="font-semibold text-white">PX Phan Đức Hòa</span>
      </p>
    </div>
  );
}
