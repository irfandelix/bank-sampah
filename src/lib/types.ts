export type Role = "bendahara" | "petugas" | "nasabah";
export type AccountStatus = "aktif" | "nonaktif" | "arsip";
export type NasabahType = "perorangan" | "unit";

export interface UnitInfo {
  id: string; // slug mis. "dlh-sragen", "bs-masaran"
  unitCode: string; // 2 digit mis. "01", "02", "03"
  nama: string;
  alamat?: string;
  isInduk: boolean;
  status: "aktif" | "nonaktif";
  adminUid?: string;
  adminUsername?: string;
  adminNama?: string;
  adminNoHp?: string;
  logoUrl?: string; // Data URL kecil (<=256px) atau path default /logo-dlh.jpg
  lat?: number; // Koordinat GPS unit (diambil lewat HP bendahara unit)
  lng?: number;
  lokasiDiperbarui?: string;
  createdAt: string;
}

export interface UnitRecapRow {
  unitId: string;
  unitCode: string;
  nama: string;
  status: "aktif" | "nonaktif";
  isInduk: boolean;
  adminUid?: string;
  adminUsername?: string;
  adminNama?: string;
  adminNoHp?: string;
  nasabahAktif: number;
  totalBeratGram: number;
  totalKotor: number;
  totalTabungan: number;
  totalPengelola: number;
  jumlahSetoran: number;
}

export interface UserAccount {
  uid: string;
  unitId: string;
  unitIds?: string[]; // Semua unit tempat nasabah terhubung (jika digabung lintas unit)
  unitCode?: string;
  isInduk?: boolean;
  nama: string;
  role: Role;
  tipeNasabah?: NasabahType;
  noRekening?: string;
  username?: string;
  noHp?: string;
  passwordDemo: string; // Khusus prototype mock; di produksi wajib Firebase Auth + hash
  saldo: number; // Total gabungan Rupiah (bagian 80% nasabah)
  saldoByUnit?: Record<string, number>; // Rincian kontribusi saldo per unitId
  statusAkun: AccountStatus;
  statusAlasan?: string;
  mustChangePassword: boolean;
  createdAt: string;
  statusUpdatedAt: string;
}

export interface WasteCategory {
  id: string;
  unitId: string;
  nama: string;
  satuan: "kg";
  hargaPerKg: number; // Harga acuan saat ini (kotor)
  updatedAt: string;
}

export interface PriceHistoryEntry {
  id: string;
  unitId: string;
  sampahId: string;
  hargaPerKg: number;
  berlakuMulai: string; // ISO date-time aktual
  tanggalAcuanJumat: string; // YYYY-MM-DD (hari Jumat di minggu tersebut)
  diubahOleh: string;
  catatan?: string;
}

export interface DepositItemSnapshot {
  sampahId: string;
  namaSaatTransaksi: string;
  beratGram: number;
  hargaPerKgSaatTransaksi: number;
  subtotalKotorPresisi: number; // Tidak dibulatkan per baris
}

export interface DepositTransaction {
  id: string;
  unitId: string;
  nasabahId: string;
  petugasId: string;
  tanggal: string; // ISO string
  items: DepositItemSnapshot[];
  totalKotor: number; // Dibulatkan ke Rupiah hanya di total akhir
  nasabahSharePercent: number; // Snapshot 80
  pengelolaSharePercent: number; // Snapshot 20
  bagianNasabah: number; // Math.round(totalKotor * 0.8)
  bagianPengelola: number; // totalKotor - bagianNasabah
}

export type WithdrawalStatus = "menunggu" | "disetujui" | "ditolak";

export interface WithdrawalRequest {
  id: string;
  unitId: string;
  nasabahId: string;
  nominal: number; // Selalu full saldo saat diajukan/diproses -> saldo menjadi 0
  status: WithdrawalStatus;
  sumber: "nasabah" | "bendahara";
  catatan: string;
  diajukanPada: string;
  diprosesOleh?: string;
  diprosesPada?: string;
}

export interface AdjustmentJournal {
  id: string;
  unitId: string;
  nasabahId: string;
  referensiTxId?: string;
  selisihRupiah: number; // Positif menambah, negatif mengurangi saldo nasabah
  alasan: string;
  dibuatOleh: string;
  tanggal: string;
}

export interface CashEntry {
  id: string;
  unitId: string;
  tipe: "masuk_20" | "laba_pemilahan" | "pengeluaran";
  nominal: number;
  keterangan: string;
  tanggal: string;
  dibuatOleh: string;
  referensiId?: string;
}

export interface CollectorSale {
  id: string;
  unitId: string;
  tanggal: string;
  pengepul: string;
  totalBeratGram: number;
  totalNilaiJual: number;
  keterangan: string;
  dibuatOleh: string;
}

export interface CollectorProfile {
  id: string;
  unitId: string;
  nama: string;
  alamat: string;
  noHp?: string;
  hargaSampah: Record<string, number>; // sampahId -> harga jual pengepul (Rp/kg)
  catatan?: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  unitId: string;
  actorUid: string;
  actorRole: Role;
  action: string;
  targetId: string;
  summary: string;
  timestamp: string;
}

export interface BankSampahState {
  currentUserId: string | null;
  lastActivityAt?: number;
  currentUnit?: UnitInfo;
  units?: UnitInfo[];
  allDepositsForInduk?: DepositTransaction[];
  allUsersForInduk?: Pick<UserAccount, "uid" | "unitId" | "role" | "statusAkun" | "nama" | "username" | "noHp">[];
  users: UserAccount[];
  categories: WasteCategory[];
  priceHistory: PriceHistoryEntry[];
  deposits: DepositTransaction[];
  withdrawals: WithdrawalRequest[];
  adjustments: AdjustmentJournal[];
  cashEntries: CashEntry[];
  collectorSales: CollectorSale[];
  collectors?: CollectorProfile[];
  auditLogs: AuditLogEntry[];
}
