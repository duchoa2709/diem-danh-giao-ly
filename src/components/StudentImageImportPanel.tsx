"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { Student } from "@/types";

interface StudentImageImportPanelProps {
  onFeedback: (fb: { type: "success" | "warning" | "error"; text: string }) => void;
  onSaved?: () => void;
}

interface QueuedImage {
  id: string;
  name: string;
  dataUrl: string;
  status: "pending" | "processing" | "done" | "error";
  extractedCount: number;
  errorMessage?: string;
}

interface DraftStudent extends Student {
  _sourceImage?: string;
}

const STUDENTS_CACHE_KEY = "gl_students_cache_v1";

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function toDateInputValue(val?: string): string {
  if (!val) return "";
  const s = val.trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return "";
}

function fromDateInputValue(iso: string): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export default function StudentImageImportPanel({
  onFeedback,
  onSaved,
}: StudentImageImportPanelProps) {
  const [queuedImages, setQueuedImages] = useState<QueuedImage[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [progressInfo, setProgressInfo] = useState<{
    current: number;
    total: number;
    currentName: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const cancelQueueRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Popup xác nhận & chỉnh sửa sau khi AI trích xuất thành công
  const [showConfirmPopup, setShowConfirmPopup] = useState(false);
  const [showImageInPopup, setShowImageInPopup] = useState(true);
  const [activePopupImageId, setActivePopupImageId] = useState<string | null>(
    null
  );
  const [draftStudents, setDraftStudents] = useState<DraftStudent[]>([]);
  const [existingStudents, setExistingStudents] = useState<Student[]>([]);
  const [loadedExisting, setLoadedExisting] = useState(false);

  useEffect(() => {
    void loadExistingStudents();
  }, []);

  const loadExistingStudents = async (): Promise<Student[]> => {
    try {
      const res = await fetch("/api/admin/students", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list = (data.students || []) as Student[];
        setExistingStudents(list);
        setLoadedExisting(true);
        try {
          localStorage.setItem(STUDENTS_CACHE_KEY, JSON.stringify(list));
        } catch {
          // ignore
        }
        return list;
      }
    } catch {
      // ignore
    }
    return existingStudents;
  };

  // Phân tích trùng lặp trực tiếp (trùng trong các ảnh vừa đọc & trùng với danh sách đã lưu)
  const duplicateAnalysis = useMemo(() => {
    const existingByCode = new Map<string, Student>();
    const existingByNameDob = new Map<string, Student>();

    for (const s of existingStudents) {
      const c = normalizeCode(s.maThe);
      if (c) existingByCode.set(c, s);
      const n = normalizeName(s.hoTen);
      const dob = (s.ngaySinh || "").trim();
      if (n && dob) {
        existingByNameDob.set(`${n}|${dob}`, s);
      }
    }

    const batchCodeCount = new Map<string, number>();
    for (const row of draftStudents) {
      const c = normalizeCode(row.maThe);
      if (c) {
        batchCodeCount.set(c, (batchCodeCount.get(c) || 0) + 1);
      }
    }

    const seenBatchCodes = new Set<string>();
    const batchDuplicateCodes = new Set<string>();
    const dbDuplicateCodes = new Set<string>();
    let batchExtraCount = 0;
    let dbDuplicateCount = 0;
    let sameNameDobCount = 0;

    const rowFlags = draftStudents.map((row) => {
      const c = normalizeCode(row.maThe);
      const isDuplicateInBatch = Boolean(c && (batchCodeCount.get(c) || 0) > 1);
      let isExtraBatchDuplicate = false;
      if (isDuplicateInBatch && c) {
        batchDuplicateCodes.add(row.maThe.trim());
        if (seenBatchCodes.has(c)) {
          isExtraBatchDuplicate = true;
          batchExtraCount += 1;
        } else {
          seenBatchCodes.add(c);
        }
      }

      const existingMatch = c ? existingByCode.get(c) || null : null;
      if (existingMatch && !isExtraBatchDuplicate) {
        dbDuplicateCount += 1;
        dbDuplicateCodes.add(row.maThe.trim());
      }

      let sameNameDobMatch: Student | null = null;
      if (!existingMatch) {
        const n = normalizeName(row.hoTen);
        const dob = (row.ngaySinh || "").trim();
        if (n && dob) {
          const found = existingByNameDob.get(`${n}|${dob}`) || null;
          if (found) {
            sameNameDobMatch = found;
            sameNameDobCount += 1;
          }
        }
      }

      return {
        isDuplicateInBatch,
        isExtraBatchDuplicate,
        existingMatch,
        sameNameDobMatch,
      };
    });

    return {
      rowFlags,
      batchExtraCount,
      batchDuplicateCodes: Array.from(batchDuplicateCodes),
      dbDuplicateCount,
      dbDuplicateCodes: Array.from(dbDuplicateCodes),
      sameNameDobCount,
      hasAnyDuplicate:
        batchExtraCount > 0 || dbDuplicateCount > 0 || sameNameDobCount > 0,
    };
  }, [draftStudents, existingStudents]);

  /**
   * Tự động thu gọn & nén ảnh trên trình duyệt (tối đa 1600px, JPEG 0.85)
   * để ảnh chụp điện thoại 5-10MB chỉ còn ~200-350KB -> không bị lỗi quá dung lượng 4.5MB trên Vercel và AI đọc nhanh gấp 4 lần.
   */
  const compressImageFile = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh."));
      reader.onload = () => {
        const dataUrl = typeof reader.result === "string" ? reader.result : "";
        if (!dataUrl) {
          reject(new Error("Dữ liệu ảnh trống."));
          return;
        }
        const img = new Image();
        img.onerror = () => resolve(dataUrl);
        img.onload = () => {
          const maxDim = 1600;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    // Reset input để có thể chọn lại cùng tệp nếu cần
    e.target.value = "";
    if (files.length === 0) return;

    const added: QueuedImage[] = [];
    const skippedMessages: string[] = [];

    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        skippedMessages.push(`${file.name} (không phải hình ảnh)`);
        continue;
      }
      if (file.size > 15 * 1024 * 1024) {
        skippedMessages.push(`${file.name} (vượt quá 15MB)`);
        continue;
      }
      try {
        const compressed = await compressImageFile(file);
        added.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          dataUrl: compressed,
          status: "pending",
          extractedCount: 0,
        });
      } catch {
        skippedMessages.push(`${file.name} (lỗi nén ảnh)`);
      }
    }

    if (added.length > 0) {
      setQueuedImages((prev) => [...prev, ...added]);
      if (!activePopupImageId) {
        setActivePopupImageId(added[0].id);
      }
    }

    if (skippedMessages.length > 0) {
      onFeedback({
        type: "warning",
        text: `Đã bỏ qua ${skippedMessages.length} tệp không hợp lệ: ${skippedMessages.slice(0, 2).join(", ")}${skippedMessages.length > 2 ? "..." : ""}`,
      });
    }
  };

  const removeQueuedImage = (id: string) => {
    if (extracting) return;
    setQueuedImages((prev) => prev.filter((img) => img.id !== id));
    if (activePopupImageId === id) {
      setActivePopupImageId(null);
    }
  };

  const clearAllImages = () => {
    if (extracting) return;
    setQueuedImages([]);
    setActivePopupImageId(null);
  };

  const extractSingleImageApi = async (
    imageDataUrl: string
  ): Promise<{ students?: Student[]; error?: string }> => {
    const res = await fetch("/api/admin/extract-students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageDataUrl }),
    });
    const rawText = await res.text();
    let data: { students?: Student[]; error?: string } = {};
    try {
      data = JSON.parse(rawText);
    } catch {
      return {
        error:
          res.status === 413
            ? "Ảnh vượt quá giới hạn dung lượng của server (413)."
            : res.status === 504
            ? "AI xử lý quá thời gian chờ (504). Vui lòng thử lại."
            : `Lỗi máy chủ (HTTP ${res.status}): ${rawText.slice(0, 120)}`,
      };
    }
    if (!res.ok) {
      return {
        error:
          data.error ||
          `Không thể trích xuất thông tin từ ảnh (HTTP ${res.status}).`,
      };
    }
    return { students: data.students || [] };
  };

  const processQueue = async (targetIds?: string[]) => {
    const toProcess = queuedImages.filter((img) =>
      targetIds
        ? targetIds.includes(img.id)
        : img.status === "pending" || img.status === "error"
    );

    if (toProcess.length === 0) {
      onFeedback({
        type: "warning",
        text: "Không có ảnh nào đang chờ xử lý. Hãy chọn thêm ảnh hoặc mở lại popup xem kết quả.",
      });
      return;
    }

    // Làm mới danh sách học viên hiện có trước khi đối chiếu trùng lặp
    const latestExisting = await loadExistingStudents();
    const existingCodeSet = new Set(
      latestExisting.map((s) => normalizeCode(s.maThe)).filter(Boolean)
    );

    cancelQueueRef.current = false;
    setExtracting(true);

    let totalNewExtracted = 0;
    let successImages = 0;
    let errorImages = 0;
    let stoppedEarly = false;
    const accumulated: DraftStudent[] = [...draftStudents];

    try {
      for (let i = 0; i < toProcess.length; i++) {
        if (cancelQueueRef.current) {
          stoppedEarly = true;
          break;
        }

        const item = toProcess[i];
        setProgressInfo({
          current: i + 1,
          total: toProcess.length,
          currentName: item.name,
        });

        setQueuedImages((prev) =>
          prev.map((img) =>
            img.id === item.id
              ? { ...img, status: "processing", errorMessage: undefined }
              : img
          )
        );

        try {
          const result = await extractSingleImageApi(item.dataUrl);
          if (result.error) {
            errorImages += 1;
            setQueuedImages((prev) =>
              prev.map((img) =>
                img.id === item.id
                  ? { ...img, status: "error", errorMessage: result.error }
                  : img
              )
            );
          } else {
            const list = (result.students || []).map((st) => ({
              ...st,
              _sourceImage: item.name,
            }));
            successImages += 1;
            totalNewExtracted += list.length;
            accumulated.push(...list);

            setDraftStudents([...accumulated]);
            setQueuedImages((prev) =>
              prev.map((img) =>
                img.id === item.id
                  ? { ...img, status: "done", extractedCount: list.length }
                  : img
              )
            );
          }
        } catch (err) {
          errorImages += 1;
          const msg =
            err instanceof Error ? err.message : "Lỗi kết nối khi gọi AI.";
          setQueuedImages((prev) =>
            prev.map((img) =>
              img.id === item.id
                ? { ...img, status: "error", errorMessage: msg }
                : img
            )
          );
        }

        // Nghỉ nhẹ 600ms giữa các ảnh để xử lý từ từ, tránh quá tải Gemini API (429/503)
        if (i < toProcess.length - 1 && !cancelQueueRef.current) {
          await new Promise((r) => setTimeout(r, 600));
        }
      }
    } finally {
      setExtracting(false);
      setProgressInfo(null);
    }

    // Kiểm tra trùng lặp trên toàn bộ danh sách vừa tích lũy
    const batchSeen = new Set<string>();
    const batchDupCodes = new Set<string>();
    const dbDupCodes = new Set<string>();
    for (const row of accumulated) {
      const c = normalizeCode(row.maThe);
      if (!c) continue;
      if (batchSeen.has(c)) {
        batchDupCodes.add(row.maThe.trim());
      } else {
        batchSeen.add(c);
      }
      if (existingCodeSet.has(c)) {
        dbDupCodes.add(row.maThe.trim());
      }
    }

    if (accumulated.length > 0) {
      setActivePopupImageId((prev) => prev || toProcess[0]?.id || null);
      setShowImageInPopup(true);
      setShowConfirmPopup(true);
    }

    // Thông báo tổng kết + cảnh báo trùng lặp rõ ràng
    const dupNotes: string[] = [];
    if (batchDupCodes.size > 0) {
      dupNotes.push(
        `${batchDupCodes.size} mã bị lặp giữa các ảnh (${Array.from(batchDupCodes).slice(0, 3).join(", ")}${batchDupCodes.size > 3 ? "..." : ""})`
      );
    }
    if (dbDupCodes.size > 0) {
      dupNotes.push(
        `${dbDupCodes.size} em đã tồn tại trong hệ thống (${Array.from(dbDupCodes).slice(0, 3).join(", ")}${dbDupCodes.size > 3 ? "..." : ""})`
      );
    }

    if (dupNotes.length > 0) {
      onFeedback({
        type: "warning",
        text: `Đã đọc xong ${successImages}/${toProcess.length} ảnh (${totalNewExtracted} học viên). Phát hiện trùng lặp: ${dupNotes.join(" và ")} — hãy kiểm tra trong bảng xác nhận!`,
      });
    } else if (errorImages > 0 && successImages === 0) {
      onFeedback({
        type: "error",
        text: `Không thể trích xuất ${errorImages} ảnh. Vui lòng xem chi tiết lỗi trên từng ảnh và bấm thử lại.`,
      });
    } else if (stoppedEarly) {
      onFeedback({
        type: "warning",
        text: `Đã tạm dừng hàng đợi sau khi đọc ${successImages} ảnh (${totalNewExtracted} học viên). Bạn có thể tiếp tục các ảnh còn lại sau.`,
      });
    } else if (totalNewExtracted === 0) {
      onFeedback({
        type: "warning",
        text: "AI không tìm thấy dòng học viên nào trong các ảnh đã chọn.",
      });
    } else {
      onFeedback({
        type: "success",
        text: `Đã trích xuất xong ${successImages} ảnh với tổng cộng ${totalNewExtracted} học viên${errorImages > 0 ? ` (${errorImages} ảnh lỗi)` : ""}.`,
      });
    }
  };

  const stopQueue = () => {
    cancelQueueRef.current = true;
  };

  const updateDraftField = (
    index: number,
    field: keyof Student,
    value: string
  ) => {
    setDraftStudents((prev) =>
      prev.map((row, idx) =>
        idx === index ? { ...row, [field]: value } : row
      )
    );
  };

  const addEmptyRow = () => {
    setDraftStudents((prev) => [
      ...prev,
      {
        maThe: "",
        tenThanh: "",
        hoTen: "",
        ngaySinh: "",
        gioiTinh: "",
        lop: "",
        sdtPhuHuynh: "",
      },
    ]);
  };

  const openManualPopup = () => {
    if (draftStudents.length === 0) {
      addEmptyRow();
    }
    setShowConfirmPopup(true);
  };

  const removeRow = (index: number) => {
    setDraftStudents((prev) => prev.filter((_, idx) => idx !== index));
  };

  const removeBatchDuplicates = () => {
    const seen = new Set<string>();
    let removed = 0;
    setDraftStudents((prev) =>
      prev.filter((row) => {
        const c = normalizeCode(row.maThe);
        if (!c) return true;
        if (seen.has(c)) {
          removed += 1;
          return false;
        }
        seen.add(c);
        return true;
      })
    );
    if (removed > 0) {
      onFeedback({
        type: "success",
        text: `Đã tự động bỏ ${removed} dòng bị trùng mã giữa các ảnh.`,
      });
    }
  };

  const removeExistingDuplicates = () => {
    const existingSet = new Set(
      existingStudents.map((s) => normalizeCode(s.maThe)).filter(Boolean)
    );
    let removed = 0;
    setDraftStudents((prev) =>
      prev.filter((row) => {
        const c = normalizeCode(row.maThe);
        if (c && existingSet.has(c)) {
          removed += 1;
          return false;
        }
        return true;
      })
    );
    if (removed > 0) {
      onFeedback({
        type: "success",
        text: `Đã bỏ qua ${removed} học viên đã có sẵn trong hệ thống.`,
      });
    }
  };

  const handleSaveAll = async (skipDuplicates = false) => {
    const valid = draftStudents
      .filter((s) => s.maThe.trim() && s.hoTen.trim())
      .map(({ _sourceImage: _ignored, ...rest }) => rest);

    if (valid.length === 0) {
      onFeedback({
        type: "error",
        text: "Cần ít nhất 1 học viên có đủ Mã số học viên và Họ tên.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students: valid, skipDuplicates }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text: data.error || "Lỗi lưu danh sách học viên.",
        });
        return;
      }
      onFeedback({
        type:
          (data.duplicateCodes?.length || 0) > 0 && !skipDuplicates
            ? "warning"
            : "success",
        text: data.message || `Đã xác nhận và lưu ${valid.length} học viên!`,
      });
      setShowConfirmPopup(false);
      setDraftStudents([]);
      // Xóa các ảnh đã xử lý xong khỏi hàng đợi (giữ lại ảnh pending/error nếu có)
      setQueuedImages((prev) => prev.filter((img) => img.status !== "done"));
      void loadExistingStudents();
      onSaved?.();
    } catch {
      onFeedback({ type: "error", text: "Lỗi kết nối khi lưu học viên." });
    } finally {
      setSaving(false);
    }
  };

  const pendingOrErrorCount = queuedImages.filter(
    (img) => img.status === "pending" || img.status === "error"
  ).length;
  const doneCount = queuedImages.filter((img) => img.status === "done").length;

  const activePopupImage =
    queuedImages.find((img) => img.id === activePopupImageId) ||
    queuedImages[0] ||
    null;

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Lấy thông tin học viên từ ảnh (AI tự động điền)
              </h2>
              <p className="text-xs text-slate-500">
                Chọn 1 hoặc nhiều ảnh cùng lúc → AI đọc lần lượt từng ảnh và tự
                động báo nếu có học viên trùng
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {loadedExisting && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                <Users className="h-3.5 w-3.5" />
                Hiện có: {existingStudents.length} học viên
              </span>
            )}
            <button
              type="button"
              onClick={openManualPopup}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              {draftStudents.length > 0
                ? `Mở lại popup (${draftStudents.length})`
                : "Nhập thủ công"}
            </button>
          </div>
        </div>

        {/* Chọn nhiều ảnh & điều khiển hàng đợi */}
        <div className="space-y-3 rounded-2xl border border-dashed border-sky-300 bg-sky-50/40 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <label
                className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-sky-700 ${
                  extracting ? "pointer-events-none opacity-60" : ""
                }`}
              >
                <ImagePlus className="h-4 w-4" />
                {queuedImages.length > 0
                  ? "Thêm ảnh vào hàng đợi"
                  : "Chọn nhiều ảnh danh sách / thẻ"}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImagePick}
                  className="hidden"
                />
              </label>

              {queuedImages.length > 0 && !extracting && (
                <button
                  type="button"
                  onClick={clearAllImages}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa hết ({queuedImages.length})
                </button>
              )}
            </div>

            {extracting ? (
              <button
                type="button"
                onClick={stopQueue}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Dừng xử lý
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void processQueue()}
                disabled={pendingOrErrorCount === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-700 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {pendingOrErrorCount > 1
                  ? `Trích xuất lần lượt (${pendingOrErrorCount} ảnh)`
                  : pendingOrErrorCount === 1
                  ? "Trích xuất tự động (1 ảnh)"
                  : "Trích xuất tự động"}
              </button>
            )}
          </div>

          {/* Thanh tiến trình xử lý từng ảnh */}
          {progressInfo && (
            <div className="rounded-xl border border-sky-200 bg-white p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold text-sky-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Đang xử lý ảnh {progressInfo.current}/{progressInfo.total}:{" "}
                  <span className="max-w-[180px] truncate font-semibold text-slate-600 sm:max-w-xs">
                    {progressInfo.currentName}
                  </span>
                </span>
                <span className="font-bold text-slate-500">
                  {Math.round((progressInfo.current / progressInfo.total) * 100)}
                  %
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-sky-600 transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (progressInfo.current / progressInfo.total) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Danh sách hàng đợi ảnh */}
          {queuedImages.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                <span>
                  Hàng đợi: {queuedImages.length} ảnh (Đã xong: {doneCount} •
                  Chờ/Lỗi: {pendingOrErrorCount})
                </span>
                {draftStudents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowConfirmPopup(true)}
                    className="font-bold text-emerald-700 hover:underline"
                  >
                    Xem {draftStudents.length} học viên đã đọc →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {queuedImages.map((img, idx) => (
                  <div
                    key={img.id}
                    className={`flex items-center gap-2.5 rounded-xl border bg-white p-2 transition ${
                      img.status === "processing"
                        ? "border-sky-400 ring-2 ring-sky-100"
                        : img.status === "done"
                        ? "border-emerald-200 bg-emerald-50/30"
                        : img.status === "error"
                        ? "border-rose-200 bg-rose-50/30"
                        : "border-slate-200"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.dataUrl}
                      alt={img.name}
                      className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-slate-800">
                        {idx + 1}. {img.name}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                        {img.status === "pending" && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock className="h-3 w-3" />
                            Đang chờ xử lý
                          </span>
                        )}
                        {img.status === "processing" && (
                          <span className="inline-flex items-center gap-1 font-semibold text-sky-600">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            AI đang đọc...
                          </span>
                        )}
                        {img.status === "done" && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" />
                            Đã đọc {img.extractedCount} em
                          </span>
                        )}
                        {img.status === "error" && (
                          <span
                            className="line-clamp-1 font-semibold text-rose-600"
                            title={img.errorMessage}
                          >
                            Lỗi: {img.errorMessage || "Không đọc được"}
                          </span>
                        )}
                      </div>
                    </div>

                    {!extracting && (
                      <div className="flex shrink-0 items-center gap-1">
                        {(img.status === "pending" || img.status === "error") && (
                          <button
                            type="button"
                            onClick={() => void processQueue([img.id])}
                            className="rounded-lg bg-sky-50 p-1.5 text-sky-700 hover:bg-sky-100"
                            title={
                              img.status === "error"
                                ? "Thử đọc lại ảnh này"
                                : "Đọc riêng ảnh này"
                            }
                          >
                            {img.status === "error" ? (
                              <RotateCcw className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeQueuedImage(img.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Xóa ảnh khỏi hàng đợi"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* POPUP XÁC NHẬN & CHỈNH SỬA THÔNG TIN TRÍCH XUẤT TỪ ẢNH */}
      {showConfirmPopup && (
        <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-slate-900/65 p-0 backdrop-blur-sm sm:items-center sm:p-5">
          <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:max-h-[92dvh] sm:rounded-3xl sm:pb-0">
            {/* Popup Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Xác nhận thông tin học viên ({draftStudents.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Kiểm tra lại thông tin AI vừa đọc, bạn có thể bấm trực tiếp
                    vào từng ô để sửa trước khi lưu
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {queuedImages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowImageInPopup((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    {showImageInPopup ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Ẩn ảnh gốc
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Xem ảnh gốc ({queuedImages.length})
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowConfirmPopup(false)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  title="Đóng"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Popup Body (Cuộn được) */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Cảnh báo thông tin bị trùng */}
              {duplicateAnalysis.hasAnyDuplicate && (
                <div className="space-y-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div className="space-y-1">
                      <p className="font-extrabold text-amber-900">
                        Phát hiện thông tin bị trùng lặp!
                      </p>
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-amber-800">
                        {duplicateAnalysis.batchExtraCount > 0 && (
                          <li>
                            <strong>
                              {duplicateAnalysis.batchExtraCount} dòng trùng mã
                            </strong>{" "}
                            ngay trong các ảnh vừa đọc (mã:{" "}
                            {duplicateAnalysis.batchDuplicateCodes
                              .slice(0, 5)
                              .join(", ")}
                            {duplicateAnalysis.batchDuplicateCodes.length > 5
                              ? "..."
                              : ""}
                            ).
                          </li>
                        )}
                        {duplicateAnalysis.dbDuplicateCount > 0 && (
                          <li>
                            <strong>
                              {duplicateAnalysis.dbDuplicateCount} học viên đã
                              tồn tại
                            </strong>{" "}
                            trong danh sách hệ thống (mã:{" "}
                            {duplicateAnalysis.dbDuplicateCodes
                              .slice(0, 5)
                              .join(", ")}
                            {duplicateAnalysis.dbDuplicateCodes.length > 5
                              ? "..."
                              : ""}
                            ). Nếu giữ lại và lưu, hệ thống sẽ cập nhật thông
                            tin mới cho các mã này.
                          </li>
                        )}
                        {duplicateAnalysis.sameNameDobCount > 0 && (
                          <li>
                            <strong>
                              {duplicateAnalysis.sameNameDobCount} học viên
                            </strong>{" "}
                            có cùng Họ tên &amp; Ngày sinh với em đã có trong hệ
                            thống (nhưng khác mã thẻ) — hãy kiểm tra xem AI có
                            đọc nhầm mã không.
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pl-6">
                    {duplicateAnalysis.batchExtraCount > 0 && (
                      <button
                        type="button"
                        onClick={removeBatchDuplicates}
                        className="rounded-xl bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-rose-700"
                      >
                        Tự động bỏ {duplicateAnalysis.batchExtraCount} dòng lặp
                        trong ảnh
                      </button>
                    )}
                    {duplicateAnalysis.dbDuplicateCount > 0 && (
                      <button
                        type="button"
                        onClick={removeExistingDuplicates}
                        className="rounded-xl border border-amber-400 bg-white px-3 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                      >
                        Bỏ qua {duplicateAnalysis.dbDuplicateCount} em đã có
                        trong hệ thống
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Ảnh gốc để đối chiếu nhanh (hỗ trợ chọn giữa nhiều ảnh) */}
              {activePopupImage && showImageInPopup && (
                <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-2.5">
                  {queuedImages.length > 1 && (
                    <div className="flex gap-1.5 overflow-x-auto pb-1">
                      {queuedImages.map((img, i) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => setActivePopupImageId(img.id)}
                          className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            activePopupImage.id === img.id
                              ? "border-sky-500 bg-sky-600 text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          Ảnh {i + 1}:{" "}
                          {img.name.length > 16
                            ? `${img.name.slice(0, 14)}…`
                            : img.name}
                        </button>
                      ))}
                    </div>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activePopupImage.dataUrl}
                    alt={activePopupImage.name}
                    className="max-h-56 w-full rounded-xl object-contain"
                  />
                </div>
              )}

              {/* Giao diện thẻ chỉnh sửa gọn trên điện thoại */}
              <div className="space-y-3 md:hidden">
                {draftStudents.map((row, idx) => {
                  const flag = duplicateAnalysis.rowFlags[idx];
                  const isWarn =
                    flag?.isDuplicateInBatch ||
                    Boolean(flag?.existingMatch) ||
                    Boolean(flag?.sameNameDobMatch);
                  return (
                    <div
                      key={idx}
                      className={`space-y-2 rounded-2xl border p-3 ${
                        flag?.isDuplicateInBatch
                          ? "border-rose-300 bg-rose-50/60"
                          : isWarn
                          ? "border-amber-300 bg-amber-50/60"
                          : "border-slate-200 bg-slate-50/70"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-extrabold text-slate-500">
                            #{idx + 1}
                          </span>
                          {flag?.isDuplicateInBatch && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              Trùng trong ảnh
                            </span>
                          )}
                          {flag?.existingMatch && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              Đã có ({flag.existingMatch.hoTen})
                            </span>
                          )}
                          {flag?.sameNameDobMatch && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              Trùng tên+NS (Mã {flag.sameNameDobMatch.maThe})
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-[11px] font-bold text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Xóa
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={row.maThe}
                          onChange={(e) =>
                            updateDraftField(idx, "maThe", e.target.value)
                          }
                          placeholder="Mã HV *"
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs font-bold"
                        />
                        <input
                          type="text"
                          value={row.tenThanh}
                          onChange={(e) =>
                            updateDraftField(idx, "tenThanh", e.target.value)
                          }
                          placeholder="Tên thánh"
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={row.hoTen}
                        onChange={(e) =>
                          updateDraftField(idx, "hoTen", e.target.value)
                        }
                        placeholder="Họ và tên *"
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="date"
                          value={toDateInputValue(row.ngaySinh)}
                          onChange={(e) =>
                            updateDraftField(
                              idx,
                              "ngaySinh",
                              fromDateInputValue(e.target.value)
                            )
                          }
                          title="Ngày sinh"
                          className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs"
                        />
                        <select
                          value={row.gioiTinh || ""}
                          onChange={(e) =>
                            updateDraftField(idx, "gioiTinh", e.target.value)
                          }
                          className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs"
                        >
                          <option value="">Nam/Nữ</option>
                          <option value="Nam">Nam</option>
                          <option value="Nữ">Nữ</option>
                        </select>
                        <input
                          type="text"
                          value={row.lop}
                          onChange={(e) =>
                            updateDraftField(idx, "lop", e.target.value)
                          }
                          placeholder="Lớp"
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bảng chỉnh sửa từng học viên trên Tablet / PC */}
              <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 md:block">
                <table className="w-full min-w-[740px] text-left text-xs">
                  <thead className="bg-slate-100 text-[11px] font-bold uppercase text-slate-600">
                    <tr>
                      <th className="w-8 px-2 py-2.5 text-center">#</th>
                      <th className="px-2.5 py-2.5">Mã HV *</th>
                      <th className="px-2.5 py-2.5">Tên thánh</th>
                      <th className="px-2.5 py-2.5">Họ và tên *</th>
                      <th className="px-2.5 py-2.5">Ngày sinh</th>
                      <th className="px-2.5 py-2.5">Nam/Nữ</th>
                      <th className="px-2.5 py-2.5">Lớp</th>
                      <th className="w-10 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {draftStudents.map((row, idx) => {
                      const flag = duplicateAnalysis.rowFlags[idx];
                      const rowBg = flag?.isDuplicateInBatch
                        ? "bg-rose-50/70 hover:bg-rose-50"
                        : flag?.existingMatch || flag?.sameNameDobMatch
                        ? "bg-amber-50/70 hover:bg-amber-50"
                        : "hover:bg-slate-50/70";
                      return (
                        <tr key={idx} className={rowBg}>
                          <td className="px-2 py-1.5 text-center font-semibold text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.maThe}
                              onChange={(e) =>
                                updateDraftField(idx, "maThe", e.target.value)
                              }
                              placeholder="2025065"
                              className={`w-24 rounded-lg border px-2 py-1.5 font-mono text-xs font-bold focus:border-blue-500 focus:outline-none ${
                                flag?.isDuplicateInBatch
                                  ? "border-rose-400 bg-white"
                                  : flag?.existingMatch
                                  ? "border-amber-400 bg-white"
                                  : "border-slate-300 bg-white"
                              }`}
                            />
                            {(flag?.isDuplicateInBatch ||
                              flag?.existingMatch ||
                              flag?.sameNameDobMatch) && (
                              <div className="mt-1 flex flex-col gap-0.5">
                                {flag.isDuplicateInBatch && (
                                  <span className="inline-block w-fit rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                    Trùng trong ảnh
                                  </span>
                                )}
                                {flag.existingMatch && (
                                  <span
                                    className="inline-block w-fit rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                                    title={`Đã có: ${flag.existingMatch.tenThanh} ${flag.existingMatch.hoTen} (${flag.existingMatch.lop})`}
                                  >
                                    Đã có trong hệ thống
                                  </span>
                                )}
                                {flag.sameNameDobMatch && (
                                  <span
                                    className="inline-block w-fit rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                                    title={`Trùng tên & ngày sinh với mã ${flag.sameNameDobMatch.maThe}`}
                                  >
                                    Trùng tên+NS ({flag.sameNameDobMatch.maThe})
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.tenThanh}
                              onChange={(e) =>
                                updateDraftField(
                                  idx,
                                  "tenThanh",
                                  e.target.value
                                )
                              }
                              placeholder="Têrêsa"
                              className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.hoTen}
                              onChange={(e) =>
                                updateDraftField(idx, "hoTen", e.target.value)
                              }
                              placeholder="Nguyễn Thùy Hồng Ân"
                              className="w-full min-w-[170px] rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="date"
                              value={toDateInputValue(row.ngaySinh)}
                              onChange={(e) =>
                                updateDraftField(
                                  idx,
                                  "ngaySinh",
                                  fromDateInputValue(e.target.value)
                                )
                              }
                              className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5">
                            <select
                              value={row.gioiTinh || ""}
                              onChange={(e) =>
                                updateDraftField(
                                  idx,
                                  "gioiTinh",
                                  e.target.value
                                )
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                            >
                              <option value="">--</option>
                              <option value="Nam">Nam</option>
                              <option value="Nữ">Nữ</option>
                            </select>
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={row.lop}
                              onChange={(e) =>
                                updateDraftField(idx, "lop", e.target.value)
                              }
                              placeholder="ẤU NHI 1B"
                              className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                            />
                          </td>
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => removeRow(idx)}
                              className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                              title="Xóa dòng này"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={addEmptyRow}
                className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:border-blue-400 hover:bg-blue-50/40 hover:text-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm dòng học viên
              </button>
            </div>

            {/* Popup Footer */}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setShowConfirmPopup(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Hủy
              </button>
              {duplicateAnalysis.dbDuplicateCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleSaveAll(true)}
                  disabled={saving || draftStudents.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-white px-4 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
                >
                  Chỉ lưu em mới (bỏ trùng)
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleSaveAll(false)}
                disabled={saving || draftStudents.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving
                  ? "Đang lưu..."
                  : duplicateAnalysis.dbDuplicateCount > 0
                  ? `Lưu & Cập nhật trùng (${draftStudents.length})`
                  : `Xác nhận & Lưu (${draftStudents.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
