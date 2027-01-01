"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface ThemedSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  required?: boolean;
  compact?: boolean;
  fullWidth?: boolean;
}

export function ThemedSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "-- Pilih --",
  ariaLabel,
  disabled = false,
  required = false,
  compact = false,
  fullWidth = true,
}: ThemedSelectProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((o) => o.value === value);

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

  return (
    <div ref={wrapRef} className={`relative ${fullWidth ? "w-full min-w-0" : "inline-block min-w-0"}`}>
      {required && (
        <input
          tabIndex={-1}
          aria-hidden={true}
          required
          value={value}
          onChange={() => {}}
          className="sr-only pointer-events-none"
        />
      )}
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${fullWidth ? "w-full" : ""} inline-flex items-center justify-between gap-2 px-3 ${
          compact ? "py-2 text-xs min-h-[40px]" : "py-2 text-sm min-h-[44px]"
        } border border-[#cdd6c5] hover:border-[#487126] disabled:opacity-60 disabled:cursor-not-allowed rounded-lg bg-white text-[#171d14] transition-colors text-left`}
      >
        <span className={`truncate ${selected ? "text-[#171d14]" : "text-[#5b6472]"}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#487126] shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden={true}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel ?? placeholder}
          className="absolute left-0 right-0 z-40 mt-1.5 bg-white border border-[#e1e7db] rounded-xl p-1 max-h-64 overflow-y-auto shadow-lg shadow-black/5 space-y-0.5 min-w-[200px]"
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-xs text-[#525e4c] text-center">Belum ada pilihan</li>
          ) : (
            options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <li key={opt.value} role="option" aria-selected={isSelected}>
                  <button
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg ${
                      compact ? "text-xs" : "text-sm"
                    } flex items-center justify-between gap-2 transition-colors disabled:opacity-50 ${
                      isSelected
                        ? "bg-[#ecf3e5] text-[#1f3318] font-semibold"
                        : "text-[#171d14] hover:bg-[#f1f5ec]"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#487126] shrink-0" aria-hidden={true} />}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
