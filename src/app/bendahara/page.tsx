"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Building2,
  CalendarDays,
  ClipboardList,
  Download,
  KeyRound,
  LayoutDashboard,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell, type NavItem } from "@/components/AppShell";
import { ConfirmModal, NoticeModal, type ModalVariant } from "@/components/AppModal";
import { FridayStepChart } from "@/components/FridayStepChart";
import { MonthPicker } from "@/components/MonthPicker";
import { ThemedSelect } from "@/components/ThemedSelect";
import { AccountStatusBadge, WithdrawalStatusBadge } from "@/components/StatusBadge";
import { UnitLogoSettings } from "@/components/UnitLogoSettings";
import { UnitLocationCard } from "@/components/UnitLocationCard";

const SragenUnitsMap = dynamic(
  () => import("@/components/SragenUnitsMap").then((m) => m.SragenUnitsMap),
  { ssr: false, loading: () => <div className="bg-white border border-[#e1e7db] rounded-xl p-6 text-xs text-[#525e4c] text-center">Memuat peta Kabupaten Sragen...</div> },
);
import { CollectorCatalog } from "@/components/CollectorCatalog";
import { EmptyState } from "@/components/EmptyState";
import { PriceDeltaBadge } from "@/components/PriceDeltaBadge";
import { downloadNasabahTemplateExcel, parseNasabahExcelFile } from "@/lib/excel-nasabah";
import { APP_CONFIG } from "@/lib/config";
import {
  buildMonthlyCarryForward,
  buildWhatsAppUrl,
  downloadCsv,
  formatDateID,
  formatDateTimeID,
  formatKg,
  formatReportPeriodLabel,
  formatRupiah,
  getMonthWeekOptions,
  kgToGram,
  matchesReportPeriod,
  toISODate,
  verificationCode,
  type ReportPeriodMode,
} from "@/lib/pricing";
import { useStore } from "@/lib/store";
import type { AccountStatus, CashEntry, NasabahType, Role } from "@/lib/types";

const AUDIT_PAGE_SIZE = 15;

