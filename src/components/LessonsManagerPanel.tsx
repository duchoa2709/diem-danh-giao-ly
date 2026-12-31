"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  Check,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { LessonItem, Semester } from "@/types";

export interface PendingLessonItem {
  localId: string;
  tenBaiHoc: string;
  hocKy: Semester;
}

interface LessonsManagerPanelProps {
  onFeedback: (fb: { type: "success" | "warning" | "error"; text: string }) => void;
  onChanged?: () => void;
  pendingLessons?: PendingLessonItem[];
  onAddPendingLesson?: (tenBaiHoc: string, hocKy: Semester) => void;
  onRemovePendingLesson?: (localId: string) => void;
  syncVersion?: number;
}

export default function LessonsManagerPanel({
  onFeedback,
  onChanged,
  pendingLessons = [],
  onAddPendingLesson,
  onRemovePendingLesson,
  syncVersion = 0,
}: LessonsManagerPanelProps) {
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSemester, setFilterSemester] = useState<"ALL" | Semester>("ALL");

  // Form thêm mới
  const [newName, setNewName] = useState("");
  const [newSemester, setNewSemester] = useState<Semester>("HK1");
  const [adding, setAdding] = useState(false);

  // Sửa inline
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSemester, setEditSemester] = useState<Semester>("HK1");

  const loadLessons = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/lessons", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setLessons((data.lessons || []) as LessonItem[]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLessons();
  }, [syncVersion]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;

    // Kiểm tra trùng với danh sách đã lưu hoặc danh sách đang chờ đồng bộ
    const dupSaved = lessons.some(
      (l) =>
        l.hocKy === newSemester &&
        l.tenBaiHoc.trim().toLowerCase() === cleanName.toLowerCase()
    );
    const dupPending = pendingLessons.some(
      (l) =>
        l.hocKy === newSemester &&
        l.tenBaiHoc.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (dupSaved || dupPending) {
      onFeedback({
        type: "warning",
        text: `Bài học "${cleanName}" đã có trong ${
          newSemester === "HK1" ? "Học kì 1" : "Học kì 2"
        }.`,
      });
      return;
    }

    // Lưu tạm tức thì vào hàng đợi trên máy -> đồng bộ 1 lần qua bong bóng góc phải
    if (onAddPendingLesson) {
      onAddPendingLesson(cleanName, newSemester);
      setNewName("");
      return;
    }

    setAdding(true);
    try {
      const res = await fetch("/api/admin/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenBaiHoc: cleanName, hocKy: newSemester }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({ type: "error", text: data.error || "Không thể thêm bài học." });
        return;
      }
      setLessons(data.lessons || []);
      setNewName("");
      onChanged?.();
      onFeedback({
        type: "success",
        text: `Đã thêm "${data.lesson.tenBaiHoc}" (${
          data.lesson.hocKy === "HK1" ? "Học kì 1" : "Học kì 2"
        }).`,
      });
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (item: LessonItem) => {
    setEditingId(item.id);
    setEditName(item.tenBaiHoc);
    setEditSemester(item.hocKy);
  };

  const handleSaveEdit = async (id: string) => {
    const res = await fetch("/api/admin/lessons", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, tenBaiHoc: editName.trim(), hocKy: editSemester }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback({ type: "error", text: data.error || "Lỗi cập nhật bài học." });
      return;
    }
    setLessons(data.lessons || []);
    setEditingId(null);
    onChanged?.();
    onFeedback({ type: "success", text: "Đã cập nhật bài học / cột điểm." });
  };

  const handleDelete = async (item: LessonItem) => {
    const res = await fetch(
      `/api/admin/lessons?id=${encodeURIComponent(item.id)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      onFeedback({ type: "error", text: data.error || "Lỗi xóa bài học." });
      return;
    }
    setLessons(data.lessons || []);
    onChanged?.();
    onFeedback({ type: "success", text: `Đã xóa "${item.tenBaiHoc}".` });
  };

  const visiblePendingLessons =
    filterSemester === "ALL"
      ? pendingLessons
      : pendingLessons.filter((l) => l.hocKy === filterSemester);

  const visibleLessons =
    filterSemester === "ALL"
      ? lessons
      : lessons.filter((l) => l.hocKy === filterSemester);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Quản lý bài học / Cột điểm (Học kì 1 &amp; 2)
            </h2>
            <p className="text-xs text-slate-500">
              Thêm, sửa, xóa danh sách bài học hiển thị trong menu chọn khi ghi điểm
            </p>
          </div>
        </div>

        {/* Bộ lọc học kì */}
        <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold">
          {(
            [
              { key: "ALL", label: `Tất cả (${lessons.length})` },
              {
                key: "HK1",
                label: `HK1 (${lessons.filter((l) => l.hocKy === "HK1").length})`,
              },
              {
                key: "HK2",
                label: `HK2 (${lessons.filter((l) => l.hocKy === "HK2").length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterSemester(tab.key)}
              className={`rounded-lg px-2.5 py-1 transition ${
                filterSemester === tab.key
                  ? "bg-white text-amber-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Form thêm bài học mới */}
      <form
        onSubmit={handleAdd}
        className="mb-4 flex flex-col gap-2 rounded-2xl border border-dashed border-amber-300 bg-amber-50/40 p-3 sm:flex-row sm:items-center"
      >
        <select
          value={newSemester}
          onChange={(e) => setNewSemester(e.target.value as Semester)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 focus:border-amber-500 focus:outline-none"
        >
          <option value="HK1">Học kì 1</option>
          <option value="HK2">Học kì 2</option>
        </select>
        <input
          type="text"
          required
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Tên bài học / Cột điểm (VD: Bài 4 - Mười Điều Răn, Kiểm tra 15p...)"
          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={adding}
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-600 disabled:opacity-60"
        >
          <Plus className="h-3.5 w-3.5" />
          {adding
            ? "Đang thêm..."
            : onAddPendingLesson
            ? "Lưu tạm bài học"
            : "Thêm bài học"}
        </button>
      </form>

      {/* Danh sách bài học đang lưu tạm chờ đồng bộ */}
      {visiblePendingLessons.length > 0 && (
        <div className="mb-3 space-y-1.5 rounded-2xl border border-blue-200 bg-blue-50/50 p-2.5">
          <div className="px-1 text-[11px] font-bold text-blue-800">
            Bài học mới đang lưu tạm trên máy ({visiblePendingLessons.length}) — bấm bong bóng góc phải để đồng bộ lên hệ thống
          </div>
          {visiblePendingLessons.map((item) => (
            <div
              key={item.localId}
              className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-white px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                  Lưu tạm
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                    item.hocKy === "HK1"
                      ? "bg-blue-100 text-blue-700"
                      : "bg-violet-100 text-violet-700"
                  }`}
                >
                  {item.hocKy === "HK1" ? "Học kì 1" : "Học kì 2"}
                </span>
                <span className="text-xs font-bold text-slate-800">
                  {item.tenBaiHoc}
                </span>
              </div>
              {onRemovePendingLesson && (
                <button
                  type="button"
                  onClick={() => onRemovePendingLesson(item.localId)}
                  className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                  title="Xóa khỏi danh sách tạm"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Danh sách bài học */}
      {loading ? (
        <p className="text-xs text-slate-400">Đang tải danh sách bài học...</p>
      ) : visibleLessons.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
          Chưa có bài học nào trong mục này.
        </p>
      ) : (
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {visibleLessons.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
            >
              {editingId === item.id ? (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <select
                    value={editSemester}
                    onChange={(e) => setEditSemester(e.target.value as Semester)}
                    className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs font-bold"
                  >
                    <option value="HK1">Học kì 1</option>
                    <option value="HK2">Học kì 2</option>
                  </select>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="min-w-[180px] flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveEdit(item.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    Hủy
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                        item.hocKy === "HK1"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-violet-100 text-violet-700"
                      }`}
                    >
                      {item.hocKy === "HK1" ? "Học kì 1" : "Học kì 2"}
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      {item.tenBaiHoc}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                      title="Sửa bài học"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                      title="Xóa bài học"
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
  );
}
