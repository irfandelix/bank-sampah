import { APP_CONFIG } from "./config";
import type { DepositItemSnapshot, PriceHistoryEntry, WasteCategory } from "./types";

export function kgToGram(kg: number): number {
  return Math.round(kg * 1000);
}

export function gramToKg(gram: number): number {
  return gram / 1000;
}

export function formatRupiah(value: number): string {
  const abs = Math.abs(Math.round(value));
  const formatted = new Intl.NumberFormat("id-ID").format(abs);
  return value < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function formatRupiahExact(value: number): string {
  const formatted = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `Rp ${formatted}`;
}

export function formatKg(gram: number): string {
  const kg = gram / 1000;
  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: kg % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 2,
  }).format(kg)} kg`;
}

export function formatDateID(dateInput: Date | string): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatDateTimeID(dateInput: Date | string): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${formatDateID(d)}, ${hh}:${min} WIB`;
}

export function toISODate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Mengembalikan hari Jumat pada pekan yang sama (Minggu=0..Sabtu=6; pekan dimulai Senin).
 */
export function getFridayOfWeek(dateInput: Date | string): Date {
  const d = typeof dateInput === "string" ? new Date(dateInput) : new Date(dateInput);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + mondayOffset + 4);
  return d;
}

/**
 * Daftar seluruh tanggal Jumat dalam satu bulan tertentu (monthIndex 0-11).
 */
