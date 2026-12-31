import { getSessionUser, jsonNoStore, sanitizeUser, unauthorized } from "@/lib/auth-session";
import { getAdminDb } from "@/lib/firebase-admin";
import type {
  AdjustmentJournal,
  AuditLogEntry,
  BankSampahState,
  CashEntry,
  CollectorSale,
  DepositTransaction,
  PriceHistoryEntry,
  UserAccount,
  WasteCategory,
  WithdrawalRequest,
} from "@/lib/types";

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return unauthorized();

  const db = getAdminDb();
  const [catSnap, priceSnap] = await Promise.all([
    db.collection("kategori_sampah").get(),
    db.collection("riwayat_harga").orderBy("berlakuMulai", "asc").get(),
  ]);

  const categories = catSnap.docs.map((d) => ({ ...(d.data() as WasteCategory), id: d.id }));
  const priceHistory = priceSnap.docs.map((d) => ({ ...(d.data() as PriceHistoryEntry), id: d.id }));

  if (sessionUser.role === "nasabah") {
    const [depSnap, wdSnap, adjSnap] = await Promise.all([
      db.collection("transaksi_setor").where("nasabahId", "==", sessionUser.uid).get(),
      db.collection("tarik_tunai").where("nasabahId", "==", sessionUser.uid).get(),
      db.collection("jurnal_penyesuaian").where("nasabahId", "==", sessionUser.uid).get(),
    ]);

    const state: BankSampahState = {
      currentUserId: sessionUser.uid,
      users: [sanitizeUser(sessionUser)],
      categories,
      priceHistory,
      deposits: depSnap.docs
        .map((d) => ({ ...(d.data() as DepositTransaction), id: d.id }))
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
      withdrawals: wdSnap.docs
        .map((d) => ({ ...(d.data() as WithdrawalRequest), id: d.id }))
        .sort((a, b) => b.diajukanPada.localeCompare(a.diajukanPada)),
      adjustments: adjSnap.docs
        .map((d) => ({ ...(d.data() as AdjustmentJournal), id: d.id }))
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
      cashEntries: [],
      collectorSales: [],
      auditLogs: [],
    };
    return jsonNoStore({ ok: true, state });
  }

  if (sessionUser.role === "petugas") {
    const [usersSnap, depSnap] = await Promise.all([
      db.collection("users").where("role", "==", "nasabah").where("statusAkun", "==", "aktif").get(),
      db.collection("transaksi_setor").where("petugasId", "==", sessionUser.uid).get(),
    ]);
    const nasabahUsers = usersSnap.docs.map((d) => sanitizeUser({ ...(d.data() as UserAccount), uid: d.id }));
    const state: BankSampahState = {
      currentUserId: sessionUser.uid,
      users: [sanitizeUser(sessionUser), ...nasabahUsers],
      categories,
      priceHistory,
      deposits: depSnap.docs
        .map((d) => ({ ...(d.data() as DepositTransaction), id: d.id }))
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
      withdrawals: [],
      adjustments: [],
      cashEntries: [],
      collectorSales: [],
      auditLogs: [],
    };
    return jsonNoStore({ ok: true, state });
  }

  // Bendahara: akses operasional penuh
  const [usersSnap, depSnap, wdSnap, adjSnap, cashSnap, saleSnap, logSnap] = await Promise.all([
    db.collection("users").get(),
    db.collection("transaksi_setor").orderBy("tanggal", "desc").get(),
    db.collection("tarik_tunai").orderBy("diajukanPada", "desc").get(),
    db.collection("jurnal_penyesuaian").orderBy("tanggal", "desc").get(),
    db.collection("buku_kas").orderBy("tanggal", "desc").get(),
    db.collection("jual_pengepul").orderBy("tanggal", "desc").get(),
    db.collection("audit_logs").orderBy("timestamp", "desc").limit(300).get(),
  ]);

  const state: BankSampahState = {
    currentUserId: sessionUser.uid,
    users: usersSnap.docs.map((d) => sanitizeUser({ ...(d.data() as UserAccount), uid: d.id })),
    categories,
    priceHistory,
    deposits: depSnap.docs.map((d) => ({ ...(d.data() as DepositTransaction), id: d.id })),
    withdrawals: wdSnap.docs.map((d) => ({ ...(d.data() as WithdrawalRequest), id: d.id })),
    adjustments: adjSnap.docs.map((d) => ({ ...(d.data() as AdjustmentJournal), id: d.id })),
    cashEntries: cashSnap.docs.map((d) => ({ ...(d.data() as CashEntry), id: d.id })),
    collectorSales: saleSnap.docs.map((d) => ({ ...(d.data() as CollectorSale), id: d.id })),
    auditLogs: logSnap.docs.map((d) => ({ ...(d.data() as AuditLogEntry), id: d.id })),
  };
  return jsonNoStore({ ok: true, state });
}
