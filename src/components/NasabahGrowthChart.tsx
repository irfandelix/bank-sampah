"use client";

import { useMemo, useState } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { formatKg, formatRupiah } from "@/lib/pricing";
import type { DepositTransaction } from "@/lib/types";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

interface MonthlyBucket {
  key: string; // YYYY-MM
  label: string;
  beratGram: number;
  nasabah80: number;
  count: number;
}

export function NasabahGrowthChart({ deposits }: { deposits: DepositTransaction[] }) {
  const [metric, setMetric] = useState<"berat" | "rupiah">("berat");

  const monthly = useMemo<MonthlyBucket[]>(() => {
    const map = new Map<string, MonthlyBucket>();
    for (const tx of deposits) {
      const d = new Date(tx.tanggal);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = `${SHORT_MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
      const prev = map.get(key) ?? { key, label, beratGram: 0, nasabah80: 0, count: 0 };
      prev.beratGram += tx.items.reduce((sum, i) => sum + i.beratGram, 0);
      prev.nasabah80 += tx.bagianNasabah;
      prev.count += 1;
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key)).slice(-6);
  }, [deposits]);

  if (monthly.length === 0) {
    return (
      <section className="bg-white border border-[#e1e5e3] rounded-xl p-4">
        <h2 className="text-sm font-bold text-[#1a3d4a]">Grafik Setoran Bulanan</h2>
        <p className="text-xs text-[#4b5563] mt-2">Belum ada data setoran untuk ditampilkan.</p>
      </section>
    );
  }

  const latest = monthly[monthly.length - 1];
  const prev = monthly.length >= 2 ? monthly[monthly.length - 2] : null;
  const maxValue = Math.max(
    ...monthly.map((m) => (metric === "berat" ? m.beratGram : m.nasabah80)),
    1,
  );

  const deltaVal = prev
    ? metric === "berat"
      ? latest.beratGram - prev.beratGram
      : latest.nasabah80 - prev.nasabah80
    : null;
  const deltaPct =
    prev && (metric === "berat" ? prev.beratGram : prev.nasabah80) > 0
      ? Math.round(
          ((deltaVal ?? 0) / (metric === "berat" ? prev.beratGram : prev.nasabah80)) * 100,
        )
      : null;

  return (
    <section className="bg-white border border-[#e1e5e3] rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#1a3d4a]">Grafik Setoran &amp; Pertumbuhan Bulanan</h2>
          <p className="text-xs text-[#4b5563]">Pantau jumlah kg terjual dan tabungan bersih (80%) tiap bulan.</p>
        </div>
        <div className="inline-flex p-1 bg-[#f3f5f4] rounded-lg border border-[#e1e5e3]" role="tablist" aria-label="Pilih metrik grafik">
          <button
            type="button"
            role="tab"
            aria-selected={metric === "berat"}
            onClick={() => setMetric("berat")}
            className={`px-3 py-1.5 text-xs font-semibold rounded min-h-[34px] ${
              metric === "berat" ? "bg-white text-[#0f766e] border border-[#e1e5e3]" : "text-[#4b5563]"
            }`}
          >
            Berat (kg)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={metric === "rupiah"}
            onClick={() => setMetric("rupiah")}
            className={`px-3 py-1.5 text-xs font-semibold rounded min-h-[34px] ${
              metric === "rupiah" ? "bg-white text-[#0f766e] border border-[#e1e5e3]" : "text-[#4b5563]"
            }`}
          >
            Nilai 80%
          </button>
        </div>
      </div>

      {/* Ringkasan Bulan Terakhir vs Bulan Sebelumnya */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#f7f9f8] border border-[#e1e5e3] text-xs">
        <div>
          <span className="text-[#4b5563]">Bulan terakhir ({latest.label}): </span>
          <strong className="text-[#1a3d4a] tab-nums">
            {metric === "berat" ? formatKg(latest.beratGram) : formatRupiah(latest.nasabah80)}
          </strong>
          <span className="text-[#4b5563] ml-1">({latest.count} setoran)</span>
        </div>
        {deltaVal !== null ? (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold tab-nums ${
              deltaVal >= 0
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-amber-50 text-amber-800 border border-amber-200"
            }`}
          >
            {deltaVal >= 0 ? (
              <TrendingUp className="w-3.5 h-3.5" aria-hidden={true} />
            ) : (
              <TrendingDown className="w-3.5 h-3.5" aria-hidden={true} />
            )}
            {deltaVal >= 0 ? "+" : ""}
            {metric === "berat" ? formatKg(deltaVal) : formatRupiah(deltaVal)}
            {deltaPct !== null ? ` (${deltaPct >= 0 ? "+" : ""}${deltaPct}%)` : ""} vs {prev?.label}
          </span>
        ) : (
          <span className="text-[#4b5563]">Belum ada bulan pembanding</span>
        )}
      </div>

      {/* Responsive Bar Chart */}
      <div className="grid grid-flow-col auto-cols-fr gap-3 items-end pt-2 h-40 border-b border-[#e1e5e3]" role="img" aria-label="Grafik batang setoran nasabah per bulan">
        {monthly.map((m) => {
          const val = metric === "berat" ? m.beratGram : m.nasabah80;
          const pct = Math.max(Math.round((val / maxValue) * 100), 8);
          const isLatest = m.key === latest.key;
          return (
            <div key={m.key} className="flex flex-col items-center justify-end h-full gap-1.5 min-w-0">
              <span className="text-xs font-semibold tab-nums text-[#0a0a0a] truncate max-w-full">
                {metric === "berat" ? formatKg(m.beratGram) : formatRupiah(m.nasabah80)}
              </span>
              <div
                className={`w-full max-w-[64px] rounded-t-md transition-all ${
                  isLatest ? "bg-[#0f766e]" : "bg-[#99d5c9]"
                }`}
                style={{ height: `${pct}%` }}
                title={`${m.label}: ${formatKg(m.beratGram)} · ${formatRupiah(m.nasabah80)}`}
              />
            </div>
          );
        })}
      </div>
      <div className="grid grid-flow-col auto-cols-fr gap-3 text-center text-xs text-[#4b5563]">
        {monthly.map((m) => (
          <div key={m.key} className="truncate font-medium">
            {m.label}
          </div>
        ))}
      </div>
    </section>
  );
}
