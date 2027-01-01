"use client";

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { formatRupiah } from "@/lib/pricing";

export function PriceDeltaBadge({
  current,
  previous,
}: {
  current: number | null;
  previous: number | null;
}) {
  if (current === null || previous === null) return null;
  const diff = current - previous;
  if (diff === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#f1f5ec] text-[#525e4c] text-xs font-medium tab-nums">
        <Minus className="w-3 h-3" aria-hidden={true} />
        Tetap
      </span>
    );
  }
  if (diff > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#ecf3e5] text-[#3a5c1e] text-xs font-semibold tab-nums">
        <ArrowUpRight className="w-3 h-3" aria-hidden={true} />
        +{formatRupiah(diff)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 text-xs font-semibold tab-nums">
      <ArrowDownRight className="w-3 h-3" aria-hidden={true} />
      -{formatRupiah(Math.abs(diff))}
    </span>
  );
}
