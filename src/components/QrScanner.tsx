"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Flashlight,
  FlashlightOff,
  Keyboard,
  RefreshCw,
  Search,
} from "lucide-react";
import { normalizeStudentCode } from "@/lib/student-code";
import type { Student } from "@/types";

interface QrScannerProps {
  onScan: (decodedText: string) => void;
  autoStart?: boolean;
  pauseAfterScan?: boolean;
  fastMode?: boolean;
  placeholder?: string;
  /** Nếu truyền danh sách thiếu nhi (trang Admin/GLV): cho phép gõ tên hoặc mã thẻ để tìm & chọn nhanh */
  students?: Student[];
}

function normalizeSearchText(str: string): string {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

interface CameraOption {
  id: string;
  label: string;
}

function detectMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  if (window.matchMedia?.("(pointer: coarse)").matches) return true;
  return false;
}

/**
 * Chọn camera chính mặt sau trên điện thoại:
 * ưu tiên camera sau (back/rear/environment), tránh ống kính phụ (front/wide/ultra/macro/tele) nếu có nhiều camera.
 */
function pickPrimaryRearCamera(cameras: CameraOption[]): CameraOption | null {
  if (cameras.length === 0) return null;
  const rearCandidates = cameras.filter((c) => {
    const l = c.label.toLowerCase();
    return (
      (l.includes("back") ||
        l.includes("rear") ||
        l.includes("environment") ||
        l.includes("sau")) &&
      !l.includes("front") &&
      !l.includes("trước")
    );
  });

  if (rearCandidates.length === 0) return null;

  const mainRear = rearCandidates.find((c) => {
    const l = c.label.toLowerCase();
    return (
      !l.includes("ultra") &&
      !l.includes("wide") &&
      !l.includes("macro") &&
      !l.includes("tele") &&
      !l.includes("depth")
    );
  });

  return mainRear || rearCandidates[0];
}

