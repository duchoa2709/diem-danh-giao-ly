"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { Student } from "@/types";

interface StudentImageImportPanelProps {
  onFeedback: (fb: { type: "success" | "warning" | "error"; text: string }) => void;
}

export default function StudentImageImportPanel({
  onFeedback,
}: StudentImageImportPanelProps) {
  const [imagePreview, setImagePreview] = useState<string>("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Popup xác nhận & chỉnh sửa sau khi AI trích xuất thành công
  const [showConfirmPopup, setShowConfirmPopup] = useState(false);
  const [showImageInPopup, setShowImageInPopup] = useState(true);
  const [draftStudents, setDraftStudents] = useState<Student[]>([]);
  const [totalSavedCount, setTotalSavedCount] = useState<number | null>(null);

  useEffect(() => {
    void loadStudentCount();
  }, []);

  const loadStudentCount = async () => {
    try {
      const res = await fetch("/api/admin/students", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTotalSavedCount((data.students || []).length);
      }
    } catch {
      // ignore
    }
  };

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
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onFeedback({
        type: "error",
        text: "Vui lòng chọn tệp hình ảnh (PNG, JPG, WebP).",
      });
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      onFeedback({
        type: "error",
        text: "Ảnh quá lớn. Vui lòng chọn ảnh dưới 15MB.",
      });
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      setImagePreview(compressed);
    } catch {
      onFeedback({ type: "error", text: "Không thể xử lý hình ảnh này." });
    }
  };

  const handleExtractFromImage = async () => {
    if (!imagePreview) {
      onFeedback({
        type: "error",
        text: "Vui lòng chọn hình ảnh trước khi trích xuất.",
      });
      return;
    }
    setExtracting(true);
    try {
      const res = await fetch("/api/admin/extract-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl: imagePreview,
        }),
      });
      const rawText = await res.text();
      let data: { students?: Student[]; error?: string } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        onFeedback({
          type: "error",
          text:
            res.status === 413
              ? "Ảnh gửi lên vượt quá giới hạn dung lượng của server (413). Hãy chọn lại ảnh."
              : res.status === 504
              ? "AI xử lý quá thời gian chờ (504). Vui lòng thử lại."
              : `Lỗi máy chủ (HTTP ${res.status}): ${rawText.slice(0, 120)}`,
        });
        return;
      }
      if (!res.ok) {
        onFeedback({
          type: "error",
          text:
            data.error ||
            `Không thể trích xuất thông tin từ ảnh (HTTP ${res.status}).`,
        });
        return;
      }

      const extracted = (data.students || []) as Student[];
      if (extracted.length === 0) {
        onFeedback({
          type: "warning",
          text: "AI không tìm thấy dòng học viên nào trong ảnh. Bạn có thể thử ảnh rõ hơn hoặc nhập thủ công.",
        });
        return;
      }

      setDraftStudents(extracted);
      setShowImageInPopup(true);
      setShowConfirmPopup(true);
    } catch (err) {
      onFeedback({
        type: "error",
        text: `Lỗi kết nối khi gọi AI trích xuất ảnh: ${
          err instanceof Error ? err.message : "Không rõ nguyên nhân"
        }`,
      });
    } finally {
      setExtracting(false);
    }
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

  const handleSaveAll = async () => {
    const valid = draftStudents.filter((s) => s.maThe.trim() && s.hoTen.trim());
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
        body: JSON.stringify({ students: valid }),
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
        type: "success",
        text: data.message || `Đã xác nhận và lưu ${valid.length} học viên!`,
      });
      setShowConfirmPopup(false);
      setDraftStudents([]);
      setImagePreview("");
      void loadStudentCount();
    } catch {
      onFeedback({ type: "error", text: "Lỗi kết nối khi lưu học viên." });
    } finally {
      setSaving(false);
    }
  };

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
                Tải ảnh danh sách / thẻ học viên → hiện popup xác nhận &amp; chỉnh
                sửa trước khi lưu
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {totalSavedCount !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-bold text-sky-700">
                <Users className="h-3.5 w-3.5" />
                Hiện có: {totalSavedCount} học viên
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

        {/* Chọn ảnh & nút trích xuất (Gemini API Key cấu hình trong mục Kết nối & API) */}
        <div className="space-y-3 rounded-2xl border border-dashed border-sky-300 bg-sky-50/40 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-sky-700">
              <ImagePlus className="h-4 w-4" />
              Chọn ảnh danh sách / thẻ
              <input
                type="file"
                accept="image/*"
                onChange={handleImagePick}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => void handleExtractFromImage()}
              disabled={extracting || !imagePreview}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-700 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {extracting ? "AI đang đọc ảnh..." : "Trích xuất tự động"}
            </button>
          </div>

          {imagePreview && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imagePreview}
                alt="Ảnh cần trích xuất"
                className="max-h-52 w-full rounded-lg object-contain"
              />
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
                {imagePreview && (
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
                        Xem ảnh gốc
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
              {/* Ảnh gốc để đối chiếu nhanh */}
              {imagePreview && showImageInPopup && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imagePreview}
                    alt="Ảnh gốc đối chiếu"
                    className="max-h-56 w-full rounded-xl object-contain"
                  />
                </div>
              )}

              {/* Giao diện thẻ chỉnh sửa gọn trên điện thoại */}
              <div className="space-y-3 md:hidden">
                {draftStudents.map((row, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-500">
                        Học viên #{idx + 1}
                      </span>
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
                        type="text"
                        value={row.ngaySinh || ""}
                        onChange={(e) =>
                          updateDraftField(idx, "ngaySinh", e.target.value)
                        }
                        placeholder="Ngày sinh"
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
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
                ))}
              </div>

              {/* Bảng chỉnh sửa từng học viên trên Tablet / PC */}
              <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 md:block">
                <table className="w-full min-w-[700px] text-left text-xs">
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
                    {draftStudents.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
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
                            className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs font-bold focus:border-blue-500 focus:outline-none"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.tenThanh}
                            onChange={(e) =>
                              updateDraftField(idx, "tenThanh", e.target.value)
                            }
                            placeholder="Têrêsa"
                            className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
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
                            className="w-full min-w-[170px] rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.ngaySinh || ""}
                            onChange={(e) =>
                              updateDraftField(idx, "ngaySinh", e.target.value)
                            }
                            placeholder="20/10/2019"
                            className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={row.gioiTinh || ""}
                            onChange={(e) =>
                              updateDraftField(idx, "gioiTinh", e.target.value)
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
                            className="w-28 rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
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
                    ))}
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
              <button
                type="button"
                onClick={() => void handleSaveAll()}
                disabled={saving || draftStudents.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving
                  ? "Đang lưu..."
                  : `Xác nhận & Lưu (${draftStudents.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