const AUDIT_ACTION_META: Record<string, { label: string; className: string }> = {
  login: { label: "Masuk Sistem", className: "bg-[#f1f5ec] text-[#35402f] border-[#e1e7db]" },
  logout: { label: "Keluar Sistem", className: "bg-[#f1f5ec] text-[#35402f] border-[#e1e7db]" },
  sesi_habis: { label: "Sesi Berakhir", className: "bg-amber-50 text-amber-800 border-amber-200" },
  ganti_password: { label: "Ganti Password", className: "bg-[#f1f5ec] text-[#35402f] border-[#e1e7db]" },
  create_user: { label: "Akun Baru", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  buat_unit: { label: "Unit Baru", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  ubah_status_unit: { label: "Status Unit", className: "bg-amber-50 text-amber-800 border-amber-200" },
  reset_password_admin_unit: { label: "Reset PW Admin Unit", className: "bg-amber-50 text-amber-800 border-amber-200" },
  ubah_logo_unit: { label: "Ubah Logo Unit", className: "bg-[#ecf3e5] text-[#3a5c1e] border-[#cddbc0]" },
  ubah_lokasi_unit: { label: "Ubah Lokasi GPS", className: "bg-[#ecf3e5] text-[#3a5c1e] border-[#cddbc0]" },
  import_nasabah: { label: "Import Nasabah CSV", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  reset_password: { label: "Reset Password", className: "bg-amber-50 text-amber-800 border-amber-200" },
  update_status_akun: { label: "Ubah Status Akun", className: "bg-amber-50 text-amber-800 border-amber-200" },
  update_harga: { label: "Update Harga", className: "bg-[#ecf3e5] text-[#3a5c1e] border-[#cddbc0]" },
  tambah_kategori: { label: "Tambah Kategori", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  ubah_kategori: { label: "Ubah Kategori", className: "bg-amber-50 text-amber-800 border-amber-200" },
  hapus_kategori: { label: "Hapus Kategori", className: "bg-rose-50 text-rose-800 border-rose-200" },
  create_setor: { label: "Input Setoran", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  ajukan_tarik_tunai: { label: "Ajukan Tarik Tunai", className: "bg-amber-50 text-amber-800 border-amber-200" },
  setujui_tarik_tunai: { label: "Setujui Tarik Tunai", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  tolak_tarik_tunai: { label: "Tolak Tarik Tunai", className: "bg-rose-50 text-rose-800 border-rose-200" },
  tarik_tunai_langsung: { label: "Tarik Tunai Langsung", className: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  jurnal_koreksi: { label: "Jurnal Koreksi", className: "bg-rose-50 text-rose-800 border-rose-200" },
  catat_kas: { label: "Catat Kas", className: "bg-[#ecf3e5] text-[#3a5c1e] border-[#cddbc0]" },
  jual_pengepul: { label: "Jual ke Pengepul", className: "bg-[#ecf3e5] text-[#3a5c1e] border-[#cddbc0]" },
  simpan_pengepul: { label: "Simpan Pengepul", className: "bg-[#ecf3e5] text-[#3a5c1e] border-[#cddbc0]" },
  hapus_pengepul: { label: "Hapus Pengepul", className: "bg-rose-50 text-rose-800 border-rose-200" },
};

export default function BendaharaPage() {
  const {
    state,
    hydrated,
    isLiveFirebase,
    currentUser,
    logout,
    resetDemoData,
    createUnit,
    toggleUnitStatus,
    resetUnitAdminPassword,
    updateUnitLogo,
    updateUnitLocation,
    createAccount,
    updateAccountStatus,
    resetUserPassword,
    importNasabahBatch,
    updateCategoryPrice,
    addCategory,
    renameCategory,
    deleteCategory,
    approveWithdrawal,
    rejectWithdrawal,
    directWithdrawal,
    createAdjustment,
    addCashEntry,
    addCollectorSale,
    saveCollector,
    deleteCollector,
  } = useStore();
  const router = useRouter();
  const [tab, setTab] = useState("ringkasan");
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    variant: ModalVariant;
    title: string;
    message: string;
    confirmLabel: string;
    requirePassword?: boolean;
    onConfirm: (password?: string) => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  async function runConfirmed(password?: string) {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.onConfirm(password);
      setConfirmState(null);
    } finally {
      setConfirmLoading(false);
    }
  }

  // Price update state
  const [priceCatId, setPriceCatId] = useState("kardus");
  const [priceMonth, setPriceMonth] = useState("2026-02");
  const [newPrice, setNewPrice] = useState("");
  const [priceDate, setPriceDate] = useState(toISODate(new Date(2026, 1, 27)));
  const [priceNote, setPriceNote] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [newCatPrice, setNewCatPrice] = useState("");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [hargaView, setHargaView] = useState<"update" | "kategori">("update");

  // Account management state
  const [statusFilter, setStatusFilter] = useState<"semua" | AccountStatus>("semua");
  const [accName, setAccName] = useState("");
  const [accRole, setAccRole] = useState<Role>("nasabah");
  const [accType, setAccType] = useState<NasabahType>("perorangan");
  const [accUsername, setAccUsername] = useState("");
  const [accPhone, setAccPhone] = useState("");
  const [createdCredential, setCreatedCredential] = useState<{ id: string; password: string; nama: string; noHp?: string } | null>(null);
  const [statusModalUid, setStatusModalUid] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<AccountStatus>("nonaktif");
  const [statusReason, setStatusReason] = useState("");

  // Direct withdrawal state
  const [wdNasabahId, setWdNasabahId] = useState("");
  const [wdNote, setWdNote] = useState("");

  // Cash & Collector sale state
  const [cashType, setCashType] = useState<CashEntry["tipe"]>("laba_pemilahan");
  const [cashAmount, setCashAmount] = useState("");
  const [cashNote, setCashNote] = useState("");
  const [saleBuyer, setSaleBuyer] = useState("");
  const [saleKg, setSaleKg] = useState("");
  const [saleValue, setSaleValue] = useState("");
  const [saleNote, setSaleNote] = useState("");

  // Adjustment journal state
  const [adjNasabahId, setAdjNasabahId] = useState("");
  const [adjAmount, setAdjAmount] = useState("");
  const [adjReason, setAdjReason] = useState("");
  const [auditDateFilter, setAuditDateFilter] = useState("");
  const [auditQuery, setAuditQuery] = useState("");
  const [auditPage, setAuditPage] = useState(1);
  const [txQuery, setTxQuery] = useState("");
  const [txDateFilter, setTxDateFilter] = useState("");
  const [rankMonth, setRankMonth] = useState("2026-02");

  // Induk multi-unit state
  const [unitFilterMode, setUnitFilterMode] = useState<"bulan" | "tahun">("bulan");
  const [unitFilterMonth, setUnitFilterMonth] = useState("2026-02");
  const [unitFilterYear, setUnitFilterYear] = useState("2026");
  const [newUnitName, setNewUnitName] = useState("");
  const [newUnitAlamat, setNewUnitAlamat] = useState("");
  const [newUnitAdminNama, setNewUnitAdminNama] = useState("");
  const [newUnitAdminUsername, setNewUnitAdminUsername] = useState("");
  const [newUnitAdminHp, setNewUnitAdminHp] = useState("");
  const [unitCreatedCred, setUnitCreatedCred] = useState<{ namaUnit: string; adminNama: string; username: string; password: string; noHp?: string } | null>(null);

  // Recap print state
  const [recapMode, setRecapMode] = useState<ReportPeriodMode>("bulan");
  const [recapMonth, setRecapMonth] = useState("2026-02");
  const [recapFriday, setRecapFriday] = useState("2026-02-20");
  const [yearlyYear, setYearlyYear] = useState("2026");
  const [yearlyMetric, setYearlyMetric] = useState<"berat" | "tabungan" | "penjualan">("berat");
  const [importedCreds, setImportedCreds] = useState<{ nama: string; noRekening: string; tempPassword: string; unitDaftar: string; noHp?: string }[]>([]);

  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) {
      router.replace("/login");
    } else if (currentUser.mustChangePassword) {
      router.replace("/ganti-password");
    } else if (currentUser.role !== "bendahara") {
      router.replace(`/${currentUser.role}`);
    }
  }, [hydrated, currentUser, router]);

  const pendingWithdrawals = useMemo(
    () => state.withdrawals.filter((w) => w.status === "menunggu"),
    [state.withdrawals],
  );

  const navItems: NavItem[] = [
    { id: "ringkasan", label: "Ringkasan", shortLabel: "Home", icon: LayoutDashboard },
    { id: "tarik", label: "Tarik Tunai", shortLabel: "Tarik", icon: Banknote, badge: pendingWithdrawals.length },
    { id: "harga", label: "Harga Jumat", shortLabel: "Harga", icon: CalendarDays },
    { id: "rekap", label: "Rekap & Cetak", shortLabel: "Rekap", icon: Printer },
    ...(currentUser?.isInduk ? [{ id: "semua-unit", label: "Semua Unit", icon: Building2 }] : []),
    { id: "akun", label: "Nasabah & Akun", icon: Users },
    { id: "kas", label: "Kas & Jual", icon: Wallet },
    { id: "audit", label: "Koreksi & Log", icon: ClipboardList },
  ];

  const nasabahList = useMemo(() => state.users.filter((u) => u.role === "nasabah"), [state.users]);
  const activeNasabahCount = nasabahList.filter((u) => u.statusAkun === "aktif").length;
  const totalNasabahSaldo = nasabahList.reduce((acc, u) => acc + u.saldo, 0);
  const totalBeratGram = state.deposits.reduce(
    (acc, tx) => acc + tx.items.reduce((s, i) => s + i.beratGram, 0),
    0,
  );
  const totalKasMasuk = state.cashEntries
    .filter((k) => k.tipe === "masuk_20" || k.tipe === "laba_pemilahan")
    .reduce((acc, k) => acc + k.nominal, 0);
  const totalKasKeluar = state.cashEntries
    .filter((k) => k.tipe === "pengeluaran")
    .reduce((acc, k) => acc + k.nominal, 0);
  const saldoKasPengelola = totalKasMasuk - totalKasKeluar;

  const filteredUsers = useMemo(
    () =>
      state.users.filter((u) =>
        statusFilter === "semua" ? true : u.statusAkun === statusFilter,
      ),
    [state.users, statusFilter],
  );

  const [yNum, mNum] = priceMonth.split("-").map(Number);
  const carryRows = useMemo(
    () => buildMonthlyCarryForward(priceCatId, state.priceHistory, yNum, mNum - 1),
    [priceCatId, state.priceHistory, yNum, mNum],
  );

  const recapWeekOptions = useMemo(() => getMonthWeekOptions(recapMonth), [recapMonth]);
  const activeRecapFriday = recapWeekOptions.some((w) => w.fridayISO === recapFriday)
    ? recapFriday
    : (recapWeekOptions[0]?.fridayISO ?? "");
  const recapPeriodLabel = formatReportPeriodLabel(recapMode, recapMonth, activeRecapFriday);

  const recapDeposits = useMemo(
    () => state.deposits.filter((d) => matchesReportPeriod(d.tanggal, recapMode, recapMonth, activeRecapFriday)),
    [state.deposits, recapMode, recapMonth, activeRecapFriday],
  );
  const recapTotalGram = recapDeposits.reduce((s, d) => s + d.items.reduce((a, i) => a + i.beratGram, 0), 0);
  const recapTotalKotor = recapDeposits.reduce((s, d) => s + d.totalKotor, 0);
  const recapTotalNasabah = recapDeposits.reduce((s, d) => s + d.bagianNasabah, 0);
  const recapTotalPengelola = recapDeposits.reduce((s, d) => s + d.bagianPengelola, 0);

  const recapByCategory = useMemo(() => {
    const map = new Map<string, { nama: string; beratGram: number; nilaiKotor: number; jumlahItem: number }>();
    for (const tx of recapDeposits) {
      for (const item of tx.items) {
        const prev = map.get(item.sampahId) ?? {
          nama: item.namaSaatTransaksi,
          beratGram: 0,
          nilaiKotor: 0,
          jumlahItem: 0,
        };
        prev.beratGram += item.beratGram;
        prev.nilaiKotor += Math.round(item.subtotalKotorPresisi);
        prev.jumlahItem += 1;
        map.set(item.sampahId, prev);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.beratGram - a.beratGram);
  }, [recapDeposits]);

  const recapByNasabah = useMemo(() => {
    const map = new Map<string, { nama: string; noRekening: string; trxCount: number; beratGram: number; kotor: number; nasabah80: number; saldo: number }>();
    for (const tx of recapDeposits) {
      const u = state.users.find((x) => x.uid === tx.nasabahId);
      const prev = map.get(tx.nasabahId) ?? {
        nama: u?.nama ?? "-",
        noRekening: u?.noRekening ?? "-",
        trxCount: 0,
        beratGram: 0,
        kotor: 0,
        nasabah80: 0,
        saldo: u?.saldo ?? 0,
      };
      prev.trxCount += 1;
      prev.beratGram += tx.items.reduce((a, i) => a + i.beratGram, 0);
      prev.kotor += tx.totalKotor;
      prev.nasabah80 += tx.bagianNasabah;
      map.set(tx.nasabahId, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.beratGram - a.beratGram);
  }, [recapDeposits, state.users]);

  const recapSales = useMemo(
    () => state.collectorSales.filter((s) => matchesReportPeriod(s.tanggal, recapMode, recapMonth, activeRecapFriday)),
    [state.collectorSales, recapMode, recapMonth, activeRecapFriday],
  );
  const recapSalesGram = recapSales.reduce((s, x) => s + x.totalBeratGram, 0);
  const recapSalesValue = recapSales.reduce((s, x) => s + x.totalNilaiJual, 0);
  const recapVerifyCode = useMemo(
    () => verificationCode(`REKAP-${recapMode}-${recapMonth}-${activeRecapFriday}-${recapTotalGram}-${recapTotalKotor}`),
    [recapMode, recapMonth, activeRecapFriday, recapTotalGram, recapTotalKotor],
  );
  const recapWaUrl = useMemo(() => {
    const topCategories = recapByCategory
      .slice(0, 15)
      .map((c) => `- ${c.nama}: ${formatKg(c.beratGram)}`)
      .join("\n");
    const msg = [
      `*${APP_CONFIG.unitName}*`,
      `Rekap Pengumpulan Sampah`,
      `Periode: ${recapPeriodLabel}`,
      ``,
      `Total Terkumpul: *${formatKg(recapTotalGram)}* (${recapDeposits.length} setoran)`,
      `Nilai Kotor (100%): ${formatRupiah(recapTotalKotor)}`,
      `Hak Nasabah (80%): ${formatRupiah(recapTotalNasabah)}`,
      `Dana Pengelolaan (20%): ${formatRupiah(recapTotalPengelola)}`,
      topCategories ? `\n*Rincian per Kategori:*\n${topCategories}` : "",
      `\nKode Verifikasi: ${recapVerifyCode}`,
    ]
      .filter(Boolean)
      .join("\n");
    return buildWhatsAppUrl(msg);
  }, [recapByCategory, recapDeposits.length, recapPeriodLabel, recapTotalGram, recapTotalKotor, recapTotalNasabah, recapTotalPengelola, recapVerifyCode]);

  const yearlyData = useMemo(() => {
    const shortMonths = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const targetYear = Number.parseInt(yearlyYear, 10) || 2026;
    const buckets = shortMonths.map((label, idx) => ({
      monthIdx: idx,
      label,
      beratGram: 0,
      tabungan: 0,
      penjualan: 0,
    }));
    for (const tx of state.deposits) {
      const d = new Date(tx.tanggal);
      if (d.getFullYear() === targetYear) {
        buckets[d.getMonth()].beratGram += tx.items.reduce((s, i) => s + i.beratGram, 0);
        buckets[d.getMonth()].tabungan += tx.bagianNasabah;
      }
    }
    for (const sale of state.collectorSales) {
      const d = new Date(sale.tanggal);
      if (d.getFullYear() === targetYear) {
        buckets[d.getMonth()].penjualan += sale.totalNilaiJual;
      }
    }
    return buckets;
  }, [state.deposits, state.collectorSales, yearlyYear]);

  const yearlyTotalBerat = yearlyData.reduce((s, b) => s + b.beratGram, 0);
  const yearlyTotalTabungan = yearlyData.reduce((s, b) => s + b.tabungan, 0);
  const yearlyTotalPenjualan = yearlyData.reduce((s, b) => s + b.penjualan, 0);
  const yearlyMax = Math.max(
    ...yearlyData.map((b) =>
      yearlyMetric === "berat" ? b.beratGram : yearlyMetric === "tabungan" ? b.tabungan : b.penjualan,
    ),
    1,
  );

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return state.auditLogs.filter((log) => {
      if (auditDateFilter && toISODate(new Date(log.timestamp)) !== auditDateFilter) {
        return false;
      }
      if (!q) return true;
      const actorName = state.users.find((u) => u.uid === log.actorUid)?.nama ?? "";
      const actionLabel = AUDIT_ACTION_META[log.action]?.label ?? log.action;
      const haystack = `${log.action} ${actionLabel} ${log.summary} ${actorName} ${log.actorRole} ${log.targetId} ${formatDateTimeID(log.timestamp)}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [state.auditLogs, state.users, auditDateFilter, auditQuery]);

  const auditTotalPages = Math.max(1, Math.ceil(filteredAuditLogs.length / AUDIT_PAGE_SIZE));
  const safeAuditPage = Math.min(auditPage, auditTotalPages);
  const paginatedAuditLogs = filteredAuditLogs.slice(
    (safeAuditPage - 1) * AUDIT_PAGE_SIZE,
    safeAuditPage * AUDIT_PAGE_SIZE,
  );

  const unitRecapRows = useMemo(() => {
    const units = state.units ?? [];
    const deps = state.allDepositsForInduk ?? state.deposits;
    const allUsers = state.allUsersForInduk ?? state.users;
    return units.map((u) => {
      const unitDeps = deps.filter((d) => {
        if (d.unitId !== u.id) return false;
        const dt = new Date(d.tanggal);
        if (Number.isNaN(dt.getTime())) return false;
        if (unitFilterMode === "tahun") return String(dt.getFullYear()) === unitFilterYear;
        const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
        return ym === unitFilterMonth;
      });
      const nasabahAktif = allUsers.filter(
        (usr) => usr.unitId === u.id && usr.role === "nasabah" && usr.statusAkun === "aktif",
      ).length;
      return {
        unitId: u.id,
        unitCode: u.unitCode,
        nama: u.nama,
        status: u.status,
        isInduk: u.isInduk,
        adminUid: u.adminUid,
        adminUsername: u.adminUsername,
        adminNama: u.adminNama,
        adminNoHp: u.adminNoHp,
        nasabahAktif,
        jumlahSetoran: unitDeps.length,
        totalBeratGram: unitDeps.reduce((s, d) => s + d.items.reduce((a, i) => a + i.beratGram, 0), 0),
        totalKotor: unitDeps.reduce((s, d) => s + d.totalKotor, 0),
        totalTabungan: unitDeps.reduce((s, d) => s + d.bagianNasabah, 0),
        totalPengelola: unitDeps.reduce((s, d) => s + d.bagianPengelola, 0),
      };
    });
  }, [state.units, state.allDepositsForInduk, state.deposits, state.allUsersForInduk, state.users, unitFilterMode, unitFilterMonth, unitFilterYear]);

  if (!hydrated || !currentUser || currentUser.role !== "bendahara") {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#f6f8f4]">
        <p className="text-sm text-[#525e4c]">Memuat panel bendahara...</p>
      </main>
    );
  }

  return (
    <AppShell
      user={currentUser}
      subtitle={state.currentUnit?.nama ?? (currentUser.isInduk ? "Bendahara Pusat DLH" : "Panel Bendahara")}
      logoUrl={state.currentUnit?.logoUrl}
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      onLogout={async () => { await logout(); router.replace("/login"); }}
      onResetDemo={isLiveFirebase ? undefined : () => { resetDemoData(); router.replace("/login"); }}
    >
      <NoticeModal
        open={Boolean(feedback)}
        variant={feedback?.ok ? "success" : "error"}
        title={feedback?.ok ? "Berhasil" : "Gagal"}
        message={feedback?.message ?? ""}
        onClose={() => setFeedback(null)}
      />

      <ConfirmModal
        open={Boolean(confirmState)}
        variant={confirmState?.variant ?? "warning"}
        title={confirmState?.title ?? "Konfirmasi"}
        message={confirmState?.message ?? ""}
        confirmLabel={confirmState?.confirmLabel ?? "Ya, Lanjutkan"}
        loading={confirmLoading}
        requirePassword={confirmState?.requirePassword}
        onCancel={() => setConfirmState(null)}
        onConfirm={(pw) => void runConfirmed(pw)}
      />

      {/* RINGKASAN */}
      {tab === "ringkasan" && (
        <div className="space-y-4">
          <div>
            <h1 className="text-lg font-bold text-[#1f3318]">Ringkasan Operasional</h1>
            <p className="text-xs text-[#525e4c]">{APP_CONFIG.institutionName} · Prototype Data</p>
          </div>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="lg:col-span-2 hero-civic rounded-xl p-5 flex flex-col justify-between gap-3">
              <div>
                <p className="text-xs opacity-90">Total Titipan Tabungan Nasabah</p>
                <div className="text-3xl font-bold tab-nums tracking-tight mt-1">{formatRupiah(totalNasabahSaldo)}</div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/15 text-xs">
                <span className="text-[#d7e6c8]">{activeNasabahCount} nasabah aktif dari {nasabahList.length} data demo</span>
                <span className="tab-nums font-medium">Total berat: {formatKg(totalBeratGram)}</span>
              </div>
            </div>
            <div className="bg-white border border-[#e1e7db] rounded-xl p-5 flex flex-col justify-between gap-3">
              <div>
                <p className="text-xs text-[#525e4c]">Saldo Kas Pengelola (20% + Laba - Keluar)</p>
                <div className="text-2xl font-bold tab-nums text-[#1f3318] mt-1">{formatRupiah(saldoKasPengelola)}</div>
              </div>
              <button
                type="button"
                onClick={() => setTab("tarik")}
                className="w-full py-2 px-3 rounded-lg border border-[#e1e7db] bg-[#f1f5ec] hover:bg-[#ecf3e5] text-xs font-semibold flex items-center justify-between min-h-[40px]"
              >
                <span>Antrean Tarik Tunai</span>
                <span className={`px-2 py-0.5 rounded ${pendingWithdrawals.length > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>
                  {pendingWithdrawals.length} Menunggu
                </span>
              </button>
            </div>
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[#1f3318]">Transaksi Setoran Terbaru</h2>
                <span className="inline-flex items-center gap-1 text-xs text-[#525e4c]">
                  <Lock className="w-3 h-3" aria-hidden={true} />
                  Append-only
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={txQuery}
                  onChange={(e) => setTxQuery(e.target.value)}
                  placeholder="Cari nama / rek / jenis..."
                  aria-label="Cari transaksi setoran"
                  className="px-3 py-1.5 text-xs border border-[#cdd6c5] rounded-lg bg-white text-[#171d14] min-h-[40px] w-full sm:w-48"
                />
                <input
                  type="date"
                  value={txDateFilter}
                  onChange={(e) => setTxDateFilter(e.target.value)}
                  aria-label="Filter tanggal transaksi"
                  className="px-2.5 py-1.5 text-xs border border-[#cdd6c5] rounded-lg bg-white text-[#171d14] min-h-[40px]"
                />
                {(txQuery || txDateFilter) && (
                  <button
                    type="button"
                    onClick={() => { setTxQuery(""); setTxDateFilter(""); }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#e1e7db] text-[#525e4c] hover:bg-[#f1f5ec] min-h-[40px]"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Tanggal</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Nasabah</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Item</th>
                    <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap">Kotor</th>
                    <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap">Tabungan Nasabah</th>
                    <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap">Dana Pengelolaan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e7db]">
                  {(() => {
                    const q = txQuery.trim().toLowerCase();
                    const filtered = state.deposits.filter((tx) => {
                      const n = state.users.find((u) => u.uid === tx.nasabahId);
                      const matchesDate = !txDateFilter || toISODate(new Date(tx.tanggal)) === txDateFilter;
                      if (!matchesDate) return false;
                      if (!q) return true;
                      return (
                        (n?.nama ?? "").toLowerCase().includes(q) ||
                        (n?.noRekening ?? "").toLowerCase().includes(q) ||
                        tx.items.some((i) => i.namaSaatTransaksi.toLowerCase().includes(q))
                      );
                    });
                    if (filtered.length === 0) {
                      return (
                        <tr>
                          <td colSpan={6}>
                            <EmptyState
                              icon={ClipboardList}
                              title="Tidak ada transaksi ditemukan"
                              description={txQuery || txDateFilter ? "Coba ubah kata kunci atau reset filter pencarian." : "Belum ada setoran sampah tercatat di unit ini."}
                              action={
                                (txQuery || txDateFilter) ? (
                                  <button
                                    type="button"
                                    onClick={() => { setTxQuery(""); setTxDateFilter(""); }}
                                    className="px-3.5 py-2 rounded-lg border border-[#cdd6c5] bg-white hover:bg-[#f1f5ec] text-xs font-semibold text-[#171d14] min-h-[40px]"
                                  >
                                    Reset Filter
                                  </button>
                                ) : undefined
                              }
                            />
                          </td>
                        </tr>
                      );
                    }
                    return filtered.map((tx) => {
                    const n = state.users.find((u) => u.uid === tx.nasabahId);
                    const num = (v: number) => new Intl.NumberFormat("id-ID").format(Math.round(v));
                    return (
                      <tr key={tx.id}>
                        <td className="py-2.5 px-3 tab-nums whitespace-nowrap">{formatDateID(tx.tanggal)}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#171d14]">{n?.nama ?? "-"}</div>
                          <div className="text-[#525e4c] font-mono tab-nums">{n?.noRekening}</div>
                        </td>
                        <td className="py-2.5 px-3 text-[#525e4c]">
                          {tx.items.map((i) => `${i.namaSaatTransaksi} ${formatKg(i.beratGram)} (@${formatRupiah(i.hargaPerKgSaatTransaksi)})`).join(", ")}
                        </td>
                        <td className="py-2.5 px-3 tab-nums whitespace-nowrap">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[#525e4c]">Rp</span>
                            <span>{num(tx.totalKotor)}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#487126] tab-nums whitespace-nowrap">
                          <div className="flex items-center justify-between gap-3">
                            <span>Rp</span>
                            <span>{num(tx.bagianNasabah)}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 tab-nums whitespace-nowrap">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-[#525e4c]">Rp</span>
                            <span>{num(tx.bagianPengelola)}</span>
                          </div>
                        </td>
                      </tr>
                    );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </section>

          {/* Peringkat Setoran Bulanan (khusus Bendahara & Bendahara Unit) */}
          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#1f3318]">Peringkat Setoran Bulanan (Top 10 kg)</h2>
                <p className="text-xs text-[#525e4c]">Khusus panel bendahara unit ini, berdasarkan total berat sampah.</p>
              </div>
              <MonthPicker
                value={rankMonth}
                onChange={setRankMonth}
                ariaLabel="Pilih bulan peringkat setoran"
              />
            </div>
            {(() => {
              const bucket = new Map<string, { uid: string; nama: string; noRek: string; gram: number; count: number }>();
              for (const tx of state.deposits) {
                if (!tx.tanggal.startsWith(rankMonth)) continue;
                const n = state.users.find((u) => u.uid === tx.nasabahId);
                const prev = bucket.get(tx.nasabahId) ?? {
                  uid: tx.nasabahId,
                  nama: n?.nama ?? "Nasabah",
                  noRek: n?.noRekening ?? "-",
                  gram: 0,
                  count: 0,
                };
                prev.gram += tx.items.reduce((s, i) => s + i.beratGram, 0);
                prev.count += 1;
                bucket.set(tx.nasabahId, prev);
              }
              const ranked = Array.from(bucket.values()).sort((a, b) => b.gram - a.gram).slice(0, 10);
              if (ranked.length === 0) {
                return <p className="p-5 text-xs text-[#525e4c] text-center">Belum ada setoran di bulan {rankMonth}.</p>;
              }
              return (
                <ul className="divide-y divide-[#e1e7db]">
                  {ranked.map((r, idx) => (
                    <li key={r.uid} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center font-bold shrink-0 tab-nums ${
                            idx === 0
                              ? "bg-[#487126] text-white"
                              : idx < 3
                                ? "bg-[#ecf3e5] text-[#3a5c1e]"
                                : "bg-[#f6f8f4] text-[#525e4c]"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#171d14] truncate">{r.nama}</div>
                          <div className="text-[#525e4c] font-mono tab-nums">{r.noRek} · {r.count}x setor</div>
                        </div>
                      </div>
                      <div className="font-bold text-[#487126] tab-nums shrink-0">{formatKg(r.gram)}</div>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </section>
        </div>
      )}

      {/* TARIK TUNAI (2 PINTU MASUK) */}
      {tab === "tarik" && (
        <div className="space-y-4">
          <div>
            <h1 className="text-lg font-bold text-[#1f3318]">Persetujuan &amp; Tarik Tunai Penuh</h1>
            <p className="text-xs text-[#525e4c]">Setiap tarik tunai yang disetujui otomatis menarik seluruh saldo nasabah menjadi Rp 0.</p>
          </div>

          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#1f3318]">Antrean Pengajuan Nasabah ({pendingWithdrawals.length})</h2>
            {pendingWithdrawals.length === 0 ? (
              <p className="text-xs text-[#525e4c] py-2">Tidak ada pengajuan tarik tunai yang menunggu.</p>
            ) : (
              <ul className="divide-y divide-[#e1e7db]">
                {pendingWithdrawals.map((w) => {
                  const n = state.users.find((u) => u.uid === w.nasabahId);
                  return (
                    <li key={w.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="text-sm font-bold text-[#171d14]">
                          {n?.nama} <span className="font-mono font-normal text-[#525e4c]">({n?.noRekening})</span>
                        </div>
                        <div className="text-[#525e4c] mt-0.5">{w.catatan}</div>
                        <div className="text-[#525e4c] tab-nums mt-0.5">Diajukan: {formatDateTimeID(w.diajukanPada)}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="text-sm font-bold tab-nums text-[#1f3318] mr-1">{formatRupiah(n?.saldo ?? w.nominal)}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              variant: "warning",
                              title: "Setujui Tarik Tunai Penuh?",
                              message: `Saldo ${n?.nama ?? "nasabah"} sebesar ${formatRupiah(n?.saldo ?? w.nominal)} akan dicairkan penuh dan otomatis menjadi Rp 0.`,
                              confirmLabel: "Setujui (Saldo -> Rp 0)",
                              requirePassword: true,
                              onConfirm: async (pw) => setFeedback(await approveWithdrawal(w.id, pw)),
                            })
                          }
                          className="px-3 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white font-semibold min-h-[40px]"
                        >
                          Setujui (Saldo → 0)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              variant: "error",
                              title: "Tolak Pengajuan Tarik Tunai?",
                              message: `Pengajuan tarik tunai dari ${n?.nama ?? "nasabah"} akan ditolak dan saldo tidak berubah.`,
                              confirmLabel: "Ya, Tolak",
                              onConfirm: async () => setFeedback(await rejectWithdrawal(w.id, "Dibatalkan bendahara")),
                            })
                          }
                          className="px-3 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 font-semibold min-h-[40px]"
                        >
                          Tolak
                        </button>
                        <a
                          href={buildWhatsAppUrl(
                            `Halo ${n?.nama ?? "Nasabah"}, pengajuan tarik tunai penuh ${formatRupiah(n?.saldo ?? w.nominal)} (${APP_CONFIG.unitName}) sedang kami proses. Setelah disetujui, saldo Anda menjadi Rp 0.`,
                            n?.noHp,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 text-emerald-800 hover:bg-emerald-50 font-semibold min-h-[40px]"
                        >
                          <MessageCircle className="w-3.5 h-3.5" aria-hidden={true} />
                          WA
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#1f3318]">Proses Langsung (Lapor WA / Tatap Muka)</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const target = nasabahList.find((x) => x.uid === wdNasabahId);
                if (!target) return;
                setConfirmState({
                  variant: "warning",
                  title: "Cairkan Tunai Langsung?",
                  message: `Seluruh saldo ${target.nama} (${formatRupiah(target.saldo)}) akan dicairkan penuh dan berubah menjadi Rp 0.`,
                  confirmLabel: "Ya, Cairkan",
                  requirePassword: true,
                  onConfirm: async (pw) => {
                    const res = await directWithdrawal(wdNasabahId, wdNote, pw);
                    setFeedback(res);
                    if (res.ok) {
                      setWdNasabahId("");
                      setWdNote("");
                    }
                  },
                });
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
            >
              <div className="space-y-1">
                <label htmlFor="wd-direct" className="block text-xs font-semibold">Nasabah bersaldo &gt; 0</label>
                <ThemedSelect
                  id="wd-direct"
                  value={wdNasabahId}
                  onChange={setWdNasabahId}
                  placeholder="-- Pilih nasabah --"
                  required
                  options={nasabahList.filter((n) => n.saldo > 0).map((n) => ({
                    value: n.uid,
                    label: `${n.nama} (${formatRupiah(n.saldo)})`,
                  }))}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="wd-direct-note" className="block text-xs font-semibold">Keterangan</label>
                <input
                  id="wd-direct-note"
                  type="text"
                  value={wdNote}
                  onChange={(e) => setWdNote(e.target.value)}
                  placeholder="Contoh: Diambil tunai di pos DLH"
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-[#1f3318] hover:bg-[#2b4521] text-white text-xs font-semibold min-h-[44px]"
              >
                Cairkan Penuh (Saldo → 0)
              </button>
            </form>
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db]">
              <h2 className="text-sm font-bold text-[#1f3318]">Riwayat Semua Tarik Tunai</h2>
            </div>
            <ul className="divide-y divide-[#e1e7db] text-xs">
              {state.withdrawals.map((w) => {
                const n = state.users.find((u) => u.uid === w.nasabahId);
                return (
                  <li key={w.id} className="px-4 py-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#171d14]">{n?.nama ?? "-"} ({w.sumber})</div>
                      <div className="text-[#525e4c]">{w.catatan}</div>
                    </div>
                    <div className="text-right space-y-1 shrink-0">
                      <div className="font-bold tab-nums">{formatRupiah(w.nominal)}</div>
                      <WithdrawalStatusBadge status={w.status} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {/* HARGA JUMAT */}
      {tab === "harga" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-[#1f3318]">Harga &amp; Kategori Sampah</h1>
              <p className="text-xs text-[#525e4c]">{APP_CONFIG.categoryRevisionNote}</p>
            </div>
            <div className="inline-flex p-1 bg-[#f6f8f4] rounded-lg border border-[#e1e7db] shrink-0" role="tablist" aria-label="Pilih tampilan harga dan kategori">
              <button
                type="button"
                role="tab"
                aria-selected={hargaView === "update"}
                onClick={() => setHargaView("update")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md min-h-[40px] transition-colors ${
                  hargaView === "update" ? "bg-white text-[#487126] border border-[#d2dbca]" : "text-[#525e4c] hover:text-[#171d14]"
                }`}
              >
                Update &amp; Grafik
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={hargaView === "kategori"}
                onClick={() => setHargaView("kategori")}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md min-h-[40px] transition-colors ${
                  hargaView === "kategori" ? "bg-white text-[#487126] border border-[#d2dbca]" : "text-[#525e4c] hover:text-[#171d14]"
                }`}
              >
                Daftar Kategori ({state.categories.length})
              </button>
            </div>
          </div>

          <section className="bg-[#ecf3e5] border border-[#cddbc0] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-white border border-[#cddbc0] text-[#487126] flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" aria-hidden={true} />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#1f3318]">Pengumuman Harga Jumat ke WhatsApp</h2>
                <p className="text-xs text-[#35402f] mt-0.5">
                  Kirim daftar {state.categories.length} kategori dan harga per kg terbaru langsung ke grup nasabah.
                </p>
              </div>
            </div>
            <a
              href={buildWhatsAppUrl(
                [
                  `*PENGUMUMAN HARGA JUMAT*`,
                  `${state.currentUnit?.nama ?? APP_CONFIG.unitName}`,
                  `Tanggal: ${formatDateID(priceDate)}`,
                  ``,
                  ...state.categories.map(
                    (c) => `- ${c.nama}: ${formatRupiah(c.hargaPerKg)}/kg`,
                  ),
                  ``,
                  `Mari pilah & tabung sampah Anda minggu ini.`,
                ].join("\n"),
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-sm font-semibold min-h-[44px] shrink-0 transition-colors"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden={true} />
              Bagikan ke WhatsApp
            </a>
          </section>

          {hargaView === "update" && (
            <>
              <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#1f3318]">Update Harga Barang Bekas (Transaksi Lama Tetap Aman)</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await updateCategoryPrice(priceCatId, Number.parseInt(newPrice, 10), priceDate, priceNote);
                setFeedback(res);
                if (res.ok) { setNewPrice(""); setPriceNote(""); }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
            >
              <div className="space-y-1">
                <label htmlFor="p-cat" className="block text-xs font-semibold">Kategori</label>
                <ThemedSelect
                  id="p-cat"
                  value={priceCatId}
                  onChange={setPriceCatId}
                  options={state.categories.map((c) => ({
                    value: c.id,
                    label: `${c.nama} (${formatRupiah(c.hargaPerKg)})`,
                  }))}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="p-val" className="block text-xs font-semibold">Harga Baru (Rp/kg)</label>
                <input
                  id="p-val"
                  type="number"
                  min="1"
                  step="1"
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  placeholder="Contoh: 1900"
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px] tab-nums"
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="p-date" className="block text-xs font-semibold">Tanggal Update</label>
                <input
                  id="p-date"
                  type="date"
                  value={priceDate}
                  onChange={(e) => setPriceDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                  required
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[44px]"
              >
                Simpan Harga Baru
              </button>
            </form>
            <div className="space-y-1">
              <label htmlFor="p-note" className="block text-xs font-semibold">Catatan Perubahan (Opsional)</label>
              <input
                id="p-note"
                type="text"
                value={priceNote}
                onChange={(e) => setPriceNote(e.target.value)}
                placeholder="Contoh: Penyesuaian harga pengepul Jumat ini"
                className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[40px]"
              />
            </div>
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#1f3318]">Grafik Carry-Forward Bulanan</h2>
                <p className="text-xs text-[#525e4c]">Minggu tanpa update otomatis mengikuti penetapan terakhir sebelumnya.</p>
              </div>
              <MonthPicker
                ariaLabel="Pilih bulan rekap harga"
                value={priceMonth}
                onChange={setPriceMonth}
              />
            </div>
            <FridayStepChart rows={carryRows} />
            <div className="overflow-x-auto border border-[#e1e7db] rounded-lg">
              <table className="w-full text-left text-xs border-collapse min-w-[420px]">
                <thead>
                  <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                    <th className="py-2 px-3 font-semibold">Periode</th>
                    <th className="py-2 px-3 font-semibold text-right">Harga Acuan / kg</th>
                    <th className="py-2 px-3 font-semibold text-right">Terima Bersih / kg</th>
                    <th className="py-2 px-3 font-semibold">Sumber</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e7db]">
                  {carryRows.map((row, idx) => (
                    <tr key={row.fridayISO}>
                      <td className="py-2 px-3 font-medium">{row.label}</td>
                      <td className="py-2 px-3 text-right font-semibold tab-nums text-[#35402f]">
                        {row.hargaPerKg !== null ? formatRupiah(row.hargaPerKg) : "-"}
                      </td>
                      <td className="py-2 px-3 text-right font-bold tab-nums text-[#487126]">
                        {row.hargaPerKg !== null ? formatRupiah(Math.round(row.hargaPerKg * 0.8)) : "-"}
                      </td>
                      <td className="py-2 px-3 text-[#525e4c]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{row.hargaPerKg === null ? "Belum ada data" : row.isCarryForward ? "Carry-forward" : "Penetapan baru"}</span>
                          <PriceDeltaBadge current={row.hargaPerKg} previous={idx > 0 ? carryRows[idx - 1].hargaPerKg : null} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
            </>
          )}

          {hargaView === "kategori" && (
          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#1f3318]">Pengaturan Kategori Sampah ({state.categories.length})</h2>
              <p className="text-xs text-[#525e4c]">
                Tambah, ubah nama, atau hapus kategori yang belum pernah dipakai di transaksi. Perubahan nama tidak mengubah riwayat transaksi lama.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await addCategory(newCatName, Number.parseInt(newCatPrice, 10));
                setFeedback(res);
                if (res.ok) {
                  setNewCatName("");
                  setNewCatPrice("");
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
            >
              <div className="space-y-1">
                <label htmlFor="new-cat-name" className="block text-xs font-semibold">Nama Kategori Baru</label>
                <input
                  id="new-cat-name"
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Contoh: Botol Kaca / Jelantah"
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[42px]"
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="new-cat-price" className="block text-xs font-semibold">Harga Acuan Awal (Rp/kg)</label>
                <input
                  id="new-cat-price"
                  type="number"
                  min="1"
                  step="1"
                  value={newCatPrice}
                  onChange={(e) => setNewCatPrice(e.target.value)}
                  placeholder="Contoh: 1000"
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[42px] tab-nums"
                  required
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[42px]"
              >
                <Plus className="w-4 h-4" aria-hidden={true} />
                Tambah Kategori
              </button>
            </form>

            <div className="overflow-x-auto border border-[#e1e7db] rounded-lg">
              <table className="w-full text-left text-xs border-collapse min-w-[540px]">
                <thead>
                  <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                    <th className="py-2 px-3 font-semibold">Jenis Sampah</th>
                    <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Harga Acuan</th>
                    <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Terima Bersih</th>
                    <th className="py-2 px-3 font-semibold text-center whitespace-nowrap">Dipakai</th>
                    <th className="py-2 px-3 font-semibold text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e7db]">
                  {state.categories.map((cat) => {
                    const usageCount = state.deposits.reduce(
                      (acc, d) => acc + d.items.filter((i) => i.sampahId === cat.id).length,
                      0,
                    );
                    const isEditing = editingCatId === cat.id;
                    return (
                      <tr key={cat.id}>
                        <td className="py-2 px-3 font-medium text-[#171d14]">
                          {isEditing ? (
                            <input
                              type="text"
                              aria-label="Nama kategori baru"
                              value={editingCatName}
                              onChange={(e) => setEditingCatName(e.target.value)}
                              className="w-full px-2 py-1.5 text-xs border border-[#487126] rounded bg-white"
                              autoFocus
                            />
                          ) : (
                            cat.nama
                          )}
                        </td>
                        <td className="py-2 px-3 text-right tab-nums whitespace-nowrap">{formatRupiah(cat.hargaPerKg)}/kg</td>
                        <td className="py-2 px-3 text-right font-semibold text-[#487126] tab-nums whitespace-nowrap">
                          {formatRupiah(Math.round(cat.hargaPerKg * 0.8))}/kg
                        </td>
                        <td className="py-2 px-3 text-center tab-nums text-[#525e4c]">{usageCount}x</td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await renameCategory(cat.id, editingCatName);
                                  setFeedback(res);
                                  if (res.ok) setEditingCatId(null);
                                }}
                                className="px-2.5 py-1 rounded bg-[#487126] text-white font-semibold min-h-[30px]"
                              >
                                Simpan
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCatId(null)}
                                className="px-2.5 py-1 rounded border border-[#e1e7db] font-semibold min-h-[30px]"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(cat.id);
                                  setEditingCatName(cat.nama);
                                }}
                                className="px-2.5 py-1 rounded border border-[#e1e7db] hover:bg-[#f6f8f4] font-semibold min-h-[30px]"
                              >
                                Ubah
                              </button>
                              <button
                                type="button"
                                disabled={usageCount > 0}
                                title={usageCount > 0 ? "Tidak bisa dihapus karena sudah dipakai di transaksi" : "Hapus kategori"}
                                onClick={() =>
                                  setConfirmState({
                                    variant: "error",
                                    title: `Hapus Kategori "${cat.nama}"?`,
                                    message: "Kategori ini belum pernah dipakai di transaksi dan akan dihapus permanen dari daftar aktif.",
                                    confirmLabel: "Ya, Hapus",
                                    onConfirm: async () => setFeedback(await deleteCategory(cat.id)),
                                  })
                                }
                                className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 disabled:opacity-40 disabled:hover:bg-transparent font-semibold min-h-[30px]"
                              >
                                Hapus
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          )}
        </div>
      )}

      {/* SEMUA UNIT (KHUSUS BENDAHARA INDUK DLH) */}
      {tab === "semua-unit" && currentUser.isInduk && (
        <div className="space-y-4 print-sheet">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-[#1f3318]">Semua Unit Bank Sampah</h1>
              <p className="text-xs text-[#525e4c]">
                Monitoring gabungan lintas unit se-Kabupaten Sragen. Tiap unit mengelola harga &amp; transaksi sendiri secara terpisah.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const rows: (string | number)[][] = [
                    ["REKAP GABUNGAN SEMUA UNIT", APP_CONFIG.institutionName],
                    ["Periode", unitFilterMode === "tahun" ? `Tahun ${unitFilterYear}` : `Bulan ${unitFilterMonth}`],
                    [],
                    ["Kode", "Nama Unit", "Status", "Admin Unit", "Nasabah Aktif", "Jml Setoran", "Total Berat (kg)", "Nilai Kotor (Rp)", "Tabungan Nasabah (Rp)", "Dana Pengelolaan (Rp)"],
                    ...unitRecapRows.map((r) => [
                      r.unitCode,
                      r.nama,
                      r.status,
                      r.adminUsername ?? "-",
                      r.nasabahAktif,
                      r.jumlahSetoran,
                      Number((r.totalBeratGram / 1000).toFixed(2)),
                      r.totalKotor,
                      r.totalTabungan,
                      r.totalPengelola,
                    ]),
                  ];
                  downloadCsv(`rekap-semua-unit-${unitFilterMode === "tahun" ? unitFilterYear : unitFilterMonth}.csv`, rows);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#cdd6c5] bg-white hover:bg-[#f1f5ec] text-xs font-semibold min-h-[40px]"
              >
                <Download className="w-3.5 h-3.5" aria-hidden={true} />
                Export CSV
              </button>
              {currentUser.isInduk && isLiveFirebase && (
                <a
                  href="/api/backup/export"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#cdd6c5] bg-[#f1f5ec] hover:bg-[#ecf3e5] text-[#1f3318] text-sm font-semibold min-h-[44px]"
                >
                  <Download className="w-4 h-4" aria-hidden={true} />
                  Backup JSON
                </a>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[40px]"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden={true} />
                Cetak PDF
              </button>
            </div>
          </div>

          <section className="no-print bg-white border border-[#e1e7db] rounded-xl p-4 flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <span className="block text-xs font-semibold text-[#525e4c]">Rentang Rekap</span>
              <div className="inline-flex p-1 bg-[#f6f8f4] rounded-lg border border-[#e1e7db] text-xs">
                <button
                  type="button"
                  onClick={() => setUnitFilterMode("bulan")}
                  className={`px-3 py-1.5 rounded font-semibold min-h-[40px] ${unitFilterMode === "bulan" ? "bg-white text-[#487126] border border-[#d2dbca]" : "text-[#525e4c]"}`}
                >
                  1 Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setUnitFilterMode("tahun")}
                  className={`px-3 py-1.5 rounded font-semibold min-h-[40px] ${unitFilterMode === "tahun" ? "bg-white text-[#487126] border border-[#d2dbca]" : "text-[#525e4c]"}`}
                >
                  1 Tahun
                </button>
              </div>
            </div>
            {unitFilterMode === "bulan" ? (
              <div className="space-y-1">
                <label htmlFor="unit-month" className="block text-xs font-semibold text-[#525e4c]">Pilih Bulan</label>
                <MonthPicker
                  id="unit-month"
                  value={unitFilterMonth}
                  onChange={setUnitFilterMonth}
                  ariaLabel="Pilih bulan rekap unit"
                  align="left"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <label htmlFor="unit-year" className="block text-xs font-semibold text-[#525e4c]">Pilih Tahun</label>
                <ThemedSelect
                  id="unit-year"
                  value={unitFilterYear}
                  onChange={setUnitFilterYear}
                  compact
                  fullWidth={false}
                  options={[
                    { value: "2025", label: "2025" },
                    { value: "2026", label: "2026" },
                    { value: "2027", label: "2027" },
                  ]}
                />
              </div>
            )}
          </section>

          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="hero-civic rounded-xl p-4">
              <div className="text-xs opacity-90">Total kg Gabungan</div>
              <div className="text-2xl font-bold tab-nums mt-1">
                {formatKg(unitRecapRows.reduce((s, r) => s + r.totalBeratGram, 0))}
              </div>
            </div>
            <div className="bg-white border border-[#e1e7db] rounded-xl p-4">
              <div className="text-xs text-[#525e4c]">Jumlah Unit</div>
              <div className="text-2xl font-bold tab-nums text-[#1f3318] mt-1">{unitRecapRows.length}</div>
            </div>
            <div className="bg-white border border-[#e1e7db] rounded-xl p-4">
              <div className="text-xs text-[#525e4c]">Nasabah Aktif</div>
              <div className="text-2xl font-bold tab-nums text-[#487126] mt-1">
                {unitRecapRows.reduce((s, r) => s + r.nasabahAktif, 0)}
              </div>
            </div>
            <div className="bg-white border border-[#e1e7db] rounded-xl p-4">
              <div className="text-xs text-[#525e4c]">Tabungan Gabungan</div>
              <div className="text-xl font-bold tab-nums text-[#487126] mt-1">
                {formatRupiah(unitRecapRows.reduce((s, r) => s + r.totalTabungan, 0))}
              </div>
            </div>
          </section>

          <section className="no-print bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-[#1f3318]">Buat Unit Baru &amp; Akun Bendahara Unit</h2>
              <p className="text-xs text-[#525e4c]">
                Format rekening otomatis: <span className="font-mono">17XX0001</span> (tanpa tanda hubung). Daftar kategori &amp; harga DLH Pusat disalin otomatis sebagai awal unit.
              </p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await createUnit({
                  namaUnit: newUnitName,
                  alamat: newUnitAlamat,
                  adminNama: newUnitAdminNama,
                  adminUsername: newUnitAdminUsername,
                  adminNoHp: newUnitAdminHp,
                });
                setFeedback(res);
                if (res.ok && res.accountNumber && res.tempPassword) {
                  setUnitCreatedCred({
                    namaUnit: newUnitName.trim(),
                    adminNama: newUnitAdminNama.trim(),
                    username: res.accountNumber,
                    password: res.tempPassword,
                    noHp: newUnitAdminHp.trim() || undefined,
                  });
                  setNewUnitName("");
                  setNewUnitAlamat("");
                  setNewUnitAdminNama("");
                  setNewUnitAdminUsername("");
                  setNewUnitAdminHp("");
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end"
            >
              <div className="space-y-1">
                <label htmlFor="u-nama" className="block text-xs font-semibold">Nama Unit Bank Sampah</label>
                <input id="u-nama" type="text" value={newUnitName} onChange={(e) => setNewUnitName(e.target.value)} placeholder="Contoh: BS Masaran" className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[42px]" required />
              </div>
              <div className="space-y-1">
                <label htmlFor="u-alamat" className="block text-xs font-semibold">Alamat / Desa (Opsional)</label>
                <input id="u-alamat" type="text" value={newUnitAlamat} onChange={(e) => setNewUnitAlamat(e.target.value)} placeholder="Kec. Masaran, Sragen" className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[42px]" />
              </div>
              <div className="space-y-1">
                <label htmlFor="u-admin-nama" className="block text-xs font-semibold">Nama Bendahara Unit</label>
                <input id="u-admin-nama" type="text" value={newUnitAdminNama} onChange={(e) => setNewUnitAdminNama(e.target.value)} placeholder="Nama lengkap admin unit" className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[42px]" required />
              </div>
              <div className="space-y-1">
                <label htmlFor="u-admin-user" className="block text-xs font-semibold">Username Admin Unit</label>
                <input id="u-admin-user" type="text" value={newUnitAdminUsername} onChange={(e) => setNewUnitAdminUsername(e.target.value)} placeholder="Contoh: BendaharaBSMasaran" className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[42px]" required />
              </div>
              <div className="space-y-1">
                <label htmlFor="u-admin-hp" className="block text-xs font-semibold">No. HP / WA (Opsional)</label>
                <input id="u-admin-hp" type="tel" value={newUnitAdminHp} onChange={(e) => setNewUnitAdminHp(e.target.value)} placeholder="0812xxxxxxxx" className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[42px] tab-nums" />
              </div>
              <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[42px]">
                <Plus className="w-4 h-4" aria-hidden={true} />
                Buat Unit Baru
              </button>
            </form>

            {unitCreatedCred && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="font-bold">Kredensial Admin Unit {unitCreatedCred.namaUnit}:</p>
                  <p className="tab-nums">Username: <strong>{unitCreatedCred.username}</strong> | Password Awal: <strong>{unitCreatedCred.password}</strong></p>
                  <p>Wajib diganti saat login pertama.</p>
                </div>
                <a
                  href={buildWhatsAppUrl(
                    `Halo ${unitCreatedCred.adminNama}, akun Bendahara untuk unit *${unitCreatedCred.namaUnit}* sudah dibuat.\nUsername: ${unitCreatedCred.username}\nPassword Awal: ${unitCreatedCred.password}\n\nMohon segera login lewat tab Pengurus dan ganti password saat masuk pertama kali.`,
                    unitCreatedCred.noHp,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white font-semibold min-h-[40px] shrink-0"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden={true} />
                  Kirim ke WA
                </a>
              </div>
            )}
          </section>

          <SragenUnitsMap units={state.units ?? []} recapRows={unitRecapRows} />

          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db]">
              <h2 className="text-sm font-bold text-[#1f3318]">Daftar &amp; Perbandingan Unit</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Kode</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Nama Unit</th>
                    <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Admin Unit</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Nasabah Aktif</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Total kg</th>
                    <th className="py-2.5 px-3 font-semibold text-center whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap no-print">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e7db]">
                  {unitRecapRows.map((r) => (
                    <tr key={r.unitId}>
                      <td className="py-2.5 px-3 font-mono font-bold tab-nums">17{r.unitCode}xxxx</td>
                      <td className="py-2.5 px-3 font-semibold text-[#171d14]">
                        {r.nama} {r.isInduk && <span className="ml-1 text-xs font-medium text-[#487126]">(Induk)</span>}
                      </td>
                      <td className="py-2.5 px-3 text-[#525e4c]">
                        <div>{r.adminNama ?? "-"}</div>
                        <div className="font-mono">{r.adminUsername ? `@${r.adminUsername}` : ""}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right tab-nums">{r.nasabahAktif}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-[#487126] tab-nums">{formatKg(r.totalBeratGram)}</td>
                      <td className="py-2.5 px-3 text-center">
                        <AccountStatusBadge status={r.status} />
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap no-print">
                        {!r.isInduk && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  variant: "warning",
                                  title: `Reset Password Admin ${r.nama}?`,
                                  message: `Password untuk @${r.adminUsername} akan diganti baru dan sesi aktifnya dikeluarkan.`,
                                  confirmLabel: "Ya, Reset PW",
                                  onConfirm: async () => {
                                    const res = await resetUnitAdminPassword(r.unitId);
                                    setFeedback(res);
                                    if (res.ok && res.accountNumber && res.tempPassword) {
                                      setUnitCreatedCred({
                                        namaUnit: r.nama,
                                        adminNama: r.adminNama ?? r.nama,
                                        username: res.accountNumber,
                                        password: res.tempPassword,
                                        noHp: r.adminNoHp,
                                      });
                                    }
                                  },
                                })
                              }
                              className="px-2.5 py-1.5 rounded border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 font-semibold min-h-[40px]"
                            >
                              Reset PW
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  variant: r.status === "aktif" ? "error" : "info",
                                  title: `${r.status === "aktif" ? "Nonaktifkan" : "Aktifkan"} Unit ${r.nama}?`,
                                  message: r.status === "aktif" ? "Admin unit tidak bisa login sampai diaktifkan kembali." : "Admin unit dapat login kembali.",
                                  confirmLabel: r.status === "aktif" ? "Nonaktifkan" : "Aktifkan",
                                  onConfirm: async () => setFeedback(await toggleUnitStatus(r.unitId, r.status === "aktif" ? "nonaktif" : "aktif")),
                                })
                              }
                              className="px-2.5 py-1.5 rounded border border-[#e1e7db] hover:bg-[#f6f8f4] font-semibold min-h-[40px]"
                            >
                              {r.status === "aktif" ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* NASABAH & AKUN */}
      {tab === "akun" && (
        <div className="space-y-4">
          <div>
            <h1 className="text-lg font-bold text-[#1f3318]">Kelola Nasabah &amp; Akun</h1>
            <p className="text-xs text-[#525e4c]">Tidak ada pendaftaran mandiri. Admin membuat akun dan mengelola status akun (aktif, nonaktif, arsip).</p>
          </div>

          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#1f3318]">Buat Akun Baru</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await createAccount({
                  nama: accName,
                  role: accRole,
                  tipeNasabah: accType,
                  username: accUsername,
                  noHp: accPhone,
                });
                setFeedback(res);
                if (res.ok && res.accountNumber && res.tempPassword) {
                  setCreatedCredential({ id: res.accountNumber, password: res.tempPassword, nama: accName.trim(), noHp: accPhone.trim() || undefined });
                  setAccName("");
                  setAccUsername("");
                  setAccPhone("");
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div className="space-y-1">
                <label htmlFor="acc-name" className="block text-xs font-semibold">Nama Lengkap / Unit</label>
                <input
                  id="acc-name"
                  type="text"
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Contoh: Dwi Lestari"
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="acc-role" className="block text-xs font-semibold">Role</label>
                <ThemedSelect
                  id="acc-role"
                  value={accRole}
                  onChange={(val) => setAccRole(val as Role)}
                  options={[
                    { value: "nasabah", label: "Nasabah" },
                    { value: "petugas", label: "Petugas Timbang" },
                    { value: "bendahara", label: "Bendahara" },
                  ]}
                />
              </div>
              {accRole === "nasabah" ? (
                <div className="space-y-1">
                  <label htmlFor="acc-type" className="block text-xs font-semibold">Tipe Nasabah</label>
                  <ThemedSelect
                    id="acc-type"
                    value={accType}
                    onChange={(val) => setAccType(val as NasabahType)}
                    options={[
                      { value: "perorangan", label: "Perorangan" },
                      { value: "unit", label: "Unit / Bidang" },
                    ]}
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <label htmlFor="acc-user" className="block text-xs font-semibold">Username</label>
                  <input
                    id="acc-user"
                    type="text"
                    value={accUsername}
                    onChange={(e) => setAccUsername(e.target.value)}
                    placeholder="Contoh: petugas02"
                    className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                    required
                  />
                </div>
              )}
              <div className="space-y-1">
                <label htmlFor="acc-phone" className="block text-xs font-semibold">No. HP / WA (Opsional)</label>
                <input
                  id="acc-phone"
                  type="tel"
                  value={accPhone}
                  onChange={(e) => setAccPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px] tab-nums"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[44px]"
              >
                <Plus className="w-4 h-4" aria-hidden={true} />
                Buat Akun
              </button>
            </form>

            {createdCredential && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-bold">Kredensial Sementara ({createdCredential.nama}):</p>
                  <p className="tab-nums">
                    ID Login: <strong>{createdCredential.id}</strong> | Password Awal: <strong>{createdCredential.password}</strong>
                  </p>
                  <p>Wajib diganti saat login pertama.</p>
                </div>
                <a
                  href={buildWhatsAppUrl(
                    `Halo ${createdCredential.nama}, akun ${APP_CONFIG.unitName} Anda sudah dibuat.\nID Login: ${createdCredential.id}\nPassword Awal: ${createdCredential.password}\n\nMohon segera login dan ganti password pada saat masuk pertama kali.`,
                    createdCredential.noHp,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white font-semibold min-h-[40px] shrink-0"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden={true} />
                  Kirim ke WA
                </a>
              </div>
            )}
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#1f3318]">Import Massal Nasabah (Excel)</h2>
                <p className="text-xs text-[#525e4c]">Format kolom wajib persis 3 kolom: <span className="font-mono">nama</span>, <span className="font-mono">no_hp</span>, <span className="font-mono">unit_daftar</span>. Nama &amp; No. HP yang sama otomatis digabung lintas unit.</p>
              </div>
              <button
                type="button"
                onClick={downloadNasabahTemplateExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e1e7db] bg-[#f1f5ec] hover:bg-[#ecf3e5] text-xs font-semibold min-h-[38px]"
              >
                <Download className="w-3.5 h-3.5" aria-hidden={true} />
                Unduh Template Excel (.xlsx)
              </button>
            </div>
            <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-[#487126] bg-[#f1f5ec] hover:bg-[#ecf3e5] text-xs font-semibold text-[#487126] cursor-pointer min-h-[48px]">
              <Upload className="w-4 h-4" aria-hidden={true} />
              <span>Pilih File Excel (.xlsx) untuk Diimpor</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  const parsedRes = await parseNasabahExcelFile(file);
                  if (!parsedRes.ok) {
                    setFeedback({ ok: false, message: parsedRes.message });
                    return;
                  }
                  const res = await importNasabahBatch(parsedRes.rows);
                  setFeedback(res);
                  if (res.ok) setImportedCreds(res.created);
                }}
              />
            </label>
            {importedCreds.length > 0 && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                <span><strong>{importedCreds.length} akun baru</strong> berhasil dibuat dengan password awal unik (wajib ganti saat login pertama).</span>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv("kredensial-nasabah-baru.csv", [
                      ["nama", "no_rekening", "password_awal", "unit_daftar", "no_hp"],
                      ...importedCreds.map((c) => [c.nama, c.noRekening, c.tempPassword, c.unitDaftar, c.noHp ?? ""]),
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white font-semibold min-h-[40px]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden={true} />
                  Unduh Kredensial CSV
                </button>
              </div>
            )}
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db] flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1f3318]">Daftar Akun ({filteredUsers.length})</h2>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(["semua", "aktif", "nonaktif", "arsip"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1.5 rounded-md font-medium capitalize min-h-[40px] ${
                      statusFilter === st ? "bg-[#ecf3e5] text-[#487126] font-semibold" : "bg-[#f1f5ec] text-[#525e4c]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[540px]">
                <thead>
                  <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                    <th className="py-2.5 px-3 font-semibold">Nama</th>
                    <th className="py-2.5 px-3 font-semibold">ID Login</th>
                    <th className="py-2.5 px-3 font-semibold">Role</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Saldo</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1e7db]">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#171d14]">{u.nama}</div>
                        {u.statusAlasan && <div className="text-[#525e4c]">{u.statusAlasan}</div>}
                      </td>
                      <td className="py-2.5 px-3 font-mono tab-nums">{u.noRekening ?? `@${u.username}`}</td>
                      <td className="py-2.5 px-3 capitalize">{u.role}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tab-nums">{u.role === "nasabah" ? formatRupiah(u.saldo) : "-"}</td>
                      <td className="py-2.5 px-3"><AccountStatusBadge status={u.statusAkun} /></td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                variant: "warning",
                                title: `Reset Password ${u.nama}?`,
                                message: "Password lama akan langsung diganti password sementara baru dan semua sesi aktif akun ini akan dikeluarkan.",
                                confirmLabel: "Ya, Reset Password",
                                onConfirm: async () => {
                                  const res = await resetUserPassword(u.uid);
                                  setFeedback(res);
                                  if (res.ok && res.accountNumber && res.tempPassword) {
                                    setCreatedCredential({
                                      id: res.accountNumber,
                                      password: res.tempPassword,
                                      nama: u.nama,
                                      noHp: u.noHp,
                                    });
                                  }
                                },
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 font-semibold min-h-[40px]"
                          >
                            <KeyRound className="w-3.5 h-3.5" aria-hidden={true} />
                            Reset PW
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusModalUid(u.uid);
                              setNextStatus(u.statusAkun === "aktif" ? "nonaktif" : "aktif");
                              setStatusReason("");
                            }}
                            className="px-2.5 py-1.5 rounded-md border border-[#e1e7db] hover:bg-[#f6f8f4] font-semibold min-h-[40px]"
                          >
                            Ubah Status
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* KAS PENGELOLA & PENJUALAN PENGEPUL */}
      {tab === "kas" && (
        <div className="space-y-4">
          <div>
            <h1 className="text-lg font-bold text-[#1f3318]">Kas Pengelola &amp; Penjualan Pengepul</h1>
            <p className="text-xs text-[#525e4c]">Buku kas terpisah dari saldo nasabah serta katalog pengepul dan harga jual per kg.</p>
          </div>
          <CollectorCatalog
            collectors={state.collectors ?? []}
            categories={state.categories}
            onSave={saveCollector}
            onDelete={(id, nama) => {
              setConfirmState({
                variant: "warning",
                title: "Hapus Pengepul",
                message: `Hapus "${nama}" dari katalog pengepul?`,
                confirmLabel: "Ya, Hapus",
                onConfirm: async () => {
                  const res = await deleteCollector(id);
                  setFeedback(res);
                },
              });
            }}
            onFeedback={setFeedback}
          />

          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white border border-[#e1e7db] rounded-xl p-4">
              <div className="text-xs text-[#525e4c]">Total Masuk (20% + Laba)</div>
              <div className="text-xl font-bold tab-nums text-[#487126] mt-1">{formatRupiah(totalKasMasuk)}</div>
            </div>
            <div className="bg-white border border-[#e1e7db] rounded-xl p-4">
              <div className="text-xs text-[#525e4c]">Total Pengeluaran</div>
              <div className="text-xl font-bold tab-nums text-[#9a3412] mt-1">{formatRupiah(totalKasKeluar)}</div>
            </div>
            <div className="hero-civic rounded-xl p-4">
              <div className="text-xs opacity-90">Saldo Kas Pengelola</div>
              <div className="text-xl font-bold tab-nums mt-1">{formatRupiah(saldoKasPengelola)}</div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-bold text-[#1f3318]">Catat Laba Pemilahan / Pengeluaran</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await addCashEntry(cashType, Number.parseInt(cashAmount, 10), cashNote);
                  setFeedback(res);
                  if (res.ok) { setCashAmount(""); setCashNote(""); }
                }}
                className="space-y-3"
              >
                <ThemedSelect
                  ariaLabel="Jenis arus kas"
                  value={cashType}
                  onChange={(val) => setCashType(val as CashEntry["tipe"])}
                  options={[
                    { value: "laba_pemilahan", label: "Pendapatan Laba Pemilahan (+)" },
                    { value: "pengeluaran", label: "Pengeluaran Operasional (-)" },
                  ]}
                />
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Nominal (Rp)"
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px] tab-nums"
                  required
                />
                <input
                  type="text"
                  placeholder="Keterangan"
                  value={cashNote}
                  onChange={(e) => setCashNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                  required
                />
                <button type="submit" className="w-full py-2.5 px-4 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[44px]">
                  Simpan Catatan Kas
                </button>
              </form>
            </section>

            <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
              <h2 className="text-sm font-bold text-[#1f3318]">Catat Penjualan ke Pengepul (JUAL)</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const g = kgToGram(Number.parseFloat(saleKg.replace(",", ".")) || 0);
                  const res = await addCollectorSale(saleBuyer, g, Number.parseInt(saleValue, 10), saleNote);
                  setFeedback(res);
                  if (res.ok) { setSaleBuyer(""); setSaleKg(""); setSaleValue(""); setSaleNote(""); }
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  placeholder="Nama pengepul / lapak"
                  value={saleBuyer}
                  onChange={(e) => setSaleBuyer(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Total berat (kg)"
                    value={saleKg}
                    onChange={(e) => setSaleKg(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px] tab-nums"
                    required
                  />
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Nilai jual (Rp)"
                    value={saleValue}
                    onChange={(e) => setSaleValue(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px] tab-nums"
                    required
                  />
                </div>
                <input
                  type="text"
                  placeholder="Keterangan singkat"
                  value={saleNote}
                  onChange={(e) => setSaleNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                />
                <button type="submit" className="w-full py-2.5 px-4 rounded-lg bg-[#1f3318] hover:bg-[#2b4521] text-white text-xs font-semibold min-h-[44px]">
                  Simpan Penjualan Pengepul
                </button>
              </form>
            </section>
          </div>

          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db]">
              <h2 className="text-sm font-bold text-[#1f3318]">Buku Kas Pengelola</h2>
            </div>
            <ul className="divide-y divide-[#e1e7db] text-xs">
              {state.cashEntries.map((k) => (
                <li key={k.id} className="px-4 py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#171d14]">{k.keterangan}</div>
                    <div className="text-[#525e4c] tab-nums">{formatDateID(k.tanggal)} · {k.tipe}</div>
                  </div>
                  <span className={`font-bold tab-nums ${k.tipe === "pengeluaran" ? "text-[#9a3412]" : "text-[#487126]"}`}>
                    {k.tipe === "pengeluaran" ? `-${formatRupiah(k.nominal)}` : `+${formatRupiah(k.nominal)}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db]">
              <h2 className="text-sm font-bold text-[#1f3318]">Rekap Penjualan ke Pengepul</h2>
            </div>
            <ul className="divide-y divide-[#e1e7db] text-xs">
              {state.collectorSales.map((s) => (
                <li key={s.id} className="px-4 py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#171d14]">{s.pengepul}</div>
                    <div className="text-[#525e4c] tab-nums">{formatDateID(s.tanggal)} · {formatKg(s.totalBeratGram)} · {s.keterangan}</div>
                  </div>
                  <span className="font-bold tab-nums text-[#1f3318]">{formatRupiah(s.totalNilaiJual)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* REKAP & CETAK PDF BENDAHARA */}
      {tab === "rekap" && (
        <div className="space-y-4 print-sheet">
          {/* Print Header */}
          <div className="print-only hidden border-b border-slate-400 pb-3 mb-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold text-black">{APP_CONFIG.unitName}</h1>
                <p className="text-xs text-slate-700">{APP_CONFIG.institutionName}</p>
                <p className="text-xs font-semibold text-black mt-1">Rekap Lengkap Pengumpulan Sampah</p>
              </div>
              <div className="text-right text-xs text-slate-700 tab-nums">
                <div>Periode: <strong>{recapPeriodLabel}</strong></div>
                <div>Dicetak: {formatDateTimeID(new Date())}</div>
                <div>Kode: <strong>{recapVerifyCode}</strong></div>
              </div>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-[#1f3318]">Rekap Lengkap &amp; Cetak PDF</h1>
              <p className="text-xs text-[#525e4c]">Total kg terkumpul per kategori, per nasabah, dan penjualan pengepul.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const rows: (string | number)[][] = [
                    ["REKAP BANK SAMPAH", APP_CONFIG.unitName],
                    ["Periode", recapPeriodLabel],
                    ["Total Berat (kg)", Number((recapTotalGram / 1000).toFixed(2))],
                    ["Total Kotor (Rp)", recapTotalKotor],
                    ["Tabungan Nasabah 80% (Rp)", recapTotalNasabah],
                    ["Dana Pengelolaan 20% (Rp)", recapTotalPengelola],
                    [],
                    ["REKAP PER KATEGORI"],
                    ["Jenis Sampah", "Jumlah Setor", "Total Berat (kg)", "Nilai Kotor (Rp)"],
                    ...recapByCategory.map((c) => [c.nama, c.jumlahItem, Number((c.beratGram / 1000).toFixed(2)), c.nilaiKotor]),
                    [],
                    ["REKAP PER NASABAH"],
                    ["No. Rekening", "Nama Nasabah", "Jumlah Setor", "Total Berat (kg)", "Kotor (Rp)", "Tabungan Masuk (Rp)", "Saldo Kini (Rp)"],
                    ...recapByNasabah.map((n) => [n.noRekening, n.nama, n.trxCount, Number((n.beratGram / 1000).toFixed(2)), n.kotor, n.nasabah80, n.saldo]),
                  ];
                  downloadCsv(`rekap-bank-sampah-${recapMode}-${recapMode === "minggu" ? activeRecapFriday : recapMonth}.csv`, rows);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#cdd6c5] bg-white hover:bg-[#f1f5ec] text-[#171d14] text-sm font-semibold min-h-[44px]"
              >
                <Download className="w-4 h-4" aria-hidden={true} />
                Export CSV
              </button>
              {currentUser.isInduk && isLiveFirebase && (
                <a
                  href="/api/backup/export"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#cdd6c5] bg-[#f1f5ec] hover:bg-[#ecf3e5] text-[#1f3318] text-sm font-semibold min-h-[44px]"
                >
                  <Download className="w-4 h-4" aria-hidden={true} />
                  Backup JSON
                </a>
              )}
              <a
                href={recapWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-emerald-700 text-emerald-800 hover:bg-emerald-50 text-sm font-semibold min-h-[44px]"
              >
                <MessageCircle className="w-4 h-4" aria-hidden={true} />
                Kirim ke WhatsApp
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-sm font-semibold min-h-[44px]"
              >
                <Printer className="w-4 h-4" aria-hidden={true} />
                Cetak / Simpan Rekap PDF
              </button>
            </div>
          </div>

          <UnitLogoSettings
            currentUnitId={currentUser.unitId}
            units={
              currentUser.isInduk && (state.units?.length ?? 0) > 0
                ? state.units!
                : state.currentUnit
                  ? [state.currentUnit]
                  : []
            }
            isInduk={Boolean(currentUser.isInduk)}
            onSaveLogo={updateUnitLogo}
            onFeedback={setFeedback}
          />
          <UnitLocationCard
            currentUnitId={currentUser.unitId}
            units={
              currentUser.isInduk && (state.units?.length ?? 0) > 0
                ? state.units!
                : state.currentUnit
                  ? [state.currentUnit]
                  : []
            }
            isInduk={Boolean(currentUser.isInduk)}
            onSaveLocation={updateUnitLocation}
            onFeedback={setFeedback}
          />

          {/* Filter Periode */}
          <section className="no-print bg-white border border-[#e1e7db] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#525e4c]">Periode Rekap</label>
              <div className="grid grid-cols-2 p-1 bg-[#f6f8f4] rounded-lg border border-[#e1e7db]">
                <button
                  type="button"
                  onClick={() => setRecapMode("bulan")}
                  className={`py-1.5 text-xs font-semibold rounded min-h-[40px] ${recapMode === "bulan" ? "bg-white text-[#487126] border border-[#e1e7db]" : "text-[#525e4c]"}`}
                >
                  1 Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setRecapMode("minggu")}
                  className={`py-1.5 text-xs font-semibold rounded min-h-[40px] ${recapMode === "minggu" ? "bg-white text-[#487126] border border-[#e1e7db]" : "text-[#525e4c]"}`}
                >
                  1 Minggu
                </button>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="recap-month" className="block text-xs font-semibold text-[#525e4c]">Bulan</label>
              <MonthPicker
                id="recap-month"
                value={recapMonth}
                onChange={setRecapMonth}
                ariaLabel="Pilih bulan rekap bendahara"
                fullWidth
                align="left"
              />
            </div>
            {recapMode === "minggu" ? (
              <div className="space-y-1">
                <label htmlFor="recap-week" className="block text-xs font-semibold text-[#525e4c]">Minggu (Patokan Jumat)</label>
                <ThemedSelect
                  id="recap-week"
                  value={activeRecapFriday}
                  onChange={setRecapFriday}
                  compact
                  options={recapWeekOptions.map((w) => ({ value: w.fridayISO, label: w.label }))}
                />
              </div>
            ) : (
              <div className="space-y-1">
                <span className="block text-xs font-semibold text-[#525e4c]">Rentang Terpilih</span>
                <div className="px-3 py-2.5 text-xs rounded-lg bg-[#f1f5ec] border border-[#e1e7db] font-medium truncate">
                  {recapPeriodLabel}
                </div>
              </div>
            )}
          </section>

          {/* Ringkasan Berat & Nilai */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="hero-civic rounded-xl p-4">
              <div className="text-xs opacity-90">Total Sampah Terkumpul</div>
              <div className="text-2xl font-bold tab-nums mt-1">{formatKg(recapTotalGram)}</div>
              <div className="text-xs text-[#d7e6c8] mt-0.5">{recapDeposits.length} transaksi setoran</div>
            </div>
            <div className="bg-white border border-[#e1e7db] rounded-xl p-4">
              <div className="text-xs text-[#525e4c]">Total Nilai Kotor (100%)</div>
              <div className="text-xl font-bold tab-nums text-[#1f3318] mt-1">{formatRupiah(recapTotalKotor)}</div>
            </div>
            <div className="bg-white border border-[#e1e7db] rounded-xl p-4">
              <div className="text-xs text-[#525e4c]">Tabungan Nasabah</div>
              <div className="text-xl font-bold tab-nums text-[#487126] mt-1">{formatRupiah(recapTotalNasabah)}</div>
            </div>
            <div className="bg-white border border-[#e1e7db] rounded-xl p-4">
              <div className="text-xs text-[#525e4c]">Dana Pengelolaan</div>
              <div className="text-xl font-bold tab-nums text-[#1f3318] mt-1">{formatRupiah(recapTotalPengelola)}</div>
            </div>
          </section>

          {/* Rekap per Kategori Sampah */}
          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db]">
              <h2 className="text-sm font-bold text-[#1f3318]">Rekap Jumlah kg per Kategori ({recapPeriodLabel})</h2>
            </div>
            {recapByCategory.length === 0 ? (
              <p className="p-5 text-xs text-[#525e4c] text-center">Belum ada sampah terkumpul pada periode ini.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[460px]">
                  <thead>
                    <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                      <th className="py-2.5 px-3 font-semibold">Jenis Sampah</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Jml Setor</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Total Berat</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Porsi</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Nilai Kotor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e7db]">
                    {recapByCategory.map((c) => {
                      const pct = recapTotalGram > 0 ? ((c.beratGram / recapTotalGram) * 100).toFixed(1) : "0.0";
                      return (
                        <tr key={c.nama}>
                          <td className="py-2.5 px-3 font-medium text-[#171d14]">{c.nama}</td>
                          <td className="py-2.5 px-3 text-right tab-nums">{c.jumlahItem}x</td>
                          <td className="py-2.5 px-3 text-right font-bold tab-nums text-[#487126]">{formatKg(c.beratGram)}</td>
                          <td className="py-2.5 px-3 text-right tab-nums text-[#525e4c]">{pct}%</td>
                          <td className="py-2.5 px-3 text-right tab-nums">{formatRupiah(c.nilaiKotor)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#f1f5ec] border-t border-[#e1e7db] font-bold">
                      <td className="py-2.5 px-3" colSpan={2}>Total Keseluruhan</td>
                      <td className="py-2.5 px-3 text-right tab-nums text-[#487126]">{formatKg(recapTotalGram)}</td>
                      <td className="py-2.5 px-3 text-right tab-nums">100%</td>
                      <td className="py-2.5 px-3 text-right tab-nums">{formatRupiah(recapTotalKotor)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          {/* Rekap per Nasabah */}
          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db]">
              <h2 className="text-sm font-bold text-[#1f3318]">Rekap per Nasabah ({recapPeriodLabel})</h2>
            </div>
            {recapByNasabah.length === 0 ? (
              <p className="p-5 text-xs text-[#525e4c] text-center">Belum ada transaksi nasabah pada periode ini.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[540px]">
                  <thead>
                    <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                      <th className="py-2.5 px-3 font-semibold">Rekening</th>
                      <th className="py-2.5 px-3 font-semibold">Nama Nasabah</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Setor</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Total Berat</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Kotor</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Tabungan Masuk</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Saldo Kini</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1e7db]">
                    {recapByNasabah.map((n) => (
                      <tr key={n.noRekening}>
                        <td className="py-2.5 px-3 font-mono tab-nums">{n.noRekening}</td>
                        <td className="py-2.5 px-3 font-medium text-[#171d14]">{n.nama}</td>
                        <td className="py-2.5 px-3 text-right tab-nums">{n.trxCount}x</td>
                        <td className="py-2.5 px-3 text-right font-semibold tab-nums">{formatKg(n.beratGram)}</td>
                        <td className="py-2.5 px-3 text-right tab-nums">{formatRupiah(n.kotor)}</td>
                        <td className="py-2.5 px-3 text-right font-bold tab-nums text-[#487126]">{formatRupiah(n.nasabah80)}</td>
                        <td className="py-2.5 px-3 text-right tab-nums">{formatRupiah(n.saldo)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Ringkasan Penjualan ke Pengepul */}
          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-[#1f3318]">Penjualan ke Pengepul ({recapPeriodLabel})</div>
              <div className="text-[#525e4c] mt-0.5">{recapSales.length} transaksi penjualan tercatat</div>
            </div>
            <div className="flex items-center gap-5 tab-nums">
              <div>
                <div className="text-[#525e4c]">Berat Terjual</div>
                <div className="font-bold text-sm">{formatKg(recapSalesGram)}</div>
              </div>
              <div className="text-right">
                <div className="text-[#525e4c]">Total Nilai Jual</div>
                <div className="font-bold text-sm text-[#1f3318]">{formatRupiah(recapSalesValue)}</div>
              </div>
            </div>
          </section>

          {/* Rekap Tahunan / Tren 12 Bulan */}
          <section className="no-print bg-white border border-[#e1e7db] rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#1f3318]">Tren 12 Bulan ({yearlyYear})</h2>
                <p className="text-xs text-[#525e4c]">
                  Total tahun {yearlyYear}: <strong>{formatKg(yearlyTotalBerat)}</strong> | Tabungan: <strong>{formatRupiah(yearlyTotalTabungan)}</strong> | Jual pengepul: <strong>{formatRupiah(yearlyTotalPenjualan)}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ThemedSelect
                  ariaLabel="Pilih tahun tren"
                  value={yearlyYear}
                  onChange={setYearlyYear}
                  compact
                  fullWidth={false}
                  options={[
                    { value: "2025", label: "2025" },
                    { value: "2026", label: "2026" },
                    { value: "2027", label: "2027" },
                  ]}
                />
                <div className="inline-flex p-1 bg-[#f6f8f4] rounded-lg border border-[#e1e7db] text-xs">
                  {(
                    [
                      ["berat", "Berat"],
                      ["tabungan", "Tabungan"],
                      ["penjualan", "Jual"],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setYearlyMetric(k)}
                      className={`px-2.5 py-1 rounded font-semibold min-h-[40px] ${
                        yearlyMetric === k ? "bg-white text-[#487126] border border-[#d2dbca]" : "text-[#525e4c]"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-12 gap-1.5 items-end h-36 pt-2 border-b border-[#e1e7db]" role="img" aria-label="Grafik tren tahunan 12 bulan">
              {yearlyData.map((b) => {
                const val = yearlyMetric === "berat" ? b.beratGram : yearlyMetric === "tabungan" ? b.tabungan : b.penjualan;
                const pct = val > 0 ? Math.max(Math.round((val / yearlyMax) * 100), 8) : 2;
                return (
                  <div key={b.label} className="flex flex-col items-center justify-end h-full">
                    <div
                      className={`w-full rounded-t transition-all ${val > 0 ? "bg-[#487126]" : "bg-[#e1e7db]"}`}
                      style={{ height: `${pct}%` }}
                      title={`${b.label}: ${formatKg(b.beratGram)} | Tabungan ${formatRupiah(b.tabungan)} | Jual ${formatRupiah(b.penjualan)}`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-12 gap-1.5 text-center text-xs text-[#525e4c]">
              {yearlyData.map((b) => (
                <span key={b.label}>{b.label}</span>
              ))}
            </div>
          </section>

          <footer className="bg-[#f1f5ec] border border-[#e1e7db] rounded-xl p-4 text-xs text-[#525e4c] space-y-1.5">
            <p className="font-semibold text-[#171d14]">Catatan Rekap Bendahara:</p>
            <p>
              Seluruh angka berat (kg) dan nominal berasal dari transaksi terkunci (harga snapshot saat penimbangan) dengan skema bagi hasil 80% hak nasabah dan 20% dana operasional pengelolaan bank sampah.
            </p>
            <div className="pt-1 border-t border-[#e1e7db] flex flex-wrap justify-between gap-2 tab-nums">
              <span>Dicetak: {formatDateTimeID(new Date())}</span>
              <span>Kode Verifikasi: <strong>{recapVerifyCode}</strong></span>
            </div>
          </footer>
        </div>
      )}

      {/* KOREKSI & AUDIT LOG */}
      {tab === "audit" && (
        <div className="space-y-4">
          <div>
            <h1 className="text-lg font-bold text-[#1f3318]">Jurnal Koreksi &amp; Audit Logs</h1>
            <p className="text-xs text-[#525e4c]">Transaksi lama tidak boleh diedit/dihapus. Perbaikan dilakukan lewat jurnal penyesuaian.</p>
          </div>

          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <h2 className="text-sm font-bold text-[#1f3318]">Buat Jurnal Penyesuaian</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await createAdjustment(adjNasabahId, Number.parseInt(adjAmount, 10), adjReason);
                setFeedback(res);
                if (res.ok) { setAdjNasabahId(""); setAdjAmount(""); setAdjReason(""); }
              }}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <ThemedSelect
                ariaLabel="Pilih nasabah koreksi"
                value={adjNasabahId}
                onChange={setAdjNasabahId}
                placeholder="-- Nasabah --"
                required
                options={nasabahList.map((n) => ({ value: n.uid, label: n.nama }))}
              />
              <input
                type="number"
                step="1"
                placeholder="Selisih (+/- Rp)"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px] tab-nums"
                required
              />
              <input
                type="text"
                placeholder="Alasan wajib"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                required
              />
              <button type="submit" className="px-4 py-2.5 rounded-lg bg-[#1f3318] text-white text-xs font-semibold min-h-[44px]">
                Simpan Koreksi
              </button>
            </form>
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#e1e7db] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[#1f3318]">Audit Logs ({filteredAuditLogs.length})</h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#f1f5ec] text-[#35402f] border border-slate-200 text-xs font-medium">
                  <Lock className="w-3 h-3" aria-hidden={true} />
                  Otomatis · Tidak dapat dihapus
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  aria-label="Cari audit logs"
                  value={auditQuery}
                  onChange={(e) => {
                    setAuditQuery(e.target.value);
                    setAuditPage(1);
                  }}
                  placeholder="Cari aksi, nama, ringkasan..."
                  className="px-2.5 py-1.5 text-xs border border-[#cdd6c5] rounded-lg bg-white min-h-[40px] w-full sm:w-52"
                />
                <input
                  id="audit-date"
                  type="date"
                  aria-label="Filter tanggal log"
                  value={auditDateFilter}
                  onChange={(e) => {
                    setAuditDateFilter(e.target.value);
                    setAuditPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs border border-[#cdd6c5] rounded-lg bg-white min-h-[40px]"
                />
                {(auditDateFilter || auditQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuditDateFilter("");
                      setAuditQuery("");
                      setAuditPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#e1e7db] hover:bg-[#f6f8f4] min-h-[40px]"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
            {filteredAuditLogs.length === 0 ? (
              <p className="p-6 text-sm text-[#525e4c] text-center">Tidak ada catatan log yang cocok.</p>
            ) : (
              <>
                <ul className="divide-y divide-[#e1e7db]">
                  {paginatedAuditLogs.map((log) => {
                    const actor = state.users.find((u) => u.uid === log.actorUid);
                    const meta = AUDIT_ACTION_META[log.action] ?? {
                      label: log.action.replaceAll("_", " "),
                      className: "bg-[#f1f5ec] text-[#35402f] border-[#e1e7db]",
                    };
                    return (
                      <li key={log.id} className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 hover:bg-[#f1f5ec] transition-colors">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded border font-semibold ${meta.className}`}>
                              {meta.label}
                            </span>
                            <span className="font-medium text-[#35402f]">
                              {actor ? actor.nama : "Sistem"}
                            </span>
                            <span className="text-[#525e4c] capitalize">({log.actorRole})</span>
                          </div>
                          <p className="text-sm text-[#171d14] leading-snug">{log.summary}</p>
                        </div>
                        <div className="text-xs text-[#525e4c] tab-nums shrink-0 sm:text-right">
                          <div className="font-semibold text-[#1f3318]">{formatDateID(log.timestamp)}</div>
                          <div>{formatDateTimeID(log.timestamp).split(", ")[1] ?? ""}</div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {filteredAuditLogs.length > AUDIT_PAGE_SIZE && (
                  <div className="px-4 py-3 border-t border-[#e1e7db] bg-[#f1f5ec] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#525e4c] tab-nums">
                      Menampilkan {(safeAuditPage - 1) * AUDIT_PAGE_SIZE + 1} sampai{" "}
                      {Math.min(safeAuditPage * AUDIT_PAGE_SIZE, filteredAuditLogs.length)} dari {filteredAuditLogs.length} log
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeAuditPage <= 1}
                        onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-[#cdd6c5] bg-white hover:bg-[#f6f8f4] disabled:opacity-40 font-semibold min-h-[40px]"
                      >
                        Sebelumnya
                      </button>
                      <span className="font-semibold text-[#1f3318] tab-nums">
                        {safeAuditPage} / {auditTotalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safeAuditPage >= auditTotalPages}
                        onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))}
                        className="px-3 py-1.5 rounded-lg border border-[#cdd6c5] bg-white hover:bg-[#f6f8f4] disabled:opacity-40 font-semibold min-h-[40px]"
                      >
                        Berikutnya
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* MODAL UBAH STATUS AKUN */}
      {statusModalUid && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-status-title"
          onKeyDown={(e) => { if (e.key === "Escape") setStatusModalUid(null); }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await updateAccountStatus(statusModalUid, nextStatus, statusReason);
              setFeedback(res);
              if (res.ok) setStatusModalUid(null);
            }}
            className="w-full max-w-md bg-white rounded-xl border border-[#e1e7db] p-5 space-y-4"
          >
            <h2 id="modal-status-title" className="text-base font-bold text-[#1f3318]">Ubah Status Akun</h2>
            <ThemedSelect
              ariaLabel="Pilih status baru"
              value={nextStatus}
              onChange={(val) => setNextStatus(val as AccountStatus)}
              options={[
                { value: "aktif", label: "Aktif" },
                { value: "nonaktif", label: "Nonaktif" },
                { value: "arsip", label: "Arsip (saldo harus Rp 0)" },
              ]}
            />
            <textarea
              rows={2}
              value={statusReason}
              onChange={(e) => setStatusReason(e.target.value)}
              placeholder="Alasan perubahan status (wajib untuk nonaktif/arsip)"
              className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setStatusModalUid(null)} className="px-4 py-2 rounded-lg border border-[#e1e7db] text-xs font-semibold min-h-[40px]">
                Batal
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#487126] text-white text-xs font-semibold min-h-[40px]">
                Simpan Status
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