export default function QrScanner({
  onScan,
  autoStart = false,
  pauseAfterScan = false,
  fastMode = false,
  placeholder = "Nhập mã thẻ thủ công",
  students,
}: QrScannerProps) {
  const uniqueId = useId().replace(/:/g, "");
  const elementId = `qr-reader-${uniqueId}`;
  const scannerRef = useRef<{
    stop: () => Promise<void>;
    clear: () => void;
  } | null>(null);
  const startAttemptRef = useRef(0);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [isMobile, setIsMobile] = useState(false);
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");

  const [isScanning, setIsScanning] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchHint, setTorchHint] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isStarting, setIsStarting] = useState(false);

  const matchingStudents = useMemo(() => {
    if (!students || students.length === 0) return [];
    const q = normalizeSearchText(manualCode);
    if (!q) return [];
    return students
      .filter((s) => {
        const full = normalizeSearchText(
          `${s.maThe} ${s.tenThanh} ${s.hoTen} ${s.lop}`
        );
        return full.includes(q);
      })
      .slice(0, 8);
  }, [students, manualCode]);

  const getActiveVideoTrack = (): MediaStreamTrack | null => {
    const container = document.getElementById(elementId);
    if (!container) return null;
    const video = container.querySelector("video");
    const stream = video?.srcObject as MediaStream | null;
    return stream?.getVideoTracks?.()[0] ?? null;
  };

  const toggleFlash = async () => {
    setTorchHint(null);
    const track = getActiveVideoTrack();
    if (!track) {
      setTorchHint("Camera chưa sẵn sàng để bật Flash.");
      return;
    }

    const nextTorch = !torchOn;
    try {
      const capabilities =
        typeof track.getCapabilities === "function"
          ? (track.getCapabilities() as MediaTrackCapabilities & {
              torch?: boolean;
            })
          : null;

      if (capabilities && "torch" in capabilities && !capabilities.torch) {
        setTorchHint("Camera hiện tại không hỗ trợ đèn Flash.");
        return;
      }

      await track.applyConstraints({
        advanced: [{ torch: nextTorch } as MediaTrackConstraintSet],
      });
      setTorchOn(nextTorch);
    } catch {
      setTorchHint(
        "Thiết bị hoặc trình duyệt này không hỗ trợ bật đèn Flash (hỗ trợ tốt trên Chrome Android)."
      );
    }
  };

  const releaseAllVideoTracks = (clearDom = false) => {
    const container = document.getElementById(elementId);
    if (!container) return;
    const videos = container.querySelectorAll("video");
    videos.forEach((video) => {
      const stream = video.srcObject as MediaStream | null;
      if (stream) {
        stream.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // ignore
          }
        });
        video.srcObject = null;
      }
      try {
        video.pause();
      } catch {
        // ignore
      }
    });
    if (clearDom) {
      container.innerHTML = "";
    }
  };

  const stopCamera = async () => {
    startAttemptRef.current += 1;
    setIsStarting(false);

    const activeScanner = scannerRef.current;
    scannerRef.current = null;

    if (activeScanner) {
      try {
        await activeScanner.stop();
      } catch {
        // ignore if already stopped or interrupted
      }
      try {
        activeScanner.clear();
      } catch {
        // ignore
      }
    }

    releaseAllVideoTracks(false);
    setTorchOn(false);
    setTorchHint(null);
    setIsScanning(false);
  };

  const startCamera = async (overrideCameraId?: string) => {
    await stopCamera();

    const attemptId = ++startAttemptRef.current;
    setIsStarting(true);
    setCameraError(null);

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (attemptId !== startAttemptRef.current) return;

      const mobile = detectMobileDevice();
      setIsMobile(mobile);

      const container = document.getElementById(elementId);
      if (!container) return;
      container.innerHTML = "";

      const html5QrCode = new Html5Qrcode(elementId, {
        verbose: false,
        experimentalFeatures: {
          // Dùng BarcodeDetector phần cứng của trình duyệt (Android Chrome / Edge) để quét siêu nhanh
          useBarCodeDetectorIfSupported: true,
        },
      });
      scannerRef.current = html5QrCode;

      const scanConfig = {
        fps: fastMode ? 20 : 14,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const size = Math.max(220, Math.floor(minEdge * 0.82));
          return { width: size, height: size };
        },
        aspectRatio: 1.0,
      };

      const cooldownMs = fastMode ? 1500 : 2200;

      const onDecoded = (decodedText: string) => {
        const clean = normalizeStudentCode(decodedText);
        if (!clean) return;
        const now = Date.now();
        // Mã khác nhau quét liên tiếp với độ trễ 0ms; chỉ chống lặp cùng 1 mã
        if (
          clean === lastScanRef.current.code &&
          now - lastScanRef.current.at < cooldownMs
        ) {
          return;
        }
        lastScanRef.current = { code: clean, at: now };
        onScanRef.current(clean);
        if (pauseAfterScan) {
          void stopCamera();
        }
      };

      const onScanMiss = () => {
        // ignore per-frame decode misses
      };

      // Lấy danh sách camera (nếu trình duyệt đã cấp quyền sẽ có sẵn tên)
      let availableCameras: CameraOption[] = [];
      try {
        const list = await Html5Qrcode.getCameras();
        availableCameras = (list || []).map((c, idx) => ({
          id: c.id,
          label: c.label || `Camera ${idx + 1}`,
        }));
      } catch {
        // sẽ thử lại sau khi start thành công
      }

      if (attemptId !== startAttemptRef.current) return;

      if (mobile) {
        // ĐIỆN THOẠI: Luôn ưu tiên camera chính ở mặt sau
        const rearCam = pickPrimaryRearCamera(availableCameras);
        if (rearCam) {
          await html5QrCode.start(rearCam.id, scanConfig, onDecoded, onScanMiss);
        } else {
          try {
            await html5QrCode.start(
              { facingMode: { exact: "environment" } },
              scanConfig,
              onDecoded,
              onScanMiss
            );
          } catch {
            await html5QrCode.start(
              { facingMode: "environment" },
              scanConfig,
              onDecoded,
              onScanMiss
            );
          }
        }
      } else {
        // PC: Dùng camera đã chọn (hoặc đã lưu trong localStorage), hiện dropdown cho người dùng đổi camera
        const savedPcCam =
          typeof window !== "undefined"
            ? window.localStorage.getItem("gl_pc_camera_id") || ""
            : "";
        const preferredId =
          overrideCameraId ||
          selectedCameraId ||
          (availableCameras.some((c) => c.id === savedPcCam) ? savedPcCam : "") ||
          availableCameras[0]?.id ||
          "";

        if (preferredId) {
          try {
            await html5QrCode.start(
              preferredId,
              scanConfig,
              onDecoded,
              onScanMiss
            );
            setSelectedCameraId(preferredId);
          } catch {
            await html5QrCode.start(
              { facingMode: "environment" },
              scanConfig,
              onDecoded,
              onScanMiss
            );
          }
        } else {
          await html5QrCode.start(
            { facingMode: "environment" },
            scanConfig,
            onDecoded,
            onScanMiss
          );
        }

        // Sau khi trình duyệt đã cấp quyền, tải lại danh sách camera để có tên đầy đủ trên PC
        try {
          const refreshed = await Html5Qrcode.getCameras();
          const mapped = (refreshed || []).map((c, idx) => ({
            id: c.id,
            label: c.label || `Camera ${idx + 1}`,
          }));
          if (attemptId === startAttemptRef.current) {
            setCameras(mapped);
            if (!preferredId && mapped[0]) {
              setSelectedCameraId(mapped[0].id);
            }
          }
        } catch {
          // ignore
        }
      }

      if (attemptId !== startAttemptRef.current) {
        try {
          await html5QrCode.stop();
          html5QrCode.clear();
        } catch {
          // ignore
        }
        releaseAllVideoTracks(false);
        if (scannerRef.current === html5QrCode) {
          scannerRef.current = null;
        }
        return;
      }

      setIsScanning(true);
    } catch (err) {
      if (attemptId !== startAttemptRef.current) return;
      releaseAllVideoTracks(false);
      const msg =
        err instanceof Error ? err.message : String(err || "Không thể khởi động camera.");
      // Bỏ qua lỗi play() bị ngắt khi chuyển tab hoặc đóng camera nhanh
      if (
        msg.includes("play() request was interrupted") ||
        msg.includes("removed from the document") ||
        msg.includes("AbortError")
      ) {
        setIsScanning(false);
        return;
      }
      if (
        msg.toLowerCase().includes("permission") ||
        msg.includes("NotAllowed")
      ) {
        setCameraError(
          "Trình duyệt chưa được cấp quyền Camera. Vui lòng cho phép quyền Camera hoặc nhập mã thẻ bên dưới."
        );
      } else {
        setCameraError(
          "Không tìm thấy camera hoặc trang chưa chạy qua HTTPS. Bạn có thể nhập mã thẻ thủ công bên dưới."
        );
      }
      setIsScanning(false);
    } finally {
      if (attemptId === startAttemptRef.current) {
        setIsStarting(false);
      }
    }
  };

  useEffect(() => {
    setIsMobile(detectMobileDevice());
    let initTimer: number | undefined;
    if (autoStart) {
      // Trì hoãn nhẹ 150ms để tránh React StrictMode / chuyển tab nhanh ngắt giữa chừng video.play()
      initTimer = window.setTimeout(() => {
        void startCamera();
      }, 150);
    }
    return () => {
      if (initTimer !== undefined) {
        window.clearTimeout(initTimer);
      }
      void stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  const handlePcCameraChange = (nextId: string) => {
    setSelectedCameraId(nextId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("gl_pc_camera_id", nextId);
    }
    void startCamera(nextId);
  };

  const handleSelectSuggestion = (st: Student) => {
    onScan(st.maThe);
    setManualCode("");
    setShowSuggestions(false);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = manualCode.trim();
    if (!raw) return;

    if (students && students.length > 0) {
      const normalizedCode = normalizeStudentCode(raw).toUpperCase();
      const exactCode = students.find(
        (s) => s.maThe.trim().toUpperCase() === normalizedCode
      );
      if (exactCode) {
        handleSelectSuggestion(exactCode);
        return;
      }
      if (matchingStudents.length === 1) {
        handleSelectSuggestion(matchingStudents[0]);
        return;
      }
    }

    const clean = normalizeStudentCode(raw);
    if (!clean) return;
    onScan(clean);
    setManualCode("");
    setShowSuggestions(false);
  };

  return (
    <div className="space-y-3">
      {/* Trên PC: hiện mục chọn Camera muốn quét */}
      {!isMobile && cameras.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <Camera className="h-4 w-4 shrink-0 text-slate-500" />
          <label className="shrink-0 text-xs font-semibold text-slate-600">
            Chọn camera:
          </label>
          <select
            value={selectedCameraId}
            onChange={(e) => handlePcCameraChange(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
          >
            {cameras.map((cam) => (
              <option key={cam.id} value={cam.id}>
                {cam.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-inner">
        <div
          id={elementId}
          className="aspect-square max-h-[380px] min-h-[290px] w-full flex items-center justify-center sm:aspect-auto sm:min-h-[400px]"
        />

        {/* Nút bật/tắt Flash nổi góc trên phải khi camera đang bật */}
        {isScanning && (
          <button
            type="button"
            onClick={() => void toggleFlash()}
            className={`absolute right-3 top-3 z-10 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-md backdrop-blur transition active:scale-95 ${
              torchOn
                ? "bg-amber-400 text-slate-900 hover:bg-amber-300"
                : "bg-slate-900/75 text-white hover:bg-slate-900/90"
            }`}
            title={torchOn ? "Tắt đèn Flash" : "Bật đèn Flash"}
          >
            {torchOn ? (
              <>
                <FlashlightOff className="h-4 w-4" />
                Tắt Flash
              </>
            ) : (
              <>
                <Flashlight className="h-4 w-4" />
                Bật Flash
              </>
            )}
          </button>
        )}

        {!isScanning && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/90 p-5 text-center text-white">
            <CameraOff className="mb-2 h-10 w-10 text-slate-300" />
            <p className="text-sm font-medium text-slate-100">
              {isStarting ? "Đang mở camera..." : "Camera đang tắt"}
            </p>
            {cameraError && (
              <p className="mt-2 max-w-xs text-xs text-amber-300">
                {cameraError}
              </p>
            )}
            <button
              type="button"
              onClick={() => void startCamera()}
              disabled={isStarting}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
              {isStarting ? "Đang mở..." : "Bật Camera quét QR"}
            </button>
          </div>
        )}
      </div>

      {torchHint && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
          {torchHint}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">
          {isScanning
            ? isMobile
              ? "Đang dùng camera sau — đưa mã QR vào khung hình"
              : "Đưa mã QR trên thẻ thiếu nhi vào khung hình"
            : "Hoặc nhập mã thẻ trực tiếp bên dưới"}
        </span>
        {isScanning && (
          <button
            type="button"
            onClick={() => void stopCamera()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <CameraOff className="h-3.5 w-3.5" />
            Tắt camera
          </button>
        )}
        {!isScanning && !isStarting && (
          <button
            type="button"
            onClick={() => void startCamera()}
            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Bật camera
          </button>
        )}
      </div>

      <form onSubmit={handleManualSubmit} className="relative flex gap-2">
        <div className="relative flex-1">
          {students && students.length > 0 ? (
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          ) : (
            <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          )}
          <input
            type="text"
            value={manualCode}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => {
              window.setTimeout(() => setShowSuggestions(false), 160);
            }}
            onChange={(e) => {
              setManualCode(e.target.value);
              setShowSuggestions(true);
            }}
            placeholder={placeholder}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 sm:text-sm"
          />

          {/* Danh sách gợi ý tìm kiếm theo tên / mã thẻ */}
          {showSuggestions && matchingStudents.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
              {matchingStudents.map((st) => (
                <button
                  key={st.maThe}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelectSuggestion(st);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition hover:bg-blue-50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-900">
                      {st.tenThanh ? `${st.tenThanh} ` : ""}
                      {st.hoTen}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Mã <span className="font-mono font-bold text-blue-700">{st.maThe}</span>
                      {st.lop ? ` • ${st.lop}` : ""}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                    Chọn
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          type="submit"
          className="min-h-[44px] shrink-0 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 active:scale-95"
        >
          Tra cứu
        </button>
      </form>
    </div>
  );
}
