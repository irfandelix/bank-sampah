import { getSessionUser, jsonNoStore, sanitizeUser, unauthorized } from "@/lib/auth-session";
import { getAdminDb } from "@/lib/firebase-admin";
import type {
  AdjustmentJournal,
  AuditLogEntry,
  BankSampahState,
  CashEntry,
  CollectorProfile,
  CollectorSale,
  DepositTransaction,
  PriceHistoryEntry,
  UnitInfo,
  UserAccount,
  WasteCategory,
  WithdrawalRequest,
} from "@/lib/types";

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return unauthorized();

  const db = getAdminDb();
  const unitId = sessionUser.unitId;

  // Semua query wajib dibatasi ketat ke unitId pengguna
  const [unitSnap, catSnap, priceSnap] = await Promise.all([
    db.collection("units").doc(unitId).get(),
    db.collection("kategori_sampah").where("unitId", "==", unitId).get(),
    db.collection("riwayat_harga").where("unitId", "==", unitId).get(),
  ]);

  const currentUnit = unitSnap.exists ? ({ ...(unitSnap.data() as UnitInfo), id: unitSnap.id }) : undefined;
  const categories = catSnap.docs.map((d) => ({ ...(d.data() as WasteCategory), id: d.id }));
  const priceHistory = priceSnap.docs
    .map((d) => ({ ...(d.data() as PriceHistoryEntry), id: d.id }))
    .sort((a, b) => a.berlakuMulai.localeCompare(b.berlakuMulai));

  if (sessionUser.role === "nasabah") {
    const [depSnap, wdSnap, adjSnap, allUnitsSnap] = await Promise.all([
      db.collection("transaksi_setor").where("nasabahId", "==", sessionUser.uid).get(),
      db.collection("tarik_tunai").where("nasabahId", "==", sessionUser.uid).get(),
      db.collection("jurnal_penyesuaian").where("nasabahId", "==", sessionUser.uid).get(),
      db.collection("units").get(),
    ]);

    const state: BankSampahState = {
      currentUserId: sessionUser.uid,
      currentUnit,
      units: allUnitsSnap.docs.map((d) => {
        const u = d.data() as UnitInfo;
        return { id: d.id, unitCode: u.unitCode, nama: u.nama, isInduk: u.isInduk, status: u.status, createdAt: u.createdAt };
      }),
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
      db.collection("users").where("unitId", "==", unitId).where("role", "==", "nasabah").where("statusAkun", "==", "aktif").get(),
      db.collection("transaksi_setor").where("unitId", "==", unitId).where("petugasId", "==", sessionUser.uid).get(),
    ]);
    const nasabahUsers = usersSnap.docs.map((d) => sanitizeUser({ ...(d.data() as UserAccount), uid: d.id }));
    const state: BankSampahState = {
      currentUserId: sessionUser.uid,
      currentUnit,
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

  // Bendahara unit (dan data lintas unit khusus jika isInduk === true)
  const [usersSnap, depSnap, wdSnap, adjSnap, cashSnap, saleSnap, collectorSnap, logSnap] = await Promise.all([
    db.collection("users").where("unitId", "==", unitId).get(),
    db.collection("transaksi_setor").where("unitId", "==", unitId).get(),
    db.collection("tarik_tunai").where("unitId", "==", unitId).get(),
    db.collection("jurnal_penyesuaian").where("unitId", "==", unitId).get(),
    db.collection("buku_kas").where("unitId", "==", unitId).get(),
    db.collection("jual_pengepul").where("unitId", "==", unitId).get(),
    db.collection("pengepul").where("unitId", "==", unitId).get(),
    db.collection("audit_logs").where("unitId", "==", unitId).get(),
  ]);

  let units: UnitInfo[] | undefined;
  let allDepositsForInduk: DepositTransaction[] | undefined;
  let allUsersForInduk: BankSampahState["allUsersForInduk"];

  if (sessionUser.isInduk) {
    const [allUnitsSnap, allDepSnap, allUsersSnap] = await Promise.all([
      db.collection("units").get(),
      db.collection("transaksi_setor").get(),
      db.collection("users").get(),
    ]);
    units = allUnitsSnap.docs
      .map((d) => ({ ...(d.data() as UnitInfo), id: d.id }))
      .sort((a, b) => a.unitCode.localeCompare(b.unitCode));
    allDepositsForInduk = allDepSnap.docs.map((d) => ({ ...(d.data() as DepositTransaction), id: d.id }));
    allUsersForInduk = allUsersSnap.docs.map((d) => {
      const u = d.data() as UserAccount;
      return {
        uid: d.id,
        unitId: u.unitId,
        role: u.role,
        statusAkun: u.statusAkun,
        nama: u.nama,
        username: u.username,
        noHp: u.noHp,
      };
    });
  }

  const state: BankSampahState = {
    currentUserId: sessionUser.uid,
    currentUnit,
    units,
    allDepositsForInduk,
    allUsersForInduk,
    users: usersSnap.docs.map((d) => sanitizeUser({ ...(d.data() as UserAccount), uid: d.id })),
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
    cashEntries: cashSnap.docs
      .map((d) => ({ ...(d.data() as CashEntry), id: d.id }))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    collectorSales: saleSnap.docs
      .map((d) => ({ ...(d.data() as CollectorSale), id: d.id }))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    collectors: collectorSnap.docs
      .map((d) => ({ ...(d.data() as CollectorProfile), id: d.id }))
      .sort((a, b) => a.nama.localeCompare(b.nama)),
    auditLogs: logSnap.docs
      .map((d) => ({ ...(d.data() as AuditLogEntry), id: d.id }))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 300),
  };
  return jsonNoStore({ ok: true, state });
}
