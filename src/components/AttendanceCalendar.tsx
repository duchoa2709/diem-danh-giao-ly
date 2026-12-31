"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { AttendanceScheduleConfig, CatechismAttendance } from "@/types";

interface AttendanceCalendarProps {
  classNameLabel?: string;
  records: CatechismAttendance[];
  scheduleConfig?: AttendanceScheduleConfig;
  editable?: boolean;
  selectedDate?: string | null;
  onSelectDate?: (info: {
    dateStr: string;
    record?: CatechismAttendance;
    holidayReason?: string;
  }) => void;
}

function getTodayVietnam(): string {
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
}

export default function AttendanceCalendar({
  classNameLabel,
  records,
  scheduleConfig,
  editable = false,
  selectedDate = null,
  onSelectDate,
}: AttendanceCalendarProps) {
  const todayStr = useMemo(() => getTodayVietnam(), []);
  const [initYear, initMonth] = todayStr.split("-").map(Number);

  const [viewYear, setViewYear] = useState(initYear);
  const [viewMonth, setViewMonth] = useState(initMonth); // 1..12

  const allowedWeekdays = scheduleConfig?.allowedWeekdays || [3, 0];
  const holidayByDate = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of scheduleConfig?.holidays || []) {
      map.set(h.date, h.reason || "Nghỉ học");
    }
    return map;
  }, [scheduleConfig]);

  const recordByDate = useMemo(() => {
    const map = new Map<string, CatechismAttendance>();
    for (const r of records) {
      if (!map.has(r.ngay)) {
        map.set(r.ngay, r);
      }
    }
    return map;
  }, [records]);

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Tính các ô trong tháng (bắt đầu từ Thứ 2 -> Chủ Nhật)
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
  const firstDayOfWeek = new Date(
    Date.UTC(viewYear, viewMonth - 1, 1)
  ).getUTCDay(); // 0=CN, 1=T2...
  const leadingEmpty = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

  const cells: Array<{
    day: number;
    dateStr: string;
    weekday: number;
    isScheduled: boolean;
    holidayReason?: string;
    record?: CatechismAttendance;
    isFuture: boolean;
    isToday: boolean;
  }> = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${viewYear}-${String(viewMonth).padStart(2, "0")}-${String(
      d
    ).padStart(2, "0")}`;
    const weekday = new Date(
      Date.UTC(viewYear, viewMonth - 1, d)
    ).getUTCDay();
    const isScheduled = allowedWeekdays.includes(weekday);
    const holidayReason = holidayByDate.get(dateStr);
    const record = recordByDate.get(dateStr);

    cells.push({
      day: d,
      dateStr,
      weekday,
      isScheduled,
      holidayReason,
      record,
      isFuture: dateStr > todayStr,
      isToday: dateStr === todayStr,
    });
  }

  // Thống kê trong tháng (đến hôm nay)
  const scheduledUpToToday = cells.filter(
    (c) => c.isScheduled && !c.holidayReason && !c.isFuture
  );
  const presentCount = scheduledUpToToday.filter(
    (c) => c.record?.trangThai === "Có mặt"
  ).length;
  const excusedCount = scheduledUpToToday.filter(
    (c) => c.record?.trangThai === "Có phép"
  ).length;
  const unexcusedCount = scheduledUpToToday.filter(
    (c) => c.record?.trangThai === "Không phép"
  ).length;
  const holidaysInMonth = cells.filter((c) => c.holidayReason);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-2.5 sm:p-4">
      {/* Header Tháng + Nút chuyển tháng */}
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={goPrevMonth}
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
          title="Tháng trước"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="text-center">
          <div className="text-sm font-extrabold text-slate-900">
            Tháng {viewMonth}/{viewYear}
          </div>
          {classNameLabel && (
            <div className="text-[11px] font-medium text-slate-500">
              Lớp {classNameLabel}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={goNextMonth}
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
          title="Tháng sau"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Tiêu đề T2 -> CN */}
      <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-bold text-slate-500">
        <span>T2</span>
        <span>T3</span>
        <span>T4</span>
        <span>T5</span>
        <span>T6</span>
        <span>T7</span>
        <span className="text-red-600">CN</span>
      </div>

      {/* Lưới lịch tháng */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {Array.from({ length: leadingEmpty }).map((_, i) => (
          <div key={`empty-${i}`} className="min-h-[46px] sm:min-h-[54px]" />
        ))}

        {cells.map((c) => {
          let badge: React.ReactNode = null;

          if (c.holidayReason) {
            badge = (
              <span
                title={`Lịch nghỉ: ${c.holidayReason}`}
                className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800"
              >
                Nghỉ
              </span>
            );
          } else if (c.record) {
            const st = c.record.trangThai;
            const badgeClass =
              st === "Có mặt"
                ? "bg-emerald-600 text-white"
                : st === "Có phép"
                ? "bg-blue-600 text-white"
                : "bg-red-600 text-white";
            badge = (
              <span
                title={`${st} (${c.record.gio})`}
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${badgeClass}`}
              >
                GL
              </span>
            );
          } else if (c.isScheduled && !c.isFuture) {
            badge = (
              <span
                title="Chưa điểm danh"
                className="rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-400"
              >
                GL
              </span>
            );
          } else if (c.isScheduled && c.isFuture) {
            badge = (
              <span
                title="Buổi học sắp tới"
                className="rounded-md border border-dashed border-sky-300 bg-sky-50/50 px-1.5 py-0.5 text-[10px] font-bold text-sky-500"
              >
                GL
              </span>
            );
          }

          const isSelected = editable && selectedDate === c.dateStr;
          return (
            <div
              key={c.dateStr}
              role={editable ? "button" : undefined}
              tabIndex={editable ? 0 : undefined}
              onClick={
                editable && onSelectDate
                  ? () =>
                      onSelectDate({
                        dateStr: c.dateStr,
                        record: c.record,
                        holidayReason: c.holidayReason,
                      })
                  : undefined
              }
              onKeyDown={
                editable && onSelectDate
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectDate({
                          dateStr: c.dateStr,
                          record: c.record,
                          holidayReason: c.holidayReason,
                        });
                      }
                    }
                  : undefined
              }
              title={
                editable
                  ? `Bấm để sửa điểm danh ngày ${c.day}/${viewMonth}/${viewYear}`
                  : c.holidayReason
                  ? `Có lịch nghỉ: ${c.holidayReason}`
                  : c.record
                  ? `${c.record.trangThai} (${c.record.gio})`
                  : c.isScheduled
                  ? "Ngày học giáo lý theo lịch"
                  : ""
              }
              className={`flex min-h-[46px] flex-col items-center justify-between rounded-xl border p-1 transition sm:min-h-[54px] sm:p-1.5 ${
                editable
                  ? "cursor-pointer hover:border-blue-400 hover:bg-blue-50/50 active:scale-95"
                  : ""
              } ${
                isSelected
                  ? "border-blue-600 bg-blue-50 ring-2 ring-blue-500"
                  : c.holidayReason
                  ? "border-amber-300 bg-amber-50/60"
                  : c.isToday
                  ? "border-blue-500 bg-blue-50/40 ring-1 ring-blue-400"
                  : c.isScheduled && c.isFuture
                  ? "border-dashed border-sky-300 bg-white"
                  : c.isScheduled
                  ? "border-sky-200 bg-white"
                  : "border-slate-200/80 bg-slate-50/40"
              }`}
            >
              <span
                className={`text-xs font-bold ${
                  c.weekday === 0
                    ? "text-red-600"
                    : c.isToday
                    ? "text-blue-700"
                    : "text-slate-700"
                }`}
              >
                {c.day}
              </span>
              <div className="mt-1 flex items-center justify-center">
                {badge}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tóm tắt trong tháng */}
      <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <div>
          Trong tháng (đến hôm nay):{" "}
          <strong>
            Giáo lý: có mặt {presentCount}/{scheduledUpToToday.length} buổi theo
            lịch
          </strong>
          {(excusedCount > 0 || unexcusedCount > 0) && (
            <span className="text-slate-500">
              {" "}
              (Có phép: {excusedCount}, Không phép: {unexcusedCount})
            </span>
          )}
        </div>

        {holidaysInMonth.length > 0 && (
          <div className="text-[11px] text-amber-800">
            <strong>Lịch nghỉ trong tháng:</strong>{" "}
            {holidaysInMonth
              .map((h) => `${h.day}/${viewMonth} (${h.holidayReason})`)
              .join(" • ")}
          </div>
        )}

        {/* Chú thích màu sắc */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
            Có mặt
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" />
            Có phép
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-600" />
            Không phép
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-amber-400 bg-amber-100" />
            Có lịch nghỉ
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-sky-400 bg-white" />
            Sắp tới
          </span>
        </div>
      </div>
    </div>
  );
}
