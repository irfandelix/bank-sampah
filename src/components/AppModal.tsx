"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";

export type ModalVariant = "info" | "success" | "warning" | "error";

const VARIANT_META: Record<
  ModalVariant,
  { icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>; bg: string; text: string; btn: string }
> = {
  info: {
    icon: Info,
    bg: "bg-[#ecf3e5] border-[#cddbc0]",
    text: "text-[#3a5c1e]",
    btn: "bg-[#487126] hover:bg-[#3a5c1e] text-white",
  },
  success: {
    icon: CheckCircle2,
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-800",
    btn: "bg-[#487126] hover:bg-[#3a5c1e] text-white",
  },
  warning: {
    icon: AlertTriangle,
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-800",
    btn: "bg-amber-700 hover:bg-amber-800 text-white",
  },
  error: {
    icon: XCircle,
    bg: "bg-rose-50 border-rose-200",
    text: "text-rose-800",
    btn: "bg-rose-700 hover:bg-rose-800 text-white",
  },
};

function ModalBackdrop({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-xl border border-[#e1e7db] p-5 space-y-4 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

export function NoticeModal({
  open,
  variant = "info",
  title,
  message,
  onClose,
  extraAction,
}: {
  open: boolean;
  variant?: ModalVariant;
  title?: string;
  message: string;
  onClose: () => void;
  extraAction?: React.ReactNode;
}) {
  if (!open) return null;
  const meta = VARIANT_META[variant];
  const Icon = meta.icon;
  const defaultTitle =
    variant === "success" ? "Berhasil" : variant === "warning" ? "Peringatan" : variant === "error" ? "Gagal" : "Informasi";

  return (
    <ModalBackdrop onClose={onClose}>
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${meta.bg} ${meta.text}`}>
          <Icon className="w-5 h-5" aria-hidden={true} />
        </div>
        <div className="space-y-1 min-w-0">
          <h2 className="text-base font-bold text-[#1f3318]">{title ?? defaultTitle}</h2>
          <p className="text-sm text-[#35402f] leading-relaxed whitespace-pre-line">{message}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#e1e7db]">
        {extraAction}
        <button
          type="button"
          onClick={onClose}
          className={`px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] ${meta.btn}`}
        >
          Tutup
        </button>
      </div>
    </ModalBackdrop>
  );
}

export function ConfirmModal({
  open,
  variant = "warning",
  title,
  message,
  confirmLabel = "Ya, Lanjutkan",
  cancelLabel = "Batal",
  loading = false,
  requirePassword = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  variant?: ModalVariant;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  requirePassword?: boolean;
  onConfirm: (password?: string) => void;
  onCancel: () => void;
}) {
  const [pw, setPw] = useState("");
  if (!open) return null;
  const meta = VARIANT_META[variant];
  const Icon = meta.icon;

  return (
    <ModalBackdrop onClose={() => { if (!loading) { setPw(""); onCancel(); } }}>
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${meta.bg} ${meta.text}`}>
          <Icon className="w-5 h-5" aria-hidden={true} />
        </div>
        <div className="space-y-1 min-w-0">
          <h2 className="text-base font-bold text-[#1f3318]">{title}</h2>
          <p className="text-sm text-[#35402f] leading-relaxed whitespace-pre-line">{message}</p>
        </div>
      </div>
      {requirePassword && (
        <div className="space-y-1.5">
          <label htmlFor="confirm-pw" className="block text-xs font-semibold text-[#1f3318]">
            Konfirmasi Password Bendahara
          </label>
          <input
            id="confirm-pw"
            type="password"
            autoComplete="current-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder="Masukkan password akun Anda"
            className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg bg-white text-[#171d14] min-h-[44px]"
          />
        </div>
      )}
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e1e7db]">
        <button
          type="button"
          disabled={loading}
          onClick={() => { setPw(""); onCancel(); }}
          className="px-4 py-2 rounded-lg border border-[#cdd6c5] bg-white hover:bg-[#f6f8f4] text-[#171d14] text-xs font-semibold min-h-[40px] disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={loading || (requirePassword && !pw.trim())}
          onClick={() => {
            const val = pw;
            setPw("");
            onConfirm(requirePassword ? val : undefined);
          }}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold min-h-[40px] disabled:opacity-70 ${meta.btn}`}
        >
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden={true} />}
          {loading ? "Memproses..." : confirmLabel}
        </button>
      </div>
    </ModalBackdrop>
  );
}
