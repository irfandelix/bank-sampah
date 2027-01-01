"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS_FULL = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

interface MonthPickerProps {
  id?: string;
  value: string; // YYYY-MM
  onChange: (value: string) => void;
  ariaLabel?: string;
  fullWidth?: boolean;
  align?: "left" | "right";
}

export function MonthPicker({
  id,
  value,
  onChange,
  ariaLabel = "Pilih bulan",
  fullWidth = false,
  align = "right",
}: MonthPickerProps) {
  const [open, setOpen] = useState(false);
  const [parsedYear, parsedMonth] = (() => {
    const [y, m] = value.split("-").map(Number);
    if (!y || !m) {
      const now = new Date();
      return [now.getFullYear(), now.getMonth() + 1];
    }
    return [y, m];
  })();
  const [viewYear, setViewYear] = useState(parsedYear);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) setViewYear(parsedYear);
  }, [open, parsedYear]);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function selectMonth(monthIndex: number) {
    const next = `${viewYear}-${String(monthIndex + 1).padStart(2, "0")}`;
    onChange(next);
    setOpen(false);
  }

  function selectCurrentMonth() {
    const now = new Date();
    const next = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    onChange(next);
    setOpen(false);
  }

  const displayLabel = `${MONTHS_FULL[parsedMonth - 1] ?? "Bulan"} ${parsedYear}`;

  return (
    <div ref={wrapRef} className={`relative ${fullWidth ? "w-full" : "inline-block"}`}>
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${fullWidth ? "w-full" : ""} inline-flex items-center justify-between gap-2.5 px-3 py-2 text-xs font-medium border border-[#cdd6c5] hover:border-[#487126] rounded-lg bg-white text-[#171d14] min-h-[40px] transition-colors tab-nums`}
      >
        <span className="truncate">{displayLabel}</span>
        <CalendarDays className="w-3.5 h-3.5 text-[#487126] shrink-0" aria-hidden={true} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={ariaLabel}
          className={`absolute z-40 mt-1.5 w-[248px] bg-white border border-[#e1e7db] rounded-2xl p-3 space-y-3 shadow-lg shadow-black/5 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {/* Year stepper */}
          <div className="flex items-center justify-between px-1 py-1 rounded-xl bg-[#f1f5ec]">
            <button
              type="button"
              aria-label="Tahun sebelumnya"
              onClick={() => setViewYear((y) => y - 1)}
              className="p-1.5 rounded-lg text-[#35402f] hover:bg-white transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden={true} />
            </button>
            <span className="text-sm font-bold text-[#1f3318] tab-nums">{viewYear}</span>
            <button
              type="button"
              aria-label="Tahun berikutnya"
              onClick={() => setViewYear((y) => y + 1)}
              className="p-1.5 rounded-lg text-[#35402f] hover:bg-white transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" aria-hidden={true} />
            </button>
          </div>

          {/* 4x3 Month grid */}
          <div className="grid grid-cols-4 gap-1.5">
            {MONTHS_SHORT.map((label, idx) => {
              const isSelected = viewYear === parsedYear && idx + 1 === parsedMonth;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => selectMonth(idx)}
                  className={`py-2 px-1 rounded-lg text-xs font-semibold transition-colors min-h-[36px] ${
                    isSelected
                      ? "bg-[#487126] text-white"
                      : "text-[#35402f] hover:bg-[#ecf3e5] hover:text-[#1f3318]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between pt-2 border-t border-[#e1e7db]">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2 py-1 text-xs font-medium text-[#525e4c] hover:text-[#171d14]"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={selectCurrentMonth}
              className="px-2.5 py-1 rounded-lg bg-[#ecf3e5] hover:bg-[#dce9cf] text-xs font-semibold text-[#3a5c1e]"
            >
              Bulan ini
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
