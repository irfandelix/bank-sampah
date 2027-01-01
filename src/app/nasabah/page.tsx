"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CalendarDays,
  History,
  Home,
  Lock,
  Printer,
  ReceiptText,
  User,
  Wallet,
} from "lucide-react";
import { AccountQrCode } from "@/components/AccountQrCode";
import { EmptyState } from "@/components/EmptyState";
import { PriceDeltaBadge } from "@/components/PriceDeltaBadge";
import { ThemedSelect } from "@/components/ThemedSelect";
import { AppShell, type NavItem } from "@/components/AppShell";
import { NoticeModal } from "@/components/AppModal";
import { FridayStepChart } from "@/components/FridayStepChart";
import { MonthPicker } from "@/components/MonthPicker";
import { NasabahGrowthChart } from "@/components/NasabahGrowthChart";
import { AccountStatusBadge, WithdrawalStatusBadge } from "@/components/StatusBadge";
import { APP_CONFIG } from "@/lib/config";
import {
  buildMonthlyCarryForward,
  formatDateID,
  formatDateTimeID,
  formatKg,
  formatReportPeriodLabel,
  formatRupiah,
  getMonthWeekOptions,
  matchesReportPeriod,
  verificationCode,
  type ReportPeriodMode,
} from "@/lib/pricing";
import { useStore } from "@/lib/store";

const NAV_ITEMS: NavItem[] = [
  { id: "beranda", label: "Beranda", icon: Home },
  { id: "mutasi", label: "Mutasi & PDF", icon: ReceiptText },
  { id: "harga", label: "Harga Jumat", icon: CalendarDays },
  { id: "akun", label: "Akun", icon: User },
];

