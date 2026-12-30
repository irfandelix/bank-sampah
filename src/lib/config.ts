export const APP_CONFIG = {
  unitId: "dlh-sragen",
  unitName: "Bank Sampah DLH Sragen",
  institutionName: "Dinas Lingkungan Hidup Kabupaten Sragen",
  address: "Jl. Raya Sukowati, Sragen, Jawa Tengah (Prototype)",
  nasabahSharePercent: 80,
  pengelolaSharePercent: 20,
  session: {
    // Dipakai untuk auto-logout prototype & acuan TTL HttpOnly cookie saat produksi Firebase.
    staffIdleMinutes: 15,
    nasabahIdleMinutes: 30,
  },
  isPrototype: true,
  categoryRevisionNote: "Daftar 15 kategori & harga awal diambil dari file Excel 20 Feb 2026 (sementara, siap direvisi).",
} as const;
