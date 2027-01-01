"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { History, Lock, MessageCircle, Plus, QrCode, Scale, Trash2 } from "lucide-react";
import { AppShell, type NavItem } from "@/components/AppShell";
import { ConfirmModal, NoticeModal } from "@/components/AppModal";
import { QrScannerModal } from "@/components/QrScannerModal";
import { APP_CONFIG } from "@/lib/config";
import {
  buildWhatsAppUrl,
  calculateDepositTotals,
  formatDateID,
  formatDateTimeID,
  formatKg,
  formatRupiah,
  formatRupiahExact,
  kgToGram,
} from "@/lib/pricing";
import { useStore } from "@/lib/store";
import type { DepositTransaction } from "@/lib/types";

const NAV_ITEMS: NavItem[] = [
  { id: "input", label: "Input Setoran", icon: Scale },
  { id: "riwayat", label: "Riwayat Sesi", icon: History },
];

interface DraftRow {
  rowId: string;
  sampahId: string;
  beratKg: string;
}

export default function PetugasPage() {
  const { state, hydrated, currentUser, logout, createDeposit } = useStore();
  const router = useRouter();
  const [tab, setTab] = useState("input");
  const [nasabahId, setNasabahId] = useState("");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<DraftRow[]>([
    { rowId: "r-1", sampahId: "kardus", beratKg: "" },
  ]);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [lastSavedTx, setLastSavedTx] = useState<DepositTransaction | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) {
      router.replace("/login");
    } else if (currentUser.mustChangePassword) {
      router.replace("/ganti-password");
    } else if (currentUser.role !== "petugas") {
      router.replace(`/${currentUser.role}`);
    }
  }, [hydrated, currentUser, router]);

  const activeNasabah = useMemo(
    () =>
      state.users.filter(
        (u) =>
          u.role === "nasabah" &&
          u.statusAkun === "aktif" &&
          (u.nama.toLowerCase().includes(search.toLowerCase()) ||
            (u.noRekening ?? "").toLowerCase().includes(search.toLowerCase())),
      ),
    [state.users, search],
  );

  const preview = useMemo(() => {
    const parsed = rows.map((r) => ({
      sampahId: r.sampahId,
      beratGram: kgToGram(Number.parseFloat(r.beratKg.replace(",", ".")) || 0),
    }));
    return calculateDepositTotals(parsed, state.categories);
  }, [rows, state.categories]);

  const recentByMe = useMemo(
    () => state.deposits.filter((d) => d.petugasId === currentUser?.uid),
    [state.deposits, currentUser],
  );

  if (!hydrated || !currentUser || currentUser.role !== "petugas") {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#f6f8f4]">
        <p className="text-sm text-[#525e4c]">Memuat halaman petugas...</p>
      </main>
    );
  }

  function addRow() {
    setRows((prev) => [
      ...prev,
      { rowId: `r-${Date.now()}`, sampahId: state.categories[0]?.id ?? "kardus", beratKg: "" },
    ]);
  }

  function removeRow(rowId: string) {
    setRows((prev) => (prev.length === 1 ? prev : prev.filter((r) => r.rowId !== rowId)));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nasabahId || preview.totalKotor <= 0) return;
    setConfirmOpen(true);
  }

  async function confirmSaveDeposit() {
    setIsSaving(true);
    try {
      const items = rows.map((r) => ({
        sampahId: r.sampahId,
        beratGram: kgToGram(Number.parseFloat(r.beratKg.replace(",", ".")) || 0),
      }));
      const res = await createDeposit(nasabahId, items);
      setConfirmOpen(false);
      setFeedback(res);
      if (res.ok) {
        setLastSavedTx(res.tx ?? null);
        setRows([{ rowId: `r-${Date.now()}`, sampahId: "kardus", beratKg: "" }]);
        setNasabahId("");
        setSearch("");
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AppShell
      user={currentUser}
      subtitle={state.currentUnit?.nama ?? "Petugas Timbang"}
      logoUrl={state.currentUnit?.logoUrl}
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={setTab}
      onLogout={async () => { await logout(); router.replace("/login"); }}
    >
      <QrScannerModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        onDetected={(raw) => {
          const clean = raw.trim();
          const match = state.users.find(
            (u) =>
              u.role === "nasabah" &&
              u.statusAkun === "aktif" &&
              (u.noRekening ?? "").toLowerCase() === clean.toLowerCase(),
          );
          if (match) {
            setSearch(clean);
            setNasabahId(match.uid);
          } else {
            setSearch(clean);
            setFeedback({ ok: false, message: `Nasabah aktif dengan kode "${clean}" tidak ditemukan di unit ini.` });
          }
        }}
      />

      <ConfirmModal
        open={confirmOpen}
        variant="warning"
        title="Konfirmasi & Kunci Setoran"
        message={`Setoran yang sudah disimpan bersifat terkunci (tidak dapat diedit/dihapus).\n\nNilai Kotor: ${formatRupiah(preview.totalKotor)}\nDana Pengelolaan: ${formatRupiah(preview.bagianPengelola)}\nMasuk Tabungan Nasabah: ${formatRupiah(preview.bagianNasabah)}`}
        confirmLabel="Simpan & Kunci"
        loading={isSaving}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void confirmSaveDeposit()}
      />

      <NoticeModal
        open={Boolean(feedback)}
        variant={feedback?.ok ? "success" : "error"}
        title={feedback?.ok ? "Setoran Tersimpan" : "Setoran Gagal"}
        message={feedback?.message ?? ""}
        onClose={() => {
          setFeedback(null);
          setLastSavedTx(null);
        }}
        extraAction={
          feedback?.ok && lastSavedTx ? (() => {
            const n = state.users.find((u) => u.uid === lastSavedTx.nasabahId);
            const itemsText = lastSavedTx.items
              .map((i) => `- ${i.namaSaatTransaksi}: ${formatKg(i.beratGram)} (@${formatRupiah(i.hargaPerKgSaatTransaksi)}/kg)`)
              .join("\n");
            const msg = [
              `*${APP_CONFIG.unitName}*`,
              `Bukti Setoran Sampah`,
              `Tanggal: ${formatDateID(lastSavedTx.tanggal)}`,
              `Nasabah: ${n?.nama ?? "-"} (${n?.noRekening ?? "-"})`,
              ``,
              itemsText,
              ``,
              `Nilai Kotor: ${formatRupiah(lastSavedTx.totalKotor)}`,
              `Dana Pengelolaan: ${formatRupiah(lastSavedTx.bagianPengelola)}`,
              `*Masuk Tabungan: +${formatRupiah(lastSavedTx.bagianNasabah)}*`,
              ``,
              `Harga terkunci sesuai tanggal penimbangan.`,
            ].join("\n");
            return (
              <a
                href={buildWhatsAppUrl(msg, n?.noHp)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold min-h-[40px]"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden={true} />
                Kirim Struk WA
              </a>
            );
          })() : undefined
        }
      />

      {tab === "input" && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <h1 className="text-lg font-bold text-[#1f3318]">Input Setoran Sampah</h1>
            <p className="text-xs text-[#525e4c]">Hanya menampilkan nasabah berstatus aktif. Harga otomatis dikunci saat disimpan.</p>
          </div>

          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1f3318]">1. Pilih Nasabah Aktif</h2>
              <button
                type="button"
                onClick={() => setScanOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#487126] text-[#487126] hover:bg-[#ecf3e5] text-xs font-semibold min-h-[38px]"
              >
                <QrCode className="w-3.5 h-3.5" aria-hidden={true} />
                Scan QR
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="cari-nasabah" className="block text-xs font-semibold">Cari Nama / No. Rekening</label>
                <input
                  id="cari-nasabah"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Contoh: Budi atau 172026001"
                  className="w-full px-3 py-2.5 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="pilih-nasabah" className="block text-xs font-semibold">Nasabah</label>
                <select
                  id="pilih-nasabah"
                  value={nasabahId}
                  onChange={(e) => setNasabahId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#cdd6c5] rounded-lg bg-white min-h-[44px]"
                  required
                >
                  <option value="">-- Pilih nasabah aktif --</option>
                  {activeNasabah.map((n) => (
                    <option key={n.uid} value={n.uid}>
                      {n.noRekening} · {n.nama}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1f3318]">2. Rincian Timbangan (kg desimal)</h2>
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#487126] text-[#487126] text-xs font-semibold hover:bg-[#ecf3e5] min-h-[40px]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden={true} />
                Tambah Item
              </button>
            </div>

            <div className="space-y-3">
              {rows.map((row, idx) => {
                const cat = state.categories.find((c) => c.id === row.sampahId);
                const kgVal = Number.parseFloat(row.beratKg.replace(",", ".")) || 0;
                const lineExact = cat ? kgVal * cat.hargaPerKg : 0;
                return (
                  <div key={row.rowId} className="p-3 rounded-lg bg-[#f1f5ec] border border-[#e1e7db] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-6 space-y-1">
                      <label htmlFor={`cat-${row.rowId}`} className="block text-xs font-semibold text-[#525e4c]">
                        Jenis Sampah #{idx + 1}
                      </label>
                      <select
                        id={`cat-${row.rowId}`}
                        value={row.sampahId}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) => (r.rowId === row.rowId ? { ...r, sampahId: e.target.value } : r)),
                          )
                        }
                        className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg bg-white min-h-[44px]"
                      >
                        {state.categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nama} ({formatRupiah(c.hargaPerKg)}/kg)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <label htmlFor={`kg-${row.rowId}`} className="block text-xs font-semibold text-[#525e4c]">
                        Berat (kg)
                      </label>
                      <input
                        id={`kg-${row.rowId}`}
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="0.0"
                        value={row.beratKg}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) => (r.rowId === row.rowId ? { ...r, beratKg: e.target.value } : r)),
                          )
                        }
                        className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg bg-white min-h-[44px] tab-nums"
                        required
                      />
                    </div>
                    <div className="sm:col-span-2 text-right pb-2">
                      <div className="text-xs text-[#525e4c]">Subtotal presisi</div>
                      <div className="text-sm font-semibold tab-nums text-[#171d14]">{formatRupiahExact(lineExact)}</div>
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeRow(row.rowId)}
                        disabled={rows.length === 1}
                        aria-label={`Hapus item ${idx + 1}`}
                        className="p-2.5 rounded-lg border border-[#e1e7db] text-[#525e4c] hover:text-rose-700 hover:border-rose-200 disabled:opacity-40 min-h-[44px] min-w-[44px] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden={true} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="hero-civic rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="opacity-90">Total Kotor (dibulatkan di total akhir)</span>
              <span className="font-semibold tab-nums">
                {formatRupiahExact(preview.totalKotorPresisi)} → {formatRupiah(preview.totalKotor)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/15">
              <div>
                <div className="text-xs text-[#d7e6c8]">Masuk Tabungan Nasabah</div>
                <div className="text-2xl font-bold tab-nums">{formatRupiah(preview.bagianNasabah)}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-[#d7e6c8]">Dana Pengelolaan</div>
                <div className="text-xl font-bold tab-nums">{formatRupiah(preview.bagianPengelola)}</div>
              </div>
            </div>
            <button
              type="submit"
              disabled={!nasabahId || preview.totalKotor <= 0}
              className="w-full py-3 px-4 rounded-lg bg-white text-[#1f3318] hover:bg-[#f0f7f4] disabled:bg-white/40 disabled:text-white/70 text-sm font-bold min-h-[48px] flex items-center justify-center gap-2 transition-colors"
            >
              <Lock className="w-4 h-4" aria-hidden={true} />
              Simpan &amp; Kunci Setoran
            </button>
          </section>
        </form>
      )}

      {tab === "riwayat" && (
        <div className="space-y-4">
          <div>
            <h1 className="text-lg font-bold text-[#1f3318]">Riwayat Input Setoran (Baca-Saja)</h1>
            <p className="text-xs text-[#525e4c]">Transaksi yang sudah tersimpan tidak dapat diubah atau dihapus petugas.</p>
          </div>
          <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
            {recentByMe.length === 0 ? (
              <p className="p-6 text-sm text-[#525e4c] text-center">Belum ada setoran yang dicatat.</p>
            ) : (
              <ul className="divide-y divide-[#e1e7db]">
                {recentByMe.map((tx) => {
                  const nasabah = state.users.find((u) => u.uid === tx.nasabahId);
                  return (
                    <li key={tx.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold text-[#171d14]">
                          {nasabah?.nama ?? "Nasabah"} <span className="font-mono font-normal text-[#525e4c]">({nasabah?.noRekening})</span>
                        </div>
                        <div className="text-[#525e4c]">
                          {tx.items.map((i) => `${i.namaSaatTransaksi} ${formatKg(i.beratGram)} (@${formatRupiah(i.hargaPerKgSaatTransaksi)})`).join(" · ")}
                        </div>
                        <div className="text-[#525e4c] tab-nums">{formatDateTimeID(tx.tanggal)}</div>
                      </div>
                      <div className="sm:text-right shrink-0 space-y-0.5">
                        <div className="text-sm font-bold text-[#487126] tab-nums">+{formatRupiah(tx.bagianNasabah)}</div>
                        <div className="text-[#525e4c] tab-nums">Kotor: {formatRupiah(tx.totalKotor)}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
