"use client";

import { useState } from "react";
import { LayoutGrid, MapPin, MessageCircle, Pencil, Plus, Store, Table2, Trash2, X } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { buildWhatsAppUrl, formatRupiah } from "@/lib/pricing";
import type { CollectorProfile, WasteCategory } from "@/lib/types";

interface CollectorCatalogProps {
  collectors: CollectorProfile[];
  categories: WasteCategory[];
  onSave: (input: {
    id?: string;
    nama: string;
    alamat: string;
    noHp?: string;
    catatan?: string;
    hargaSampah: Record<string, number>;
  }) => Promise<{ ok: boolean; message: string }>;
  onDelete: (id: string, nama: string) => void;
  onFeedback: (res: { ok: boolean; message: string }) => void;
}

export function CollectorCatalog({
  collectors,
  categories,
  onSave,
  onDelete,
  onFeedback,
}: CollectorCatalogProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"kartu" | "tabel">("kartu");
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [nama, setNama] = useState("");
  const [alamat, setAlamat] = useState("");
  const [noHp, setNoHp] = useState("");
  const [catatan, setCatatan] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  function openNew() {
    setEditingId(undefined);
    setNama("");
    setAlamat("");
    setNoHp("");
    setCatatan("");
    setPrices({});
    setFormOpen(true);
  }

  function openEdit(c: CollectorProfile) {
    setEditingId(c.id);
    setNama(c.nama);
    setAlamat(c.alamat);
    setNoHp(c.noHp ?? "");
    setCatatan(c.catatan ?? "");
    const nextPrices: Record<string, string> = {};
    for (const [k, v] of Object.entries(c.hargaSampah ?? {})) {
      if (v > 0) nextPrices[k] = String(v);
    }
    setPrices(nextPrices);
    setFormOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const hargaSampah: Record<string, number> = {};
      for (const [k, v] of Object.entries(prices)) {
        const parsed = Number.parseInt(v, 10);
        if (Number.isFinite(parsed) && parsed > 0) hargaSampah[k] = parsed;
      }
      const res = await onSave({
        id: editingId,
        nama,
        alamat,
        noHp: noHp.trim() || undefined,
        catatan: catatan.trim() || undefined,
        hargaSampah,
      });
      onFeedback(res);
      if (res.ok) setFormOpen(false);
    } finally {
      setSaving(false);
    }
  }

  const activeCategories = categories.filter((cat) =>
    collectors.some((c) => (c.hargaSampah?.[cat.id] ?? 0) > 0),
  );

  return (
    <section className="bg-white border border-[#e1e7db] rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-sm font-bold text-[#1f3318]">Katalog Pengepul &amp; Harga Jual ({collectors.length})</h2>
          <p className="text-xs text-[#525e4c]">Daftar nama, alamat, kontak, dan harga beli masing-masing sampah per kg.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {collectors.length > 0 && (
            <div className="inline-flex p-1 bg-[#f6f8f4] rounded-lg border border-[#e1e7db]" role="tablist" aria-label="Pilih tampilan katalog pengepul">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "kartu"}
                onClick={() => setViewMode("kartu")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold min-h-[40px] ${
                  viewMode === "kartu" ? "bg-white text-[#487126] border border-[#d2dbca]" : "text-[#525e4c]"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden={true} />
                Kartu
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "tabel"}
                onClick={() => setViewMode("tabel")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold min-h-[40px] ${
                  viewMode === "tabel" ? "bg-white text-[#487126] border border-[#d2dbca]" : "text-[#525e4c]"
                }`}
              >
                <Table2 className="w-3.5 h-3.5" aria-hidden={true} />
                Tabel
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden={true} />
            Tambah Pengepul
          </button>
        </div>
      </div>

      {formOpen && (
        <form onSubmit={handleSubmit} className="p-4 rounded-xl bg-[#f1f5ec] border border-[#e1e7db] space-y-3 tab-panel-in">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#1f3318]">
              {editingId ? "Ubah Data Pengepul" : "Tambah Pengepul Baru"}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Tutup form pengepul"
              className="p-1.5 rounded-lg text-[#525e4c] hover:bg-white min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              <X className="w-4 h-4" aria-hidden={true} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Nama pengepul / UD"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg bg-white min-h-[44px]"
              required
            />
            <input
              type="text"
              placeholder="No. HP / WhatsApp (opsional)"
              value={noHp}
              onChange={(e) => setNoHp(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg bg-white min-h-[44px]"
            />
            <input
              type="text"
              placeholder="Alamat lengkap pengepul"
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              className="sm:col-span-2 w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg bg-white min-h-[44px]"
              required
            />
            <input
              type="text"
              placeholder="Catatan (opsional, mis. jadwal jemput)"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="sm:col-span-2 w-full px-3 py-2 text-sm border border-[#cdd6c5] rounded-lg bg-white min-h-[44px]"
            />
          </div>

          <div className="space-y-2 pt-1">
            <div className="text-xs font-semibold text-[#1f3318]">Harga Jual per Jenis Sampah (Rp/kg, kosongkan jika tidak diterima)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {categories.map((cat) => (
                <label key={cat.id} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#e1e7db] text-xs">
                  <span className="truncate text-[#35402f]">{cat.nama}</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Rp"
                    value={prices[cat.id] ?? ""}
                    onChange={(e) => setPrices((prev) => ({ ...prev, [cat.id]: e.target.value }))}
                    className="w-24 px-2 py-1 text-right text-xs border border-[#cdd6c5] rounded bg-white tab-nums"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-[#e1e7db] bg-white text-xs font-medium min-h-[40px]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] disabled:opacity-60 text-white text-xs font-semibold min-h-[40px]"
            >
              {saving ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Simpan Pengepul"}
            </button>
          </div>
        </form>
      )}

      {collectors.length === 0 ? (
        <div className="border border-dashed border-[#cddbc0] rounded-xl bg-[#fafbf8]">
          <EmptyState
            icon={Store}
            title="Belum ada pengepul terdaftar"
            description="Catat nama, alamat, nomor WhatsApp, dan harga beli per kg agar mudah dibandingkan saat menjual sampah."
            action={
              !formOpen && (
                <button
                  type="button"
                  onClick={openNew}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] text-white text-xs font-semibold min-h-[40px]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden={true} />
                  Tambah Pengepul Pertama
                </button>
              )
            }
          />
        </div>
      ) : viewMode === "tabel" ? (
        <div className="overflow-x-auto tab-panel-in">
          <table className="w-full text-left text-xs border-collapse min-w-[520px]">
            <thead>
              <tr className="bg-[#f1f5ec] border-b border-[#e1e7db] text-[#525e4c]">
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Jenis Sampah</th>
                {collectors.map((c) => (
                  <th key={c.id} className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                    {c.nama}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e1e7db]">
              {(activeCategories.length > 0 ? activeCategories : categories).map((cat) => {
                const maxHarga = Math.max(...collectors.map((c) => c.hargaSampah?.[cat.id] ?? 0));
                return (
                  <tr key={cat.id}>
                    <td className="py-2.5 px-3 font-medium text-[#171d14]">{cat.nama}</td>
                    {collectors.map((c) => {
                      const val = c.hargaSampah?.[cat.id] ?? 0;
                      const isBest = val > 0 && val === maxHarga && collectors.length > 1;
                      return (
                        <td
                          key={c.id}
                          className={`py-2.5 px-3 text-right tab-nums whitespace-nowrap ${
                            isBest ? "font-bold text-[#487126] bg-[#ecf3e5]/60" : "text-[#35402f]"
                          }`}
                        >
                          {val > 0 ? `${formatRupiah(val)}/kg` : "-"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 tab-panel-in">
          {collectors.map((c) => {
            const pricedEntries = categories
              .map((cat) => ({ cat, harga: c.hargaSampah?.[cat.id] ?? 0 }))
              .filter((x) => x.harga > 0);
            return (
              <article key={c.id} className="border border-[#e1e7db] rounded-xl p-4 space-y-3 bg-white">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-bold text-[#1f3318] truncate">{c.nama}</h3>
                    <p className="text-xs text-[#525e4c] flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#487126]" aria-hidden={true} />
                      <span>{c.alamat}</span>
                    </p>
                    {c.catatan && <p className="text-xs text-[#525e4c] italic">{c.catatan}</p>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {c.noHp && (
                      <a
                        href={buildWhatsAppUrl(`Halo ${c.nama}, kami dari Bank Sampah DLH Sragen ingin koordinasi penjualan sampah.`, c.noHp)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Hubungi ${c.nama} via WhatsApp`}
                        className="p-2 rounded-lg bg-[#ecf3e5] text-[#487126] hover:bg-[#dce9cf] min-h-[40px] min-w-[40px] flex items-center justify-center"
                      >
                        <MessageCircle className="w-3.5 h-3.5" aria-hidden={true} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      aria-label={`Ubah ${c.nama}`}
                      className="p-2 rounded-lg border border-[#e1e7db] text-[#525e4c] hover:text-[#1f3318] min-h-[40px] min-w-[40px] flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden={true} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(c.id, c.nama)}
                      aria-label={`Hapus ${c.nama}`}
                      className="p-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 min-h-[40px] min-w-[40px] flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden={true} />
                    </button>
                  </div>
                </div>

                <div className="border-t border-[#e1e7db] pt-2.5">
                  {pricedEntries.length === 0 ? (
                    <p className="text-xs text-[#525e4c]">Belum ada harga sampah diisi.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
                      {pricedEntries.map(({ cat, harga }) => (
                        <div key={cat.id} className="flex items-center justify-between gap-2 py-0.5 border-b border-[#f1f5ec]">
                          <span className="truncate text-[#35402f]">{cat.nama}</span>
                          <span className="font-semibold text-[#487126] tab-nums shrink-0">{formatRupiah(harga)}/kg</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