export function getFridaysInMonth(year: number, monthIndex: number): Date[] {
  const fridays: Date[] = [];
  const d = new Date(year, monthIndex, 1);
  while (d.getMonth() === monthIndex) {
    if (d.getDay() === 5) fridays.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return fridays;
}

/**
 * Nomor Minggu X dalam 1 bulan berdasarkan urutan hari Jumat.
 */
export function getFridayWeekInMonth(dateInput: Date | string): { weekNumber: number; friday: Date } {
  const friday = getFridayOfWeek(dateInput);
  const weekNumber = Math.floor((friday.getDate() - 1) / 7) + 1;
  return { weekNumber, friday };
}

export function formatFridayLabel(dateInput: Date | string): string {
  const { weekNumber, friday } = getFridayWeekInMonth(dateInput);
  return `Minggu ${weekNumber} (update per tanggal ${formatDateID(friday)})`;
}

/**
 * Kalkulasi presisi per item; pembulatan Rupiah penuh HANYA pada total akhir 80/20.
 */
export function calculateDepositTotals(
  draftItems: { sampahId: string; beratGram: number }[],
  categories: WasteCategory[],
  nasabahSharePercent: number = APP_CONFIG.nasabahSharePercent,
): {
  items: DepositItemSnapshot[];
  totalKotorPresisi: number;
  totalKotor: number;
  bagianNasabah: number;
  bagianPengelola: number;
} {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const items: DepositItemSnapshot[] = [];
  let totalKotorPresisi = 0;

  for (const raw of draftItems) {
    const cat = catMap.get(raw.sampahId);
    if (!cat || raw.beratGram <= 0) continue;
    const subtotalKotorPresisi = (raw.beratGram * cat.hargaPerKg) / 1000;
    totalKotorPresisi += subtotalKotorPresisi;
    items.push({
      sampahId: cat.id,
      namaSaatTransaksi: cat.nama,
      beratGram: raw.beratGram,
      hargaPerKgSaatTransaksi: cat.hargaPerKg,
      subtotalKotorPresisi,
    });
  }

  const totalKotor = Math.round(totalKotorPresisi);
  const bagianNasabah = Math.round(totalKotor * (nasabahSharePercent / 100));
  const bagianPengelola = totalKotor - bagianNasabah;

  return { items, totalKotorPresisi, totalKotor, bagianNasabah, bagianPengelola };
}

export interface CarryForwardRow {
  weekNumber: number;
  fridayISO: string;
  label: string;
  hargaPerKg: number | null;
  isCarryForward: boolean;
  actualUpdatedAt?: string;
}

/**
 * Membangun tabel/grafik harga mingguan (step carry-forward) per bulan dengan patokan hari Jumat.
 */
export function buildMonthlyCarryForward(
  sampahId: string,
  history: PriceHistoryEntry[],
  year: number,
  monthIndex: number,
): CarryForwardRow[] {
  const relevant = history
    .filter((h) => h.sampahId === sampahId)
    .sort((a, b) => a.berlakuMulai.localeCompare(b.berlakuMulai));

  const fridays = getFridaysInMonth(year, monthIndex);
  let activePrice: number | null = null;

  // Cari harga aktif terakhir sebelum Jumat pertama bulan ini
  if (fridays.length > 0) {
    const firstFridayISO = toISODate(fridays[0]);
    for (const h of relevant) {
      if (h.tanggalAcuanJumat < firstFridayISO) {
        activePrice = h.hargaPerKg;
      }
    }
  }

  return fridays.map((friday, idx) => {
    const fridayISO = toISODate(friday);
    const updatesThisWeek = relevant.filter((h) => h.tanggalAcuanJumat === fridayISO);
    const latest = updatesThisWeek[updatesThisWeek.length - 1];

    if (latest) {
      activePrice = latest.hargaPerKg;
      return {
        weekNumber: idx + 1,
        fridayISO,
        label: `Minggu ${idx + 1} (update per tanggal ${formatDateID(friday)})`,
        hargaPerKg: latest.hargaPerKg,
        isCarryForward: false,
        actualUpdatedAt: latest.berlakuMulai,
      };
    }

    return {
      weekNumber: idx + 1,
      fridayISO,
      label: `Minggu ${idx + 1} (update per tanggal ${formatDateID(friday)})`,
      hargaPerKg: activePrice,
      isCarryForward: activePrice !== null,
    };
  });
}

export function verificationCode(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return `BS-${hash.toString(16).toUpperCase().padStart(6, "0").slice(0, 6)}`;
}

export type ReportPeriodMode = "bulan" | "minggu";

export function getMonthWeekOptions(monthKey: string): { fridayISO: string; label: string; weekNumber: number }[] {
  const [year, month] = monthKey.split("-").map(Number);
  if (!year || !month) return [];
  return getFridaysInMonth(year, month - 1).map((friday, idx) => ({
    fridayISO: toISODate(friday),
    weekNumber: idx + 1,
    label: `Minggu ${idx + 1} (Jumat ${formatDateID(friday)})`,
  }));
}

export function matchesReportPeriod(
  isoDateTime: string,
  mode: ReportPeriodMode,
  monthKey: string,
  fridayISO: string,
): boolean {
  const d = new Date(isoDateTime);
  if (Number.isNaN(d.getTime())) return false;
  if (mode === "bulan") {
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return ym === monthKey;
  }
  return toISODate(getFridayOfWeek(d)) === fridayISO;
}

export function formatReportPeriodLabel(mode: ReportPeriodMode, monthKey: string, fridayISO: string): string {
  if (mode === "bulan") {
    const [year, month] = monthKey.split("-").map(Number);
    const months = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ];
    return `Bulan ${months[(month || 1) - 1]} ${year}`;
  }
  const opt = getMonthWeekOptions(monthKey).find((o) => o.fridayISO === fridayISO);
  return opt ? `Minggu ${opt.weekNumber} (update per tanggal ${formatDateID(`${fridayISO}T09:00:00+07:00`)})` : `Pekan ${fridayISO}`;
}

export function buildWhatsAppUrl(message: string, noHp?: string): string {
  const digits = (noHp ?? "").replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function downloadCsv(filename: string, rows: (string | number)[][]): void {
  const delimiter = ";";
  const escapeCell = (cell: string | number) => {
    const s = String(cell ?? "");
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "\uFEFF" + rows.map((r) => r.map(escapeCell).join(delimiter)).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
