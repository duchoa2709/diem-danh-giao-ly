"use client";

import { useEffect, useState } from "react";
import {
  CalendarDays,
  CalendarOff,
  Check,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type { AttendanceScheduleConfig, HolidayEntry } from "@/types";

interface AttendanceSchedulePanelProps {
  onFeedback: (fb: { type: "success" | "warning" | "error"; text: string }) => void;
  onUpdated?: () => void;
}

const WEEKDAY_BUTTONS = [
  { id: 1, short: "T2", full: "Thứ 2" },
  { id: 2, short: "T3", full: "Thứ 3" },
  { id: 3, short: "T4", full: "Thứ 4" },
  { id: 4, short: "T5", full: "Thứ 5" },
  { id: 5, short: "T6", full: "Thứ 6" },
  { id: 6, short: "T7", full: "Thứ 7" },
  { id: 0, short: "CN", full: "Chúa Nhật" },
];

export default function AttendanceSchedulePanel({
  onFeedback,
  onUpdated,
}: AttendanceSchedulePanelProps) {
  const [selectedDays, setSelectedDays] = useState<number[]>([3, 0]);
  const [holidays, setHolidays] = useState<HolidayEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingDays, setSavingDays] = useState(false);

  // Form thêm lịch nghỉ
  const [newHolidayDate, setNewHolidayDate] = useState("");
  const [newHolidayReason, setNewHolidayReason] = useState("");
  const [addingHoliday, setAddingHoliday] = useState(false);

  // Sửa lịch nghỉ inline
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editReason, setEditReason] = useState("");

  const loadConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/attendance-schedule", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const cfg = data.config as AttendanceScheduleConfig;
        setSelectedDays(cfg.allowedWeekdays || [3, 0]);
        setHolidays(cfg.holidays || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  const toggleDay = (dayId: number) => {
    setSelectedDays((prev) => {
      if (prev.includes(dayId)) {
        return prev.filter((d) => d !== dayId);
      }
      if (prev.length >= 2) {
        // Giữ tối đa 2 ngày: thay ngày đầu tiên
        return [prev[1], dayId];
      }
      return [...prev, dayId];
    });
  };

  const handleSaveDays = async () => {
    if (selectedDays.length === 0) {
      onFeedback({
        type: "error",
        text: "Vui lòng chọn ít nhất 1 ngày (tối đa 2 ngày) trong tuần.",
      });
      return;
    }
    setSavingDays(true);
    try {
      const res = await fetch("/api/admin/attendance-schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allowedWeekdays: selectedDays }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text: data.error || "Lỗi lưu lịch ngày điểm danh.",
        });
        return;
      }
      setSelectedDays(data.config.allowedWeekdays || []);
      onUpdated?.();
      onFeedback({
        type: "success",
        text: "Đã lưu 2 ngày điểm danh giáo lý trong tuần!",
      });
    } finally {
      setSavingDays(false);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate) return;
    setAddingHoliday(true);
    try {
      const res = await fetch("/api/admin/attendance-schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: newHolidayDate,
          reason: newHolidayReason.trim() || "Nghỉ học giáo lý",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text: data.error || "Không thể thêm lịch nghỉ.",
        });
        return;
      }
      setHolidays(data.config.holidays || []);
      setNewHolidayDate("");
      setNewHolidayReason("");
      onUpdated?.();
      onFeedback({ type: "success", text: "Đã thêm ngày nghỉ vào lịch!" });
    } finally {
      setAddingHoliday(false);
    }
  };

  const startEdit = (item: HolidayEntry) => {
    setEditingId(item.id);
    setEditDate(item.date);
    setEditReason(item.reason);
  };

  const handleSaveEdit = async (id: string) => {
    const res = await fetch("/api/admin/attendance-schedule", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, date: editDate, reason: editReason }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback({ type: "error", text: data.error || "Lỗi sửa lịch nghỉ." });
      return;
    }
    setHolidays(data.config.holidays || []);
    setEditingId(null);
    onUpdated?.();
    onFeedback({ type: "success", text: "Đã cập nhật lịch nghỉ." });
  };

  const handleDeleteHoliday = async (id: string) => {
    const res = await fetch(
      `/api/admin/attendance-schedule?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      onFeedback({ type: "error", text: data.error || "Lỗi xóa lịch nghỉ." });
      return;
    }
    setHolidays(data.config.holidays || []);
    onUpdated?.();
    onFeedback({ type: "success", text: "Đã xóa ngày nghỉ." });
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
          <CalendarDays className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">
            Lịch mở điểm danh (2 ngày/tuần) &amp; Lịch nghỉ lễ/Tết
          </h2>
          <p className="text-xs text-slate-500">
            Ngoài 2 ngày đã chọn hoặc vào ngày có lịch nghỉ, chức năng điểm danh
            sẽ tự động tạm khóa
          </p>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-slate-400">Đang tải cài đặt lịch điểm danh...</p>
      ) : (
        <div className="space-y-5">
          {/* Chọn 2 ngày học trong tuần */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-900">
                Chọn 2 ngày trong tuần được phép điểm danh:
              </span>
              <span className="text-[11px] font-semibold text-emerald-700">
                Đã chọn {selectedDays.length}/2 ngày
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_BUTTONS.map((day) => {
                const active = selectedDays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => toggleDay(day.id)}
                    className={`rounded-xl border py-2 text-xs font-extrabold transition ${
                      active
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void handleSaveDays()}
              disabled={savingDays}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingDays ? "Đang lưu..." : "Lưu lịch học"}
            </button>
          </div>

          {/* Quản lý Lịch nghỉ (Nghỉ Tết, Nghỉ lễ...) */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <CalendarOff className="h-4 w-4 text-amber-600" />
              <span>Danh sách ngày nghỉ (tự động báo &quot;Có lịch nghỉ&quot;)</span>
            </div>

            <form
              onSubmit={handleAddHoliday}
              className="mb-3 flex flex-col gap-2 rounded-2xl border border-dashed border-amber-300 bg-amber-50/40 p-3 sm:flex-row sm:items-center"
            >
              <input
                type="date"
                required
                value={newHolidayDate}
                onChange={(e) => setNewHolidayDate(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
              />
              <input
                type="text"
                value={newHolidayReason}
                onChange={(e) => setNewHolidayReason(e.target.value)}
                placeholder="Lý do nghỉ (VD: Nghỉ Tết Nguyên Đán, Lễ Bổn Mạng...)"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={addingHoliday}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500 px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-amber-600 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                {addingHoliday ? "Đang thêm..." : "Thêm ngày nghỉ"}
              </button>
            </form>

            {holidays.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
                Chưa có ngày nghỉ nào được thiết lập.
              </p>
            ) : (
              <div className="space-y-2">
                {holidays.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2"
                  >
                    {editingId === item.id ? (
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs font-bold"
                        />
                        <input
                          type="text"
                          value={editReason}
                          onChange={(e) => setEditReason(e.target.value)}
                          placeholder="Lý do nghỉ"
                          className="min-w-[160px] flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveEdit(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Lưu
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600"
                        >
                          <X className="h-3.5 w-3.5" />
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2.5">
                          <span className="rounded-lg bg-amber-500 px-2 py-0.5 font-mono text-xs font-extrabold text-white">
                            {item.date}
                          </span>
                          <span className="text-xs font-bold text-slate-800">
                            {item.reason}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Sửa lý do / ngày nghỉ"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteHoliday(item.id)}
                            className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                            title="Xóa ngày nghỉ"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
