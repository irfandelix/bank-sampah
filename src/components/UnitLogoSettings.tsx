"use client";

import { useRef, useState } from "react";
import { ImageUp, RotateCcw } from "lucide-react";
import type { UnitInfo } from "@/lib/types";

const DEFAULT_LOGO = "/logo-dlh.jpg";
const MAX_DIMENSION = 256;

async function compressImageToDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    throw new Error("Pilih file gambar PNG, JPG, atau WebP.");
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak mendukung pemrosesan gambar.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  if (dataUrl.length > 120_000) {
    return canvas.toDataURL("image/jpeg", 0.65);
  }
  return dataUrl;
}

interface UnitLogoSettingsProps {
  currentUnitId: string;
  units: UnitInfo[];
  isInduk: boolean;
  onSaveLogo: (unitId: string, logoUrl: string) => Promise<{ ok: boolean; message: string }>;
  onFeedback: (res: { ok: boolean; message: string }) => void;
}

export function UnitLogoSettings({
  currentUnitId,
  units,
  isInduk,
  onSaveLogo,
  onFeedback,
}: UnitLogoSettingsProps) {
  const [selectedUnitId, setSelectedUnitId] = useState(currentUnitId);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const activeUnit = units.find((u) => u.id === selectedUnitId) ?? units[0];
  const previewSrc = activeUnit?.logoUrl || DEFAULT_LOGO;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeUnit) return;
    setSaving(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const res = await onSaveLogo(activeUnit.id, dataUrl);
      onFeedback(res);
    } catch (err) {
      onFeedback({ ok: false, message: err instanceof Error ? err.message : "Gagal memproses gambar" });
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    if (!activeUnit) return;
    setSaving(true);
    try {
      const res = await onSaveLogo(activeUnit.id, "");
      onFeedback(res);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="no-print bg-white border border-[#e1e7db] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <img
          src={previewSrc}
          alt={`Logo ${activeUnit?.nama ?? "Bank Sampah"}`}
          className="w-14 h-14 rounded-xl object-cover border border-[#e1e7db] bg-white shrink-0"
        />
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-sm font-bold text-[#1f3318]">Logo Profil Unit</h2>
          <p className="text-xs text-[#525e4c]">
            PNG/JPG/WebP otomatis diperkecil ke 256px. Tampil di sidebar, header HP, dan kop cetak.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {isInduk && units.length > 1 && (
          <select
            aria-label="Pilih unit untuk ubah logo"
            value={activeUnit?.id ?? currentUnitId}
            onChange={(e) => setSelectedUnitId(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-[#cdd6c5] rounded-lg bg-white text-[#171d14] min-h-[42px]"
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.unitCode} · {u.nama}
              </option>
            ))}
          </select>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          type="button"
          disabled={saving}
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] disabled:opacity-60 text-white text-xs font-semibold min-h-[42px]"
        >
          <ImageUp className="w-3.5 h-3.5" aria-hidden={true} />
          {saving ? "Menyimpan..." : "Ganti Logo"}
        </button>
        {activeUnit?.logoUrl && (
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e1e7db] bg-white hover:bg-[#f1f5ec] text-[#525e4c] text-xs font-medium min-h-[42px]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden={true} />
            Reset
          </button>
        )}
      </div>
    </section>
  );
}