export default function NasabahPage() {
  const { state, hydrated, currentUser, logout, requestWithdrawal } = useStore();
  const router = useRouter();
  const [tab, setTab] = useState("beranda");
  const [selectedCategoryId, setSelectedCategoryId] = useState("kardus");
  const [selectedMonth, setSelectedMonth] = useState("2026-02");
  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>("bulan");
  const [selectedFriday, setSelectedFriday] = useState("2026-02-20");
  const [printFormat, setPrintFormat] = useState<"struk" | "tabel">("struk");
  const [withdrawModal, setWithdrawModal] = useState(false);
  const [withdrawNote, setWithdrawNote] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) {
      router.replace("/login");
    } else if (currentUser.mustChangePassword) {
      router.replace("/ganti-password");
    } else if (currentUser.role !== "nasabah") {
      router.replace(`/${currentUser.role}`);
    }
  }, [hydrated, currentUser, router]);

  const myDeposits = useMemo(
    () => (currentUser ? state.deposits.filter((d) => d.nasabahId === currentUser.uid) : []),
    [state.deposits, currentUser],
  );
  const myWithdrawals = useMemo(
    () => (currentUser ? state.withdrawals.filter((w) => w.nasabahId === currentUser.uid) : []),
    [state.withdrawals, currentUser],
  );
  const myAdjustments = useMemo(
    () => (currentUser ? state.adjustments.filter((a) => a.nasabahId === currentUser.uid) : []),
    [state.adjustments, currentUser],
  );

  const hasPending = myWithdrawals.some((w) => w.status === "menunggu");
  const weekOptions = useMemo(() => getMonthWeekOptions(selectedMonth), [selectedMonth]);
  const activeFriday = weekOptions.some((w) => w.fridayISO === selectedFriday)
    ? selectedFriday
    : (weekOptions[0]?.fridayISO ?? "");

  const periodDeposits = useMemo(
    () => myDeposits.filter((d) => matchesReportPeriod(d.tanggal, periodMode, selectedMonth, activeFriday)),
    [myDeposits, periodMode, selectedMonth, activeFriday],
  );
  const periodWithdrawals = useMemo(
    () => myWithdrawals.filter((w) => matchesReportPeriod(w.diajukanPada, periodMode, selectedMonth, activeFriday)),
    [myWithdrawals, periodMode, selectedMonth, activeFriday],
  );
  const periodAdjustments = useMemo(
    () => myAdjustments.filter((a) => matchesReportPeriod(a.tanggal, periodMode, selectedMonth, activeFriday)),
    [myAdjustments, periodMode, selectedMonth, activeFriday],
  );
  const periodLabel = formatReportPeriodLabel(periodMode, selectedMonth, activeFriday);
  const periodTotalGram = periodDeposits.reduce((s, d) => s + d.items.reduce((a, i) => a + i.beratGram, 0), 0);
  const periodTotalKotor = periodDeposits.reduce((s, d) => s + d.totalKotor, 0);
  const periodTotalPengelola = periodDeposits.reduce((s, d) => s + d.bagianPengelola, 0);
  const periodTotalNasabah = periodDeposits.reduce((s, d) => s + d.bagianNasabah, 0);

  const [yearNum, monthNum] = selectedMonth.split("-").map(Number);
  const carryRows = useMemo(
    () => buildMonthlyCarryForward(selectedCategoryId, state.priceHistory, yearNum, monthNum - 1),
    [selectedCategoryId, state.priceHistory, yearNum, monthNum],
  );

  const selectedCategory = state.categories.find((c) => c.id === selectedCategoryId);
  const printVerifyCode = useMemo(
    () => verificationCode(`${currentUser?.noRekening ?? ""}-${periodMode}-${selectedMonth}-${activeFriday}-${periodDeposits.length}-${currentUser?.saldo ?? 0}`),
    [currentUser, periodMode, selectedMonth, activeFriday, periodDeposits.length],
  );

  if (!hydrated || !currentUser || currentUser.role !== "nasabah") {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#f6f8f4]">
        <p className="text-sm text-[#525e4c]">Memuat portal nasabah...</p>
      </main>
    );
  }

  async function handleWithdrawSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await requestWithdrawal(withdrawNote);
    setFeedback(res);
    if (res.ok) {
      setWithdrawNote("");
      setWithdrawModal(false);
    }
  }

  function handlePrint() {
    setTab("mutasi");
    setTimeout(() => window.print(), 100);
  }

  const totalBeratMineGram = myDeposits.reduce((sum, d) => sum + d.items.reduce((a, i) => a + i.beratGram, 0), 0);
  const total80Mine = myDeposits.reduce((sum, d) => sum + d.bagianNasabah, 0);

  return (
    <AppShell
      user={currentUser}
      subtitle={state.currentUnit?.nama ?? "Portal Nasabah"}
      logoUrl={state.currentUnit?.logoUrl}
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={setTab}
      onLogout={async () => { await logout(); router.replace("/login"); }}
    >
      {/* Print-Only Header */}
      <div className="print-only hidden border-b border-slate-300 pb-3 mb-4">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-lg font-bold text-black">{APP_CONFIG.unitName}</h1>
            <p className="text-xs text-slate-700">{APP_CONFIG.institutionName}</p>
            <p className="text-xs text-slate-700 mt-1">
              {printFormat === "struk" ? "Struk Rincian Tabungan Sampah" : "Rekening Koran Tabungan Sampah"}
            </p>
          </div>
          <div className="text-right text-xs text-slate-700 tab-nums">
            <div>No. Rek: <strong>{currentUser.noRekening}</strong></div>
            <div>Nama: <strong>{currentUser.nama}</strong></div>
            <div>Periode: {periodLabel}</div>
          </div>
        </div>
      </div>

      <NoticeModal
        open={Boolean(feedback)}
        variant={feedback?.ok ? "success" : "error"}
        title={feedback?.ok ? "Berhasil" : "Gagal"}
        message={feedback?.message ?? ""}
        onClose={() => setFeedback(null)}
      />

      {/* BERANDA */}
      {tab === "beranda" && (
        <div className="space-y-4 sm:space-y-5 tab-panel-in">
          {/* Greeting */}
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-[#525e4c] truncate">{APP_CONFIG.unitName}</p>
              <h1 className="text-xl sm:text-2xl font-bold text-[#1f3318] tracking-tight truncate">
                Halo, {currentUser.nama}
              </h1>
            </div>
            <span className="shrink-0 text-xs px-2.5 py-1 rounded-full bg-[#ecf3e5] text-[#3a5c1e] font-medium tab-nums">
              {currentUser.noRekening}
            </span>
          </div>

          {/* White Balance Card + Leaf Watermark + Sparkline + 3 Circular Quick Actions */}
          <section className="relative overflow-hidden spotlight-card rounded-2xl p-4 sm:p-6">
            <svg
              aria-hidden="true"
              viewBox="0 0 120 120"
              className="pointer-events-none absolute -right-4 -top-4 w-32 h-32 text-[#487126] opacity-[0.09]"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
            >
              <path d="M98 18C62 18 32 42 26 88c42-4 72-32 72-70Z" />
              <path d="M26 88c18-20 40-40 68-66" />
            </svg>
            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#35402f]">
                  <Wallet className="w-3.5 h-3.5 text-[#487126]" aria-hidden={true} />
                  <span>Saldo Tabungan Aktif</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-3xl sm:text-4xl font-bold tracking-tight text-[#171d14] tab-nums">
                    {formatRupiah(currentUser.saldo)}
                  </div>
                  {(() => {
                    if (myDeposits.length < 2) return null;
                    const pts = myDeposits.slice(0, 6).reverse().map((d) => d.bagianNasabah);
                    const maxP = Math.max(...pts, 1);
                    const coords = pts
                      .map((v, i) => `${(i / Math.max(pts.length - 1, 1)) * 64},${22 - (v / maxP) * 18}`)
                      .join(" ");
                    return (
                      <svg
                        viewBox="0 0 64 24"
                        className="w-16 h-6 text-[#487126] shrink-0"
                        aria-hidden="true"
                        fill="none"
                      >
                        <polyline points={coords} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    );
                  })()}
                </div>
                {(() => {
                  const entries = Object.entries(currentUser.saldoByUnit ?? {});
                  if (entries.length <= 1) {
                    return (
                      <p className="text-xs text-[#525e4c]">
                        Unit terdaftar: {state.currentUnit?.nama ?? APP_CONFIG.unitName}
                      </p>
                    );
                  }
                  return (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#525e4c] pt-1">
                      {entries.map(([uId, amount]) => {
                        const uName = state.units?.find((u) => u.id === uId)?.nama ?? uId;
                        return (
                          <span key={uId} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f1f5ec] border border-[#e1e7db] tab-nums">
                            <span>{uName}:</span>
                            <strong className="text-[#1f3318]">{formatRupiah(amount)}</strong>
                          </span>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              <div className="flex items-center gap-4 sm:gap-5 no-print">
                <button
                  type="button"
                  onClick={() => setTab("mutasi")}
                  className="flex flex-col items-center gap-1.5 min-w-[56px] group"
                >
                  <span className="w-11 h-11 rounded-full bg-[#ecf3e5] text-[#487126] group-hover:bg-[#dce9cf] flex items-center justify-center transition-colors">
                    <History className="w-5 h-5" aria-hidden={true} />
                  </span>
                  <span className="text-xs font-medium text-[#35402f]">Riwayat</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawModal(true)}
                  disabled={currentUser.saldo <= 0 || hasPending}
                  className="flex flex-col items-center gap-1.5 min-w-[56px] group disabled:opacity-50"
                >
                  <span className="w-11 h-11 rounded-full bg-[#ecf3e5] text-[#487126] group-hover:bg-[#dce9cf] group-disabled:bg-slate-100 group-disabled:text-slate-400 flex items-center justify-center transition-colors">
                    <Banknote className="w-5 h-5" aria-hidden={true} />
                  </span>
                  <span className="text-xs font-medium text-[#35402f]">Tarik</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex flex-col items-center gap-1.5 min-w-[56px] group"
                >
                  <span className="w-11 h-11 rounded-full bg-[#ecf3e5] text-[#487126] group-hover:bg-[#dce9cf] flex items-center justify-center transition-colors">
                    <Printer className="w-5 h-5" aria-hidden={true} />
                  </span>
                  <span className="text-xs font-medium text-[#35402f]">Struk</span>
                </button>
              </div>
            </div>
          </section>

          {/* 2-Column Action Strip (matching Pick Up / Drop Off pattern) */}
          <div className="space-y-2 no-print">
            <h2 className="text-sm font-bold text-[#1f3318]">Layanan Cepat</h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setWithdrawModal(true)}
                disabled={currentUser.saldo <= 0 || hasPending}
                className="flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl bg-white border border-[#e1e7db] hover:border-[#b9cca7] disabled:opacity-60 text-left transition-colors min-h-[68px]"
              >
                <span className="w-10 h-10 rounded-xl bg-[#ecf3e5] text-[#487126] flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" aria-hidden={true} />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#171d14] truncate">Tarik Tunai</div>
                  <div className="text-xs text-[#525e4c] truncate">
                    {hasPending ? "Menunggu ACC" : currentUser.saldo <= 0 ? "Saldo Rp 0" : "Ajukan penuh"}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTab("harga")}
                className="flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl bg-white border border-[#e1e7db] hover:border-[#b9cca7] text-left transition-colors min-h-[68px]"
              >
                <span className="w-10 h-10 rounded-xl bg-[#ecf3e5] text-[#487126] flex items-center justify-center shrink-0">
                  <CalendarDays className="w-5 h-5" aria-hidden={true} />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#171d14] truncate">Harga Jumat</div>
                  <div className="text-xs text-[#525e4c] truncate">Cek tarif /kg</div>
                </div>
              </button>
            </div>
          </div>

          <section className="grid grid-cols-2 gap-3">
            <div className="bg-white border border-[#e1e7db] rounded-2xl p-4">
              <div className="text-xs text-[#525e4c]">Total Berat Setoran</div>
              <div className="text-lg sm:text-xl font-bold tab-nums text-[#1f3318] mt-1">{formatKg(totalBeratMineGram)}</div>
            </div>
            <div className="bg-white border border-[#e1e7db] rounded-2xl p-4">
              <div className="text-xs text-[#525e4c]">Total Tabungan Masuk</div>
              <div className="text-lg sm:text-xl font-bold tab-nums text-[#487126] mt-1">{formatRupiah(total80Mine)}</div>
            </div>
          </section>

          <NasabahGrowthChart deposits={myDeposits} />

          <section className="bg-white border border-[#e1e7db] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#1f3318]">Setoran Terbaru</h2>
              <span className="inline-flex items-center gap-1 text-xs text-[#525e4c]">
                <Lock className="w-3 h-3" aria-hidden={true} />
                Harga terkunci
              </span>
            </div>
            {myDeposits.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title="Belum ada setoran sampah"
                description="Tunjukkan QR Code rekening di menu Akun saat menimbang di pos agar setoran masuk otomatis."
                action={
                  <button
                    type="button"
                    onClick={() => setTab("akun")}
                    className="px-4 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[40px]"
                  >
                    Lihat QR Rekening
                  </button>
                }
              />
            ) : (
              <ul className="divide-y divide-[#e1e7db]">
                {myDeposits.slice(0, 3).map((tx) => (
                  <li key={tx.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#171d14] truncate">
                        {tx.items.map((i) => `${i.namaSaatTransaksi} (${formatKg(i.beratGram)})`).join(", ")}
                      </div>
                      <div className="text-xs text-[#525e4c] tab-nums mt-0.5">
                        {formatDateID(tx.tanggal)} · Nilai kotor {formatRupiah(tx.totalKotor)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-[#487126] tab-nums">+{formatRupiah(tx.bagianNasabah)}</div>
                      <div className="text-xs text-[#525e4c]">Masuk tabungan</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* MUTASI & STRUK / REKENING KORAN PDF */}
      {tab === "mutasi" && (
        <div className="space-y-4 print-sheet">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-[#1f3318]">Mutasi &amp; Cetak Struk PDF</h1>
              <p className="text-xs text-[#525e4c]">Pilih periode 1 bulan atau 1 minggu untuk mencetak rincian detail.</p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-sm font-semibold min-h-[44px]"
            >
              <Printer className="w-4 h-4" aria-hidden={true} />
              Cetak / Simpan PDF ({printFormat === "struk" ? "Struk" : "Tabel"})
            </button>
          </div>

          {/* Filter Periode & Format Cetak */}
          <section className="no-print bg-white border border-[#e1e7db] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#525e4c]">Periode</label>
              <div className="grid grid-cols-2 p-1 bg-[#f6f8f4] rounded-lg border border-[#e1e7db]">
                <button
                  type="button"
                  onClick={() => setPeriodMode("bulan")}
                  className={`py-1.5 text-xs font-semibold rounded min-h-[40px] ${periodMode === "bulan" ? "bg-white text-[#487126] border border-[#e1e7db]" : "text-[#525e4c]"}`}
                >
                  1 Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodMode("minggu")}
                  className={`py-1.5 text-xs font-semibold rounded min-h-[40px] ${periodMode === "minggu" ? "bg-white text-[#487126] border border-[#e1e7db]" : "text-[#525e4c]"}`}
                >
                  1 Minggu
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="mutasi-month" className="block text-xs font-semibold text-[#525e4c]">Bulan</label>
              <MonthPicker
                id="mutasi-month"
                value={selectedMonth}
                onChange={setSelectedMonth}
                ariaLabel="Pilih bulan mutasi"
                fullWidth
                align="left"
              />
            </div>
            {periodMode === "minggu" ? (
              <div className="space-y-1">
                <label htmlFor="mutasi-week" className="block text-xs font-semibold text-[#525e4c]">Pilih Minggu (Jumat)</label>
                <ThemedSelect
                  id="mutasi-week"
                  value={activeFriday}
                  onChange={setSelectedFriday}
                  compact
                  options={weekOptions.map((w) => ({ value: w.fridayISO, label: w.label }))}
                />
              </div>
            ) : (
              <div className="space-y-1">
                <span className="block text-xs font-semibold text-[#525e4c]">Rentang Terpilih</span>
                <div className="px-3 py-2.5 text-xs rounded-lg bg-[#f1f5ec] border border-[#e1e7db] font-medium truncate">
                  {periodLabel}
                </div>
              </div>
            )}
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#525e4c]">Format Cetak</label>
              <div className="grid grid-cols-2 p-1 bg-[#f6f8f4] rounded-lg border border-[#e1e7db]">
                <button
                  type="button"
                  onClick={() => setPrintFormat("struk")}
                  className={`py-1.5 text-xs font-semibold rounded min-h-[40px] ${printFormat === "struk" ? "bg-white text-[#487126] border border-[#e1e7db]" : "text-[#525e4c]"}`}
                >
                  Struk
                </button>
                <button
                  type="button"
                  onClick={() => setPrintFormat("tabel")}
                  className={`py-1.5 text-xs font-semibold rounded min-h-[40px] ${printFormat === "tabel" ? "bg-white text-[#487126] border border-[#e1e7db]" : "text-[#525e4c]"}`}
                >
                  Tabel
                </button>
              </div>
            </div>
          </section>

          {printFormat === "struk" ? (
            <article className="print-receipt mx-auto w-full max-w-[420px] print:max-w-none print:mx-0 bg-white border border-dashed border-[#94a3b8] rounded-xl p-5 space-y-3 text-xs text-[#171d14]">
              <div className="no-print text-center border-b border-dashed border-[#94a3b8] pb-3 space-y-0.5">
                <div className="text-sm font-bold text-[#1f3318] uppercase tracking-wide">{APP_CONFIG.unitName}</div>
                <div className="text-[#525e4c]">{APP_CONFIG.institutionName}</div>
                <div className="font-semibold mt-1 pt-1">STRUK RINCIAN TABUNGAN</div>
                <div className="text-[#525e4c]">{periodLabel}</div>
              </div>

              <div className="space-y-1 border-b border-dashed border-[#94a3b8] pb-3 tab-nums">
                <div className="flex justify-between gap-2">
                  <span className="text-[#525e4c]">Nasabah</span>
                  <span className="font-semibold text-right">{currentUser.nama}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#525e4c]">No. Rekening</span>
                  <span className="font-mono font-semibold">{currentUser.noRekening}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#525e4c]">Saldo Aktif</span>
                  <span className="font-bold text-[#487126]">{formatRupiah(currentUser.saldo)}</span>
                </div>
              </div>

              <div className="space-y-2.5 border-b border-dashed border-[#94a3b8] pb-3">
                <div className="font-bold">Rincian Setoran ({periodDeposits.length} transaksi)</div>
                {periodDeposits.length === 0 ? (
                  <p className="text-[#525e4c] italic">Tidak ada setoran pada periode ini.</p>
                ) : (
                  periodDeposits.map((tx) => (
                    <div key={tx.id} className="space-y-1 pb-2 border-b border-dotted border-[#cbd5e1] last:border-b-0 last:pb-0">
                      <div className="flex justify-between font-semibold tab-nums">
                        <span>{formatDateID(tx.tanggal)}</span>
                        <span className="text-[#487126]">+{formatRupiah(tx.bagianNasabah)}</span>
                      </div>
                      {tx.items.map((item, idx) => (
                        <div key={`${tx.id}-${idx}`} className="flex justify-between gap-2 text-[#525e4c] pl-2 tab-nums">
                          <span>
                            {item.namaSaatTransaksi} ({formatKg(item.beratGram)} × {formatRupiah(item.hargaPerKgSaatTransaksi)})
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between text-[#525e4c] pl-2 tab-nums">
                        <span>Kotor {formatRupiah(tx.totalKotor)}</span>
                        <span>Pengelola 20%: {formatRupiah(tx.bagianPengelola)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-1 border-b border-dashed border-[#94a3b8] pb-3 tab-nums">
                <div className="flex justify-between">
                  <span className="text-[#525e4c]">Total Berat Periode</span>
                  <span className="font-semibold">{formatKg(periodTotalGram)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#525e4c]">Total Nilai Kotor (100%)</span>
                  <span className="font-semibold">{formatRupiah(periodTotalKotor)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#525e4c]">Dana Pengelolaan (20%)</span>
                  <span>{formatRupiah(periodTotalPengelola)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold pt-1 text-[#487126]">
                  <span>Total Masuk Tabungan</span>
                  <span>+{formatRupiah(periodTotalNasabah)}</span>
                </div>
              </div>

              {(periodWithdrawals.length > 0 || periodAdjustments.length > 0) && (
                <div className="space-y-1.5 border-b border-dashed border-[#94a3b8] pb-3 tab-nums">
                  {periodWithdrawals.map((w) => (
                    <div key={w.id} className="flex justify-between gap-2">
                      <span>Tarik Tunai ({w.status})</span>
                      <span className="font-semibold">{formatRupiah(w.nominal)}</span>
                    </div>
                  ))}
                  {periodAdjustments.map((a) => (
                    <div key={a.id} className="flex justify-between gap-2">
                      <span>Koreksi: {a.alasan}</span>
                      <span className="font-semibold">
                        {a.selisihRupiah > 0 ? `+${formatRupiah(a.selisihRupiah)}` : formatRupiah(a.selisihRupiah)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="no-print text-xs leading-relaxed text-[#525e4c] text-center space-y-1">
                <p>Harga tiap transaksi terkunci sesuai tanggal penimbangan. Pembulatan hanya di total akhir 80/20.</p>
                <p className="tab-nums">Dicetak: {formatDateTimeID(new Date())}</p>
                <p className="font-mono font-semibold text-[#171d14]">Verifikasi: {printVerifyCode}</p>
              </div>
            </article>
          ) : (
            <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#e1e7db] flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#1f3318]">Rincian Setoran ({periodLabel})</h2>
                <span className="text-xs text-[#525e4c] tab-nums">
                  Total Berat: <strong>{formatKg(periodTotalGram)}</strong> | Saldo Aktif: <strong>{formatRupiah(currentUser.saldo)}</strong>
                </span>
              </div>
              {periodDeposits.length === 0 ? (
                <p className="p-6 text-sm text-[#525e4c] text-center">Tidak ada transaksi setoran pada periode ini.</p>
              ) : (
                <>
                  {/* Mobile Card List (tanpa geser horizontal) */}
                  <ul className="sm:hidden print:hidden divide-y divide-[#e1e7db] text-xs">
                    {periodDeposits.map((tx) => (
                      <li key={tx.id} className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#1f3318] tab-nums">{formatDateID(tx.tanggal)}</span>
                          <span className="text-sm font-bold text-[#487126] tab-nums">+{formatRupiah(tx.bagianNasabah)}</span>
                        </div>
                        <div className="space-y-0.5 text-[#171d14]">
                          {tx.items.map((item, idx) => (
                            <div key={`${tx.id}-m-${idx}`}>
                              {item.namaSaatTransaksi}{" "}
                              <span className="text-[#525e4c] tab-nums">
                                ({formatKg(item.beratGram)} × {formatRupiah(item.hargaPerKgSaatTransaksi)}/kg)
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center justify-between text-[#525e4c] tab-nums pt-1 border-t border-dotted border-[#e1e7db]">
                          <span>Kotor {formatRupiah(tx.totalKotor)}</span>
                          <span>Pengelolaan {formatRupiah(tx.bagianPengelola)}</span>
                        </div>
                      </li>
                    ))}
                    <li className="p-3.5 bg-[#f1f5ec] flex items-center justify-between gap-2 font-bold tab-nums">
                      <span>Total ({formatKg(periodTotalGram)})</span>
                      <span className="text-[#487126]">+{formatRupiah(periodTotalNasabah)}</span>
                    </li>
                  </ul>

                  {/* Desktop & Print Table */}
                  <div className="hidden sm:block print:block overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                          <th className="py-2.5 px-3 font-semibold">Tanggal</th>
                          <th className="py-2.5 px-3 font-semibold">Rincian Item &amp; Harga Saat Setor</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Kotor</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Dana Pengelolaan</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Masuk Tabungan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e1e7db]">
                        {periodDeposits.map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-3 px-3 align-top tab-nums whitespace-nowrap">{formatDateID(tx.tanggal)}</td>
                            <td className="py-3 px-3 align-top space-y-1">
                              {tx.items.map((item, idx) => (
                                <div key={`${tx.id}-${idx}`}>
                                  <span className="font-medium text-[#171d14]">{item.namaSaatTransaksi}</span>{" "}
                                  <span className="text-[#525e4c] tab-nums">
                                    ({formatKg(item.beratGram)} × {formatRupiah(item.hargaPerKgSaatTransaksi)}/kg)
                                  </span>
                                </div>
                              ))}
                            </td>
                            <td className="py-3 px-3 align-top text-right tab-nums whitespace-nowrap">{formatRupiah(tx.totalKotor)}</td>
                            <td className="py-3 px-3 align-top text-right tab-nums whitespace-nowrap text-[#525e4c]">
                              {formatRupiah(tx.bagianPengelola)}
                            </td>
                            <td className="py-3 px-3 align-top text-right font-bold tab-nums whitespace-nowrap text-[#487126]">
                              +{formatRupiah(tx.bagianNasabah)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-[#f1f5ec] border-t border-[#e1e7db] font-bold">
                          <td className="py-2.5 px-3" colSpan={2}>Total Periode ({formatKg(periodTotalGram)})</td>
                          <td className="py-2.5 px-3 text-right tab-nums">{formatRupiah(periodTotalKotor)}</td>
                          <td className="py-2.5 px-3 text-right tab-nums text-[#525e4c]">{formatRupiah(periodTotalPengelola)}</td>
                          <td className="py-2.5 px-3 text-right tab-nums text-[#487126]">+{formatRupiah(periodTotalNasabah)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}
            </section>
          )}

          {printFormat === "tabel" && periodWithdrawals.length > 0 && (
            <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#e1e7db]">
                <h2 className="text-sm font-bold text-[#1f3318]">Riwayat Tarik Tunai (Penarikan Penuh)</h2>
              </div>
              <ul className="divide-y divide-[#e1e7db] text-xs">
                {periodWithdrawals.map((w) => (
                  <li key={w.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[#171d14]">{w.catatan}</div>
                      <div className="text-[#525e4c] tab-nums mt-0.5">Diajukan: {formatDateID(w.diajukanPada)}</div>
                    </div>
                    <div className="text-right space-y-1 shrink-0">
                      <div className="font-bold tab-nums">{formatRupiah(w.nominal)}</div>
                      <WithdrawalStatusBadge status={w.status} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {printFormat === "tabel" && periodAdjustments.length > 0 && (
            <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#e1e7db]">
                <h2 className="text-sm font-bold text-[#1f3318]">Jurnal Penyesuaian</h2>
              </div>
              <ul className="divide-y divide-[#e1e7db] text-xs">
                {periodAdjustments.map((a) => (
                  <li key={a.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[#171d14]">{a.alasan}</div>
                      <div className="text-[#525e4c] tab-nums mt-0.5">{formatDateID(a.tanggal)}</div>
                    </div>
                    <div className="font-bold tab-nums">{a.selisihRupiah > 0 ? `+${formatRupiah(a.selisihRupiah)}` : formatRupiah(a.selisihRupiah)}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Mandatory Footnote */}
          <footer className="bg-[#f1f5ec] border border-[#e1e7db] rounded-xl p-4 text-xs leading-relaxed text-[#525e4c] space-y-2">
            <p className="font-semibold text-[#171d14]">Catatan Rekening Koran:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>Harga satuan pada setiap baris transaksi adalah harga yang berlaku pada tanggal penimbangan (harga terkunci) dan tidak berubah mengikuti pembaruan harga periode berikutnya.</li>
              <li>Setiap transaksi setoran menggunakan skema bagi hasil 80% untuk tabungan nasabah dan 20% untuk dana operasional pengelolaan bank sampah (pembelian karung, penimbangan, pengangkutan, dan pemilahan). Pembulatan Rupiah penuh hanya dilakukan pada total akhir transaksi.</li>
              <li>Rekap acuan mingguan berpatokan pada hari Jumat dengan format Minggu X (update per tanggal dd/mm/yyyy); jika pada suatu minggu tidak ada pembaruan harga, nilai mengikuti penetapan terakhir sebelumnya.</li>
              <li>Riwayat transaksi bersifat terkunci. Koreksi salah input dilakukan melalui jurnal penyesuaian oleh bendahara, bukan menghapus atau menimpa riwayat lama.</li>
            </ul>
            <div className="pt-2 border-t border-[#e1e7db] flex flex-wrap items-center justify-between gap-2 tab-nums text-[#35402f]">
              <span>No. Rek: {currentUser.noRekening} | Dicetak: {formatDateTimeID(new Date())}</span>
              <span>Kode Verifikasi: <strong>{printVerifyCode}</strong></span>
            </div>
          </footer>
        </div>
      )}

      {/* HARGA ACUAN JUMAT */}
      {tab === "harga" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-[#1f3318]">Acuan Harga Mingguan (Patokan Jumat)</h1>
              <p className="text-xs text-[#525e4c] mt-0.5">{APP_CONFIG.categoryRevisionNote}</p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="month-pick" className="text-xs font-semibold text-[#525e4c]">Bulan</label>
              <MonthPicker
                id="month-pick"
                value={selectedMonth}
                onChange={setSelectedMonth}
                ariaLabel="Pilih bulan harga Jumat"
              />
            </div>
          </div>

          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 w-full sm:w-auto min-w-0">
                <label htmlFor="cat-pick" className="block text-xs font-semibold text-[#525e4c]">
                  Lihat Grafik Tangga (Carry-Forward)
                </label>
                <ThemedSelect
                  id="cat-pick"
                  value={selectedCategoryId}
                  onChange={setSelectedCategoryId}
                  options={state.categories.map((c) => ({
                    value: c.id,
                    label: `${c.nama} (${formatRupiah(c.hargaPerKg)}/kg)`,
                  }))}
                />
              </div>
              <FridayStepChart rows={carryRows} />
            </div>

            {/* Mobile Card List (tanpa geser horizontal) */}
            <ul className="sm:hidden divide-y divide-[#e1e7db] border border-[#e1e7db] rounded-lg text-xs">
              {carryRows.map((row, idx) => (
                <li key={row.fridayISO} className="p-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold text-[#171d14] leading-snug">{row.label}</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {row.hargaPerKg === null ? (
                        <span className="text-[#525e4c]">Belum ditetapkan</span>
                      ) : row.isCarryForward ? (
                        <span className="inline-flex px-2 py-0.5 rounded bg-[#f1f5ec] text-[#35402f] border border-[#e1e7db] font-medium">
                          Mengikuti minggu sebelumnya
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium">
                          Penetapan baru
                        </span>
                      )}
                      <PriceDeltaBadge current={row.hargaPerKg} previous={idx > 0 ? carryRows[idx - 1].hargaPerKg : null} />
                    </div>
                  </div>
                  <div className="text-right shrink-0 tab-nums">
                    <div className="font-bold text-[#487126]">
                      {row.hargaPerKg !== null ? `${formatRupiah(Math.round(row.hargaPerKg * 0.8))}/kg` : "-"}
                    </div>
                    <div className="text-[#525e4c] mt-0.5">
                      Acuan {row.hargaPerKg !== null ? formatRupiah(row.hargaPerKg) : "-"}
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto border border-[#e1e7db] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                    <th className="py-2.5 px-3 font-semibold">Periode ({selectedCategory?.nama})</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Harga Acuan / kg</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Terima Bersih / kg</th>
                    <th className="py-2.5 px-3 font-semibold">Status Acuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e7db]">
                  {carryRows.map((row, idx) => (
                    <tr key={row.fridayISO}>
                      <td className="py-2.5 px-3 font-medium text-[#171d14]">{row.label}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tab-nums text-[#35402f]">
                        {row.hargaPerKg !== null ? formatRupiah(row.hargaPerKg) : "-"}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tab-nums text-[#487126]">
                        {row.hargaPerKg !== null ? formatRupiah(Math.round(row.hargaPerKg * 0.8)) : "-"}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {row.hargaPerKg === null ? (
                            <span className="text-[#525e4c]">Belum ditetapkan</span>
                          ) : row.isCarryForward ? (
                            <span className="inline-flex px-2 py-0.5 rounded bg-[#f1f5ec] text-[#35402f] border border-[#e1e7db] font-medium">
                              Mengikuti minggu sebelumnya
                            </span>
                          ) : (
                            <span className="inline-flex px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium">
                              Penetapan baru
                            </span>
                          )}
                          <PriceDeltaBadge current={row.hargaPerKg} previous={idx > 0 ? carryRows[idx - 1].hargaPerKg : null} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db] space-y-0.5">
              <h2 className="text-sm font-bold text-[#1f3318]">Daftar 15 Kategori Saat Ini</h2>
              <p className="text-xs text-[#525e4c]">
                Kolom Terima Bersih adalah estimasi per kg yang masuk ke tabungan nasabah (setelah bagi hasil pengelolaan 80/20).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                    <th className="py-2.5 px-3 sm:px-4 font-semibold">Jenis Sampah</th>
                    <th className="py-2.5 px-2 sm:px-4 font-semibold text-right whitespace-nowrap">Harga Acuan</th>
                    <th className="py-2.5 px-3 sm:px-4 font-semibold text-right whitespace-nowrap">Terima Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e7db]">
                  {state.categories.map((cat) => (
                    <tr key={cat.id} className="bg-white">
                      <td className="py-2.5 px-3 sm:px-4 font-medium text-[#171d14]">{cat.nama}</td>
                      <td className="py-2.5 px-2 sm:px-4 text-right tab-nums text-[#525e4c] whitespace-nowrap">{formatRupiah(cat.hargaPerKg)}/kg</td>
                      <td className="py-2.5 px-3 sm:px-4 text-right font-bold text-[#487126] tab-nums whitespace-nowrap">
                        {formatRupiah(Math.round(cat.hargaPerKg * 0.8))}/kg
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* AKUN */}
      {tab === "akun" && (
        <div className="space-y-4">
          <section className="bg-white border border-[#e1e7db] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-[#1f3318]">{currentUser.nama}</h1>
                <p className="text-xs text-[#525e4c] tab-nums mt-0.5">No. Rekening (sementara): {currentUser.noRekening}</p>
              </div>
              <AccountStatusBadge status={currentUser.statusAkun} />
            </div>
            <div className="p-5 rounded-xl bg-[#f1f5ec] border border-[#e1e7db] flex flex-col items-center justify-center gap-2.5 text-center">
              <AccountQrCode value={currentUser.noRekening ?? currentUser.uid} />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#171d14]">Tunjukkan ke Petugas saat Menimbang</p>
                <p className="text-xs text-[#525e4c] font-mono tab-nums">No. Rek: {currentUser.noRekening}</p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* MODAL AJUKAN TARIK TUNAI */}
      {withdrawModal && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-tarik-title"
          onKeyDown={(e) => { if (e.key === "Escape") setWithdrawModal(false); }}
        >
          <form onSubmit={handleWithdrawSubmit} className="w-full max-w-md bg-white rounded-xl border border-[#e1e7db] p-5 space-y-4">
            <h2 id="modal-tarik-title" className="text-base font-bold text-[#1f3318]">Ajukan Tarik Tunai Penuh</h2>
            <p className="text-xs text-[#525e4c] leading-relaxed">
              Seluruh saldo Anda sebesar <strong className="text-[#171d14] tab-nums">{formatRupiah(currentUser.saldo)}</strong> akan diajukan ke bendahara. Setelah disetujui, saldo Anda menjadi <strong>Rp 0</strong>.
            </p>
            <div className="space-y-1.5">
              <label htmlFor="wd-note" className="block text-xs font-semibold">Catatan untuk Bendahara</label>
              <textarea
                id="wd-note"
                rows={3}
                value={withdrawNote}
                onChange={(e) => setWithdrawNote(e.target.value)}
                placeholder="Contoh: Diambil Jumat depan di pos bank sampah"
                className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setWithdrawModal(false)}
                className="px-4 py-2.5 rounded-lg border border-[#e1e7db] text-xs font-semibold min-h-[44px]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[44px]"
              >
                Kirim Pengajuan
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
