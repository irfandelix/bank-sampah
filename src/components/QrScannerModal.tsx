"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
}

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (value: string) => void;
}

export function QrScannerModal({ open, onClose, onDetected }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraError, setCameraError] = useState("");

  const hasDetector =
    typeof window !== "undefined" &&
    "BarcodeDetector" in window &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const error = !open
    ? ""
    : cameraError ||
      (!hasDetector
        ? "Browser ini belum mendukung scan QR kamera otomatis. Gunakan kolom pencarian nomor rekening."
        : "");

  useEffect(() => {
    if (!open || !hasDetector) return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const win = window as unknown as {
      BarcodeDetector: new (opts: { formats: string[] }) => BarcodeDetectorLike;
    };
    const detector = new win.BarcodeDetector({ formats: ["qr_code"] });

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play();
        }
        timer = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes[0]?.rawValue?.trim();
            if (raw) {
              onDetected(raw);
              onClose();
            }
          } catch {
            // abaikan frame gagal baca
          }
        }, 350);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError("Izin kamera ditolak atau tidak ditemukan. Ketik nomor rekening secara manual.");
        }
      });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, hasDetector, onClose, onDetected]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Scan QR Rekening Nasabah"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-white rounded-2xl border border-[#e1e7db] p-4 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1f3318]">
            <Camera className="w-4 h-4 text-[#487126]" aria-hidden={true} />
            Scan QR Nomor Rekening
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemindai QR"
            className="p-2 rounded-lg text-[#525e4c] hover:bg-[#f1f5ec] min-h-[38px] min-w-[38px] flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden={true} />
          </button>
        </div>

        {error ? (
          <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed">
            {error}
          </p>
        ) : (
          <div className="relative rounded-xl overflow-hidden bg-black aspect-square">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            <div className="absolute inset-8 border-2 border-white/80 rounded-xl pointer-events-none" />
          </div>
        )}

        <p className="text-xs text-[#525e4c] text-center">
          Arahkan kamera ke QR Code di menu Akun nasabah.
        </p>
      </div>
    </div>
  );
}
