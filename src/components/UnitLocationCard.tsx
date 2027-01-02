"use client";

import { useState } from "react";
import { ExternalLink, Loader2, LocateFixed, MapPin } from "lucide-react";
import { ThemedSelect } from "@/components/ThemedSelect";
import type { UnitInfo } from "@/lib/types";

interface UnitLocationCardProps {
  currentUnitId: string;
  units: UnitInfo[];
  isInduk: boolean;
  onSaveLocation: (unitId: string, lat: number, lng: number) => Promise<{ ok: boolean; message: string }>;
  onFeedback: (res: { ok: boolean; message: string }) => void;
}

export function UnitLocationCard({
  currentUnitId,
  units,
  isInduk,
  onSaveLocation,
  onFeedback,
}: UnitLocationCardProps) {
  const [selectedUnitId, setSelectedUnitId] = useState(currentUnitId);
  const [locating, setLocating] = useState(false);

  const activeUnit = units.find((u) => u.id === selectedUnitId) ?? units[0];
  const hasCoords = typeof activeUnit?.lat === "number" && typeof activeUnit?.lng === "number";

  function handleCaptureGps() {
    if (!activeUnit) return;
    if (!("geolocation" in navigator)) {
      onFeedback({ ok: false, message: "Browser atau perangkat ini tidak mendukung GPS." });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await onSaveLocation(activeUnit.id, pos.coords.latitude, pos.coords.longitude);
          onFeedback(res);
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        const msg =
          err.code === err.PERMISSION_DENIED
            ? "Izin lokasi ditolak. Aktifkan izin lokasi browser/HP lalu coba lagi."
            : "Gagal mengambil titik GPS. Pastikan GPS HP aktif dan sinyal cukup.";
        onFeedback({ ok: false, message: msg });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  return (
    <section className="no-print bg-white border border-[#e1e7db] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        <span className="w-12 h-12 rounded-xl bg-[#ecf3e5] text-[#487126] flex items-center justify-center shrink-0">
          <MapPin className="w-5 h-5" aria-hidden={true} />
        </span>
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-sm font-bold text-[#1f3318]">Titik Lokasi Unit (GPS)</h2>
          <p className="text-xs text-[#525e4c]">
            {hasCoords
              ? `Tersimpan: ${activeUnit!.lat!.toFixed(5)}, ${activeUnit!.lng!.toFixed(5)}`
              : "Belum ada titik GPS. Tekan tombol saat Anda berada di lokasi unit agar tampil di peta Sragen."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {isInduk && units.length > 1 && (
          <ThemedSelect
            ariaLabel="Pilih unit untuk simpan lokasi GPS"
            value={activeUnit?.id ?? currentUnitId}
            onChange={setSelectedUnitId}
            options={units.map((u) => ({ value: u.id, label: `${u.unitCode} · ${u.nama}` }))}
            compact
            fullWidth={false}
          />
        )}
        {hasCoords && (
          <a
            href={`https://www.google.com/maps?q=${activeUnit!.lat},${activeUnit!.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#cdd6c5] bg-white hover:bg-[#f1f5ec] text-[#35402f] text-xs font-semibold min-h-[42px]"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden={true} />
            Maps
          </a>
        )}
        <button
          type="button"
          disabled={locating}
          onClick={handleCaptureGps}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] disabled:opacity-60 text-white text-xs font-semibold min-h-[42px]"
        >
          {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden={true} /> : <LocateFixed className="w-3.5 h-3.5" aria-hidden={true} />}
          {locating ? "Mengambil GPS..." : hasCoords ? "Perbarui Lokasi" : "Simpan Lokasi Saat Ini"}
        </button>
      </div>
    </section>
  );
}
