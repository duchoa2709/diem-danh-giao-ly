"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  ExternalLink,
  Monitor,
  QrCode,
  RefreshCw,
  RotateCcw,
  Smartphone,
  TrendingUp,
} from "lucide-react";
import type { DailyStat, RecentVisitEvent } from "@/lib/analytics";

interface AnalyticsResponse {
  today: string;
  todayStat: DailyStat;
  weekVisits: number;
  totalVisits: number;
  totalScans: number;
  totalMassChecks: number;
  mobileVisits: number;
  desktopVisits: number;
  last7Days: DailyStat[];
  recentEvents: RecentVisitEvent[];
}

interface AnalyticsPanelProps {
  onFeedback: (fb: { type: "success" | "warning" | "error"; text: string }) => void;
}

export default function AnalyticsPanel({ onFeedback }: AnalyticsPanelProps) {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);

  const loadStats = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/analytics", { cache: "no-store" });
      if (res.ok) {
        setData((await res.json()) as AnalyticsResponse);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, []);

  const handleReset = async () => {
    setResetting(true);
    try {
      const res = await fetch("/api/analytics", { method: "DELETE" });
      if (res.ok) {
        onFeedback({ type: "success", text: "Đã đặt lại thống kê truy cập web." });
        void loadStats();
      }
    } finally {
      setResetting(false);
    }
  };

  const maxDayVisits = Math.max(
    1,
    ...(data?.last7Days.map((d) => d.visits) || [1])
  );
  const totalDevices = (data?.mobileVisits || 0) + (data?.desktopVisits || 0);
  const mobilePct =
    totalDevices > 0
      ? Math.round(((data?.mobileVisits || 0) / totalDevices) * 100)
      : 0;
  const desktopPct = totalDevices > 0 ? 100 - mobilePct : 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Thống kê truy cập web
            </h2>
            <p className="text-xs text-slate-500">
              Theo dõi lượt truy cập, quét mã QR và lượt mở kiểm tra đi lễ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadStats()}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={resetting}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Đặt lại
          </button>
        </div>
      </div>

      {loading && !data ? (
        <p className="py-6 text-center text-xs text-slate-400">
          Đang tải dữ liệu thống kê...
        </p>
      ) : data ? (
        <div className="space-y-5">
          {/* 4 thẻ số liệu chính */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-indigo-700">
                <span>Hôm nay</span>
                <TrendingUp className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1 text-2xl font-extrabold text-indigo-950">
                {data.todayStat.visits}
              </div>
              <div className="mt-0.5 text-[11px] text-indigo-600">
                7 ngày: {data.weekVisits} lượt
              </div>
            </div>

            <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-blue-700">
                <span>Tổng truy cập</span>
                <BarChart3 className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1 text-2xl font-extrabold text-blue-950">
                {data.totalVisits}
              </div>
              <div className="mt-0.5 text-[11px] text-blue-600">
                Tất cả thời gian
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700">
                <span>Lượt quét QR</span>
                <QrCode className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1 text-2xl font-extrabold text-emerald-950">
                {data.totalScans}
              </div>
              <div className="mt-0.5 text-[11px] text-emerald-600">
                Hôm nay: {data.todayStat.scans}
              </div>
            </div>

            <div className="rounded-2xl border border-amber-100 bg-amber-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-800">
                <span>Mở đi lễ (TINI)</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </div>
              <div className="mt-1 text-2xl font-extrabold text-amber-950">
                {data.totalMassChecks}
              </div>
              <div className="mt-0.5 text-[11px] text-amber-700">
                Hôm nay: {data.todayStat.massChecks}
              </div>
            </div>
          </div>

          {/* Biểu đồ cột 7 ngày gần nhất */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                Lượt truy cập 7 ngày gần nhất
              </span>
              <span className="text-[11px] text-slate-400">
                Cột xanh: Truy cập • Số nhỏ: Quét QR
              </span>
            </div>

            <div className="grid grid-cols-7 items-end gap-2 pt-2">
              {data.last7Days.map((day) => {
                const heightPct = Math.max(
                  8,
                  Math.round((day.visits / maxDayVisits) * 100)
                );
                const label = `${day.date.slice(8, 10)}/${day.date.slice(5, 7)}`;
                const isToday = day.date === data.today;
                return (
                  <div
                    key={day.date}
                    className="flex flex-col items-center gap-1"
                  >
                    <span className="text-[11px] font-extrabold text-slate-700">
                      {day.visits}
                    </span>
                    <div className="flex h-24 w-full items-end justify-center rounded-lg bg-slate-200/60 p-1">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-[28px] rounded-md transition-all ${
                          isToday ? "bg-indigo-600" : "bg-blue-400"
                        }`}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-semibold ${
                        isToday ? "text-indigo-700" : "text-slate-500"
                      }`}
                    >
                      {label}
                    </span>
                    <span className="text-[10px] text-emerald-600">
                      {day.scans} QR
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tỷ lệ thiết bị Điện thoại vs PC */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-700">
              <Smartphone className="h-4 w-4 text-blue-600" />
              <span>
                Điện thoại: <strong>{data.mobileVisits}</strong> ({mobilePct}%)
              </span>
            </div>
            <div className="flex items-center gap-2 font-semibold text-slate-700">
              <Monitor className="h-4 w-4 text-slate-600" />
              <span>
                Máy tính (PC): <strong>{data.desktopVisits}</strong> ({desktopPct}
                %)
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
