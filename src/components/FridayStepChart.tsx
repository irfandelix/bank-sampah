"use client";

import type { CarryForwardRow } from "@/lib/pricing";

export function FridayStepChart({ rows }: { rows: CarryForwardRow[] }) {
  const valid = rows.filter((r) => r.hargaPerKg !== null);
  if (valid.length === 0) {
    return <p className="text-xs text-[#525e4c] py-4">Belum ada riwayat harga untuk bulan ini.</p>;
  }

  const values = valid.map((r) => r.hargaPerKg as number);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = Math.max(maxVal - minVal, 100);
  const width = 320;
  const height = 88;
  const padX = 24;
  const padY = 16;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2 - 14;

  const xAt = (idx: number) =>
    rows.length === 1 ? width / 2 : padX + (idx / (rows.length - 1)) * innerW;
  const yAt = (val: number) => padY + innerH - ((val - minVal) / range) * innerH;

  const pathParts: string[] = [];
  let lastY: number | null = null;
  rows.forEach((row, idx) => {
    if (row.hargaPerKg === null) return;
    const x = xAt(idx);
    const y = yAt(row.hargaPerKg);
    if (lastY === null) {
      pathParts.push(`M ${x} ${y}`);
    } else {
      pathParts.push(`L ${x} ${lastY} L ${x} ${y}`);
    }
    lastY = y;
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto max-w-[360px]"
      role="img"
      aria-label="Grafik tangga harga acuan mingguan berpatokan hari Jumat"
    >
      <line x1={padX} y1={padY + innerH} x2={width - padX} y2={padY + innerH} stroke="#e1e7db" strokeWidth="1" />
      <path d={pathParts.join(" ")} fill="none" stroke="#487126" strokeWidth="2.5" strokeLinejoin="round" />
      {rows.map((row, idx) => {
        if (row.hargaPerKg === null) return null;
        const x = xAt(idx);
        const y = yAt(row.hargaPerKg);
        return (
          <g key={row.fridayISO}>
            <circle
              cx={x}
              cy={y}
              r="4.5"
              fill={row.isCarryForward ? "#ffffff" : "#487126"}
              stroke="#487126"
              strokeWidth="2"
            />
            <text x={x} y={height - 4} textAnchor="middle" fontSize="11" fill="#525e4c">
              M{row.weekNumber}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
