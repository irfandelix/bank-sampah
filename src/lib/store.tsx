"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { generateAccountNumber, nextAccountSequence } from "./account-number";
import { APP_CONFIG } from "./config";
import { calculateDepositTotals, getFridayOfWeek, toISODate } from "./pricing";
import { INITIAL_STATE } from "./seed";
import type {
  AccountStatus,
  BankSampahState,
  CashEntry,
  DepositTransaction,
  NasabahType,
  Role,
  UserAccount,
} from "./types";

const STORAGE_KEY = "bank-sampah-dlh-prototype-v1";

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

interface ActionResult {
  ok: boolean;
  message: string;
  tempPassword?: string;
  accountNumber?: string;
}

interface StoreContextValue {
  state: BankSampahState;
  hydrated: boolean;
  currentUser: UserAccount | null;
  sessionMessage: string | null;
  clearSessionMessage: () => void;
  login: (identifier: string, password: string, mode: "nasabah" | "pengurus") => ActionResult;
  logout: () => void;
  changePassword: (newPassword: string) => ActionResult;
  createAccount: (input: {
    nama: string;
    role: Role;
    tipeNasabah?: NasabahType;
    username?: string;
    noHp?: string;
  }) => ActionResult;
  updateAccountStatus: (uid: string, status: AccountStatus, alasan: string) => ActionResult;
  resetUserPassword: (uid: string) => ActionResult;
  importNasabahBatch: (
    rows: { nama: string; tipeNasabah?: NasabahType; noHp?: string }[],
  ) => ActionResult & { created: { nama: string; noRekening: string; tempPassword: string; tipeNasabah: NasabahType; noHp?: string }[] };
  updateCategoryPrice: (sampahId: string, newPrice: number, tanggalISO: string, catatan: string) => ActionResult;
  addCategory: (nama: string, hargaPerKg: number) => ActionResult;
  renameCategory: (sampahId: string, newName: string) => ActionResult;
  deleteCategory: (sampahId: string) => ActionResult;
  createDeposit: (nasabahId: string, items: { sampahId: string; beratGram: number }[]) => ActionResult & { tx?: DepositTransaction };
  requestWithdrawal: (catatan: string) => ActionResult;
  approveWithdrawal: (withdrawalId: string) => ActionResult;
  rejectWithdrawal: (withdrawalId: string, alasan: string) => ActionResult;
  directWithdrawal: (nasabahId: string, catatan: string) => ActionResult;
  createAdjustment: (nasabahId: string, selisihRupiah: number, alasan: string, referensiTxId?: string) => ActionResult;
  addCashEntry: (tipe: CashEntry["tipe"], nominal: number, keterangan: string) => ActionResult;
  addCollectorSale: (pengepul: string, totalBeratGram: number, totalNilaiJual: number, keterangan: string) => ActionResult;
  resetDemoData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<BankSampahState>(INITIAL_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);

  const clearSessionMessage = () => setSessionMessage(null);

  const getIdleLimitMs = (role: Role) =>
    (role === "nasabah" ? APP_CONFIG.session.nasabahIdleMinutes : APP_CONFIG.session.staffIdleMinutes) * 60 * 1000;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as BankSampahState;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.categories)) {
          setState(parsed);
        }
      }
    } catch {
      // Abaikan JSON rusak dan gunakan seed awal
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Abaikan jika storage penuh
    }
  }, [state, hydrated]);

  const currentUser = useMemo(
    () => state.users.find((u) => u.uid === state.currentUserId) ?? null,
    [state.users, state.currentUserId],
  );

  // Auto-logout jika sesi melebihi batas waktu idle (pengurus lebih pendek untuk keamanan).
  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const limitMs = getIdleLimitMs(currentUser.role);
    let lastTouch = 0;

    const checkExpiry = () => {
      const last = state.lastActivityAt ?? Date.now();
      if (Date.now() - last > limitMs) {
        setState((prev) => {
          const actor = prev.users.find((u) => u.uid === prev.currentUserId);
          return {
            ...prev,
            currentUserId: null,
            lastActivityAt: undefined,
            auditLogs: actor
              ? appendAudit(prev, actor, "sesi_habis", actor.uid, `Sesi ${actor.nama} berakhir otomatis (idle)`)
              : prev.auditLogs,
          };
        });
        setSessionMessage("Sesi Anda berakhir otomatis karena tidak ada aktivitas. Silakan masuk kembali.");
      }
    };

    const touch = () => {
      const now = Date.now();
      if (now - lastTouch < 30000) return;
      lastTouch = now;
      setState((prev) => (prev.currentUserId ? { ...prev, lastActivityAt: now } : prev));
    };

    checkExpiry();
    const timer = window.setInterval(checkExpiry, 15000);
    const events: (keyof WindowEventMap)[] = ["click", "keydown", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, touch, { passive: true }));

    return () => {
      window.clearInterval(timer);
      events.forEach((ev) => window.removeEventListener(ev, touch));
    };
  }, [hydrated, currentUser, state.lastActivityAt]);

  function appendAudit(
    prev: BankSampahState,
    actor: UserAccount,
    action: string,
    targetId: string,
    summary: string,
  ) {
    return [
      {
        id: newId("log"),
        unitId: APP_CONFIG.unitId,
        actorUid: actor.uid,
        actorRole: actor.role,
        action,
        targetId,
        summary,
        timestamp: new Date().toISOString(),
      },
      ...prev.auditLogs,
    ];
  }

  function addAudit(prev: BankSampahState, action: string, targetId: string, summary: string) {
    const actor = prev.users.find((u) => u.uid === prev.currentUserId);
    if (!actor) return prev.auditLogs;
    return appendAudit(prev, actor, action, targetId, summary);
  }

  const login: StoreContextValue["login"] = (identifier, password, mode) => {
    const norm = identifier.trim().toLowerCase();
    const unifiedError = "Nomor rekening/username atau password salah";
    if (!norm || !password) return { ok: false, message: unifiedError };

    const user = state.users.find((u) => {
      if (mode === "nasabah") {
        return u.role === "nasabah" && u.noRekening?.toLowerCase() === norm;
      }
      return (u.role === "bendahara" || u.role === "petugas") && u.username?.toLowerCase() === norm;
    });

    if (!user || user.passwordDemo !== password || user.statusAkun !== "aktif") {
      return { ok: false, message: unifiedError };
    }

    setSessionMessage(null);
    setState((prev) => ({
      ...prev,
      currentUserId: user.uid,
      lastActivityAt: Date.now(),
      auditLogs: appendAudit(
        prev,
        user,
        "login",
        user.uid,
        `${user.nama} masuk ke sistem (${user.noRekening ?? `@${user.username}`})`,
      ),
    }));
    return { ok: true, message: "Login berhasil" };
  };

  const logout = () => {
    setSessionMessage(null);
    setState((prev) => {
      const actor = prev.users.find((u) => u.uid === prev.currentUserId);
      return {
        ...prev,
        currentUserId: null,
        lastActivityAt: undefined,
        auditLogs: actor
          ? appendAudit(prev, actor, "logout", actor.uid, `${actor.nama} keluar dari sistem`)
          : prev.auditLogs,
      };
    });
  };

  const changePassword: StoreContextValue["changePassword"] = (newPassword) => {
    if (!currentUser) return { ok: false, message: "Sesi tidak ditemukan" };
    if (newPassword.trim().length < 6) {
      return { ok: false, message: "Password baru minimal 6 karakter" };
    }
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.uid === currentUser.uid
          ? { ...u, passwordDemo: newPassword.trim(), mustChangePassword: false }
          : u,
      ),
      auditLogs: addAudit(prev, "ganti_password", currentUser.uid, `${currentUser.nama} memperbarui password`),
    }));
    return { ok: true, message: "Password berhasil diperbarui" };
  };

  const createAccount: StoreContextValue["createAccount"] = ({ nama, role, tipeNasabah, username, noHp }) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat membuat akun" };
    }
    const cleanName = nama.trim();
    if (!cleanName) return { ok: false, message: "Nama wajib diisi" };

    const tempPassword = String(Math.floor(100000 + Math.random() * 900000));
    const now = new Date().toISOString();
    const year = new Date().getFullYear();

    if (role === "nasabah") {
      const seq = nextAccountSequence(
        state.users.map((u) => u.noRekening),
        year,
      );
      const noRekening = generateAccountNumber(year, seq);
      const uid = newId("u");
      const newUser: UserAccount = {
        uid,
        unitId: APP_CONFIG.unitId,
        nama: cleanName,
        role: "nasabah",
        tipeNasabah: tipeNasabah ?? "perorangan",
        noRekening,
        noHp: noHp?.trim() || undefined,
        passwordDemo: tempPassword,
        saldo: 0,
        statusAkun: "aktif",
        mustChangePassword: true,
        createdAt: now,
        statusUpdatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        auditLogs: addAudit(prev, "create_user", uid, `Akun nasabah baru ${cleanName} (${noRekening})`),
      }));
      return { ok: true, message: "Akun nasabah dibuat", tempPassword, accountNumber: noRekening };
    }

    const cleanUsername = (username ?? "").trim().toLowerCase();
    if (!cleanUsername) return { ok: false, message: "Username wajib diisi untuk petugas/bendahara" };
    if (state.users.some((u) => u.username?.toLowerCase() === cleanUsername)) {
      return { ok: false, message: "Username sudah digunakan" };
    }
    const uid = newId("u");
    const newStaff: UserAccount = {
      uid,
      unitId: APP_CONFIG.unitId,
      nama: cleanName,
      role,
      username: cleanUsername,
      noHp: noHp?.trim() || undefined,
      passwordDemo: tempPassword,
      saldo: 0,
      statusAkun: "aktif",
      mustChangePassword: true,
      createdAt: now,
      statusUpdatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newStaff],
      auditLogs: addAudit(prev, "create_user", uid, `Akun ${role} baru ${cleanName} (@${cleanUsername})`),
    }));
    return { ok: true, message: `Akun ${role} dibuat`, tempPassword, accountNumber: cleanUsername };
  };

  const updateAccountStatus: StoreContextValue["updateAccountStatus"] = (uid, status, alasan) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Akses ditolak" };
    }
    const target = state.users.find((u) => u.uid === uid);
    if (!target) return { ok: false, message: "Akun tidak ditemukan" };
    if (uid === currentUser.uid && status !== "aktif") {
      return { ok: false, message: "Tidak dapat menonaktifkan akun bendahara yang sedang dipakai" };
    }
    if (status !== "aktif" && !alasan.trim()) {
      return { ok: false, message: "Alasan wajib diisi untuk status nonaktif/arsip" };
    }
    if (status === "arsip" && target.saldo > 0) {
      return { ok: false, message: "Saldo harus Rp 0 sebelum diarsipkan. Ubah ke nonaktif atau selesaikan tarik tunai dulu." };
    }

    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.uid === uid ? { ...u, statusAkun: status, statusAlasan: alasan.trim(), statusUpdatedAt: now } : u,
      ),
      auditLogs: addAudit(
        prev,
        "update_status_akun",
        uid,
        `${target.nama}: status ${target.statusAkun} -> ${status} (${alasan.trim() || "diaktifkan"})`,
      ),
    }));
    return { ok: true, message: `Status ${target.nama} diubah ke ${status}` };
  };

  const resetUserPassword: StoreContextValue["resetUserPassword"] = (uid) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat mereset password" };
    }
    const target = state.users.find((u) => u.uid === uid);
    if (!target) return { ok: false, message: "Akun tidak ditemukan" };
    const tempPassword = String(Math.floor(100000 + Math.random() * 900000));

    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.uid === uid ? { ...u, passwordDemo: tempPassword, mustChangePassword: true } : u,
      ),
      auditLogs: addAudit(prev, "reset_password", uid, `Reset password untuk ${target.nama}`),
    }));
    return {
      ok: true,
      message: `Password sementara baru dibuat untuk ${target.nama}`,
      tempPassword,
      accountNumber: target.noRekening ?? target.username ?? target.uid,
    };
  };

  const importNasabahBatch: StoreContextValue["importNasabahBatch"] = (rows) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat mengimpor nasabah", created: [] };
    }
    const year = new Date().getFullYear();
    const now = new Date().toISOString();
    let seq = nextAccountSequence(
      state.users.map((u) => u.noRekening),
      year,
    );
    const existingNames = new Set(state.users.filter((u) => u.role === "nasabah").map((u) => u.nama.toLowerCase()));
    const newUsers: UserAccount[] = [];
    const created: { nama: string; noRekening: string; tempPassword: string; tipeNasabah: NasabahType; noHp?: string }[] = [];

    for (const raw of rows) {
      const cleanName = raw.nama.trim();
      if (!cleanName || existingNames.has(cleanName.toLowerCase())) continue;
      existingNames.add(cleanName.toLowerCase());
      const noRekening = generateAccountNumber(year, seq++);
      const tempPassword = String(Math.floor(100000 + Math.random() * 900000));
      const tipeNasabah: NasabahType = raw.tipeNasabah === "unit" ? "unit" : "perorangan";
      const cleanPhone = raw.noHp?.trim() || undefined;
      newUsers.push({
        uid: newId("u"),
        unitId: APP_CONFIG.unitId,
        nama: cleanName,
        role: "nasabah",
        tipeNasabah,
        noRekening,
        noHp: cleanPhone,
        passwordDemo: tempPassword,
        saldo: 0,
        statusAkun: "aktif",
        mustChangePassword: true,
        createdAt: now,
        statusUpdatedAt: now,
      });
      created.push({ nama: cleanName, noRekening, tempPassword, tipeNasabah, noHp: cleanPhone });
    }

    if (newUsers.length === 0) {
      return { ok: false, message: "Tidak ada data nasabah baru yang valid untuk diimpor (cek duplikat / format).", created: [] };
    }

    setState((prev) => ({
      ...prev,
      users: [...prev.users, ...newUsers],
      auditLogs: addAudit(prev, "import_nasabah", "batch-csv", `Import massal CSV: ${newUsers.length} akun nasabah baru`),
    }));
    return { ok: true, message: `${newUsers.length} nasabah berhasil diimpor.`, created };
  };

  const updateCategoryPrice: StoreContextValue["updateCategoryPrice"] = (sampahId, newPrice, tanggalISO, catatan) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat memperbarui harga" };
    }
    if (!Number.isInteger(newPrice) || newPrice <= 0) {
      return { ok: false, message: "Harga harus bilangan bulat positif (Rupiah)" };
    }
    const cat = state.categories.find((c) => c.id === sampahId);
    if (!cat) return { ok: false, message: "Kategori sampah tidak ditemukan" };

    const updateDate = tanggalISO ? new Date(`${tanggalISO}T09:00:00+07:00`) : new Date();
    const fridayISO = toISODate(getFridayOfWeek(updateDate));
    const entryId = newId("ph");

    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === sampahId ? { ...c, hargaPerKg: newPrice, updatedAt: updateDate.toISOString() } : c,
      ),
      priceHistory: [
        ...prev.priceHistory,
        {
          id: entryId,
          unitId: APP_CONFIG.unitId,
          sampahId,
          hargaPerKg: newPrice,
          berlakuMulai: updateDate.toISOString(),
          tanggalAcuanJumat: fridayISO,
          diubahOleh: currentUser.uid,
          catatan: catatan.trim() || "Pembaruan harga mingguan",
        },
      ],
      auditLogs: addAudit(
        prev,
        "update_harga",
        sampahId,
        `${cat.nama}: Rp ${cat.hargaPerKg} -> Rp ${newPrice}/kg (acuan Jumat ${fridayISO})`,
      ),
    }));

    return { ok: true, message: `Harga ${cat.nama} diperbarui menjadi Rp ${newPrice.toLocaleString("id-ID")}/kg` };
  };

  const addCategory: StoreContextValue["addCategory"] = (nama, hargaPerKg) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat menambah kategori" };
    }
    const cleanName = nama.trim();
    if (!cleanName) return { ok: false, message: "Nama kategori wajib diisi" };
    if (!Number.isInteger(hargaPerKg) || hargaPerKg <= 0) {
      return { ok: false, message: "Harga awal harus bilangan bulat positif (Rupiah)" };
    }
    if (state.categories.some((c) => c.nama.toLowerCase() === cleanName.toLowerCase())) {
      return { ok: false, message: "Nama kategori sudah ada" };
    }
    const slugBase = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "kategori";
    const id = state.categories.some((c) => c.id === slugBase) ? `${slugBase}-${Date.now().toString(36)}` : slugBase;
    const now = new Date();
    const fridayISO = toISODate(getFridayOfWeek(now));

    setState((prev) => ({
      ...prev,
      categories: [
        ...prev.categories,
        { id, unitId: APP_CONFIG.unitId, nama: cleanName, satuan: "kg", hargaPerKg, updatedAt: now.toISOString() },
      ],
      priceHistory: [
        ...prev.priceHistory,
        {
          id: newId("ph"),
          unitId: APP_CONFIG.unitId,
          sampahId: id,
          hargaPerKg,
          berlakuMulai: now.toISOString(),
          tanggalAcuanJumat: fridayISO,
          diubahOleh: currentUser.uid,
          catatan: "Kategori baru",
        },
      ],
      auditLogs: addAudit(prev, "tambah_kategori", id, `Kategori baru: ${cleanName} (${hargaPerKg}/kg)`),
    }));
    return { ok: true, message: `Kategori "${cleanName}" berhasil ditambahkan` };
  };

  const renameCategory: StoreContextValue["renameCategory"] = (sampahId, newName) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat mengubah kategori" };
    }
    const cleanName = newName.trim();
    if (!cleanName) return { ok: false, message: "Nama kategori tidak boleh kosong" };
    const cat = state.categories.find((c) => c.id === sampahId);
    if (!cat) return { ok: false, message: "Kategori tidak ditemukan" };
    if (cat.nama === cleanName) return { ok: true, message: "Tidak ada perubahan nama" };
    if (state.categories.some((c) => c.id !== sampahId && c.nama.toLowerCase() === cleanName.toLowerCase())) {
      return { ok: false, message: "Nama kategori sudah dipakai" };
    }

    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === sampahId ? { ...c, nama: cleanName, updatedAt: new Date().toISOString() } : c,
      ),
      auditLogs: addAudit(prev, "ubah_kategori", sampahId, `Ubah nama kategori: "${cat.nama}" menjadi "${cleanName}"`),
    }));
    return { ok: true, message: `Kategori diubah menjadi "${cleanName}"` };
  };

  const deleteCategory: StoreContextValue["deleteCategory"] = (sampahId) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat menghapus kategori" };
    }
    const cat = state.categories.find((c) => c.id === sampahId);
    if (!cat) return { ok: false, message: "Kategori tidak ditemukan" };
    const used = state.deposits.some((d) => d.items.some((i) => i.sampahId === sampahId));
    if (used) {
      return { ok: false, message: `Kategori "${cat.nama}" sudah dipakai di riwayat transaksi sehingga tidak bisa dihapus` };
    }

    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== sampahId),
      auditLogs: addAudit(prev, "hapus_kategori", sampahId, `Hapus kategori belum terpakai: "${cat.nama}"`),
    }));
    return { ok: true, message: `Kategori "${cat.nama}" berhasil dihapus` };
  };

  const createDeposit: StoreContextValue["createDeposit"] = (nasabahId, draftItems) => {
    if (!currentUser || (currentUser.role !== "petugas" && currentUser.role !== "bendahara")) {
      return { ok: false, message: "Akses ditolak" };
    }
    const nasabah = state.users.find((u) => u.uid === nasabahId && u.role === "nasabah");
    if (!nasabah) return { ok: false, message: "Nasabah tidak ditemukan" };
    if (nasabah.statusAkun !== "aktif") {
      return { ok: false, message: "Setoran ditolak: akun nasabah tidak berstatus aktif" };
    }

    const calc = calculateDepositTotals(draftItems, state.categories, APP_CONFIG.nasabahSharePercent);
    if (calc.items.length === 0 || calc.totalKotor <= 0) {
      return { ok: false, message: "Tambahkan minimal 1 item sampah dengan berat > 0 kg" };
    }

    const now = new Date().toISOString();
    const tx: DepositTransaction = {
      id: newId("tx"),
      unitId: APP_CONFIG.unitId,
      nasabahId,
      petugasId: currentUser.uid,
      tanggal: now,
      items: calc.items,
      totalKotor: calc.totalKotor,
      nasabahSharePercent: APP_CONFIG.nasabahSharePercent,
      pengelolaSharePercent: APP_CONFIG.pengelolaSharePercent,
      bagianNasabah: calc.bagianNasabah,
      bagianPengelola: calc.bagianPengelola,
    };

    setState((prev) => ({
      ...prev,
      deposits: [tx, ...prev.deposits],
      users: prev.users.map((u) =>
        u.uid === nasabahId ? { ...u, saldo: u.saldo + tx.bagianNasabah } : u,
      ),
      cashEntries: [
        {
          id: newId("kas"),
          unitId: APP_CONFIG.unitId,
          tipe: "masuk_20",
          nominal: tx.bagianPengelola,
          keterangan: `Bagi hasil 20% setoran ${nasabah.nama}`,
          tanggal: now,
          dibuatOleh: currentUser.uid,
          referensiId: tx.id,
        },
        ...prev.cashEntries,
      ],
      auditLogs: addAudit(
        prev,
        "create_setor",
        tx.id,
        `Setoran ${nasabah.nama}: kotor Rp ${tx.totalKotor}, nasabah 80% Rp ${tx.bagianNasabah}, pengelola 20% Rp ${tx.bagianPengelola}`,
      ),
    }));

    return { ok: true, message: "Setoran tersimpan dan terkunci", tx };
  };

  const requestWithdrawal: StoreContextValue["requestWithdrawal"] = (catatan) => {
    if (!currentUser || currentUser.role !== "nasabah") {
      return { ok: false, message: "Hanya nasabah yang dapat mengajukan penarikan dari menu ini" };
    }
    if (currentUser.saldo <= 0) {
      return { ok: false, message: "Saldo Anda Rp 0, belum dapat mengajukan tarik tunai" };
    }
    const alreadyPending = state.withdrawals.some(
      (w) => w.nasabahId === currentUser.uid && w.status === "menunggu",
    );
    if (alreadyPending) {
      return { ok: false, message: "Masih ada pengajuan tarik tunai yang menunggu persetujuan bendahara" };
    }

    const wdId = newId("wd");
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      withdrawals: [
        {
          id: wdId,
          unitId: APP_CONFIG.unitId,
          nasabahId: currentUser.uid,
          nominal: currentUser.saldo,
          status: "menunggu",
          sumber: "nasabah",
          catatan: catatan.trim() || "Pengajuan tarik tunai penuh (saldo menjadi Rp 0)",
          diajukanPada: now,
        },
        ...prev.withdrawals,
      ],
      auditLogs: addAudit(
        prev,
        "ajukan_tarik_tunai",
        wdId,
        `${currentUser.nama} mengajukan tarik tunai penuh Rp ${currentUser.saldo}`,
      ),
    }));
    return { ok: true, message: "Pengajuan terkirim ke bendahara. Saldo akan menjadi Rp 0 setelah disetujui." };
  };

  const approveWithdrawal: StoreContextValue["approveWithdrawal"] = (withdrawalId) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat menyetujui tarik tunai" };
    }
    const wd = state.withdrawals.find((w) => w.id === withdrawalId);
    if (!wd || wd.status !== "menunggu") return { ok: false, message: "Pengajuan tidak valid atau sudah diproses" };
    const nasabah = state.users.find((u) => u.uid === wd.nasabahId);
    if (!nasabah) return { ok: false, message: "Nasabah tidak ditemukan" };

    const amountSettled = nasabah.saldo; // Pastikan saldo tepat menjadi 0
    const now = new Date().toISOString();

    setState((prev) => ({
      ...prev,
      withdrawals: prev.withdrawals.map((w) =>
        w.id === withdrawalId
          ? { ...w, nominal: amountSettled, status: "disetujui", diprosesOleh: currentUser.uid, diprosesPada: now }
          : w,
      ),
      users: prev.users.map((u) => (u.uid === nasabah.uid ? { ...u, saldo: 0 } : u)),
      auditLogs: addAudit(
        prev,
        "setujui_tarik_tunai",
        withdrawalId,
        `Tarik tunai penuh ${nasabah.nama} disetujui: Rp ${amountSettled} (saldo menjadi Rp 0)`,
      ),
    }));
    return { ok: true, message: `Tarik tunai ${nasabah.nama} disetujui. Saldo sekarang Rp 0.` };
  };

  const rejectWithdrawal: StoreContextValue["rejectWithdrawal"] = (withdrawalId, alasan) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Akses ditolak" };
    }
    const wd = state.withdrawals.find((w) => w.id === withdrawalId);
    if (!wd || wd.status !== "menunggu") return { ok: false, message: "Pengajuan tidak valid" };
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      withdrawals: prev.withdrawals.map((w) =>
        w.id === withdrawalId
          ? {
              ...w,
              status: "ditolak",
              catatan: alasan.trim() ? `${w.catatan} | Ditolak: ${alasan.trim()}` : w.catatan,
              diprosesOleh: currentUser.uid,
              diprosesPada: now,
            }
          : w,
      ),
      auditLogs: addAudit(prev, "tolak_tarik_tunai", withdrawalId, `Pengajuan tarik tunai ditolak: ${alasan.trim() || "-"}`),
    }));
    return { ok: true, message: "Pengajuan ditolak" };
  };

  const directWithdrawal: StoreContextValue["directWithdrawal"] = (nasabahId, catatan) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat memproses tarik tunai" };
    }
    const nasabah = state.users.find((u) => u.uid === nasabahId && u.role === "nasabah");
    if (!nasabah) return { ok: false, message: "Nasabah tidak ditemukan" };
    if (nasabah.saldo <= 0) return { ok: false, message: "Saldo nasabah sudah Rp 0" };

    const wdId = newId("wd");
    const now = new Date().toISOString();
    const amountSettled = nasabah.saldo;

    setState((prev) => ({
      ...prev,
      withdrawals: [
        {
          id: wdId,
          unitId: APP_CONFIG.unitId,
          nasabahId,
          nominal: amountSettled,
          status: "disetujui",
          sumber: "bendahara",
          catatan: catatan.trim() || "Tarik tunai langsung (lapor ke bendahara)",
          diajukanPada: now,
          diprosesOleh: currentUser.uid,
          diprosesPada: now,
        },
        ...prev.withdrawals.map((w) =>
          w.nasabahId === nasabahId && w.status === "menunggu"
            ? { ...w, status: "disetujui" as const, diprosesOleh: currentUser.uid, diprosesPada: now }
            : w,
        ),
      ],
      users: prev.users.map((u) => (u.uid === nasabahId ? { ...u, saldo: 0 } : u)),
      auditLogs: addAudit(
        prev,
        "tarik_tunai_langsung",
        wdId,
        `Tarik tunai langsung ${nasabah.nama}: Rp ${amountSettled} (saldo menjadi Rp 0)`,
      ),
    }));
    return { ok: true, message: `Tarik tunai ${nasabah.nama} dicatat. Saldo menjadi Rp 0.` };
  };

  const createAdjustment: StoreContextValue["createAdjustment"] = (nasabahId, selisihRupiah, alasan, referensiTxId) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Hanya bendahara yang dapat membuat jurnal koreksi" };
    }
    if (!Number.isInteger(selisihRupiah) || selisihRupiah === 0) {
      return { ok: false, message: "Nominal koreksi harus bilangan bulat tidak nol" };
    }
    if (!alasan.trim()) return { ok: false, message: "Alasan koreksi wajib diisi" };
    const nasabah = state.users.find((u) => u.uid === nasabahId && u.role === "nasabah");
    if (!nasabah) return { ok: false, message: "Nasabah tidak ditemukan" };

    const jId = newId("jrn");
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      adjustments: [
        {
          id: jId,
          unitId: APP_CONFIG.unitId,
          nasabahId,
          referensiTxId: referensiTxId || undefined,
          selisihRupiah,
          alasan: alasan.trim(),
          dibuatOleh: currentUser.uid,
          tanggal: now,
        },
        ...prev.adjustments,
      ],
      users: prev.users.map((u) =>
        u.uid === nasabahId ? { ...u, saldo: Math.max(0, u.saldo + selisihRupiah) } : u,
      ),
      auditLogs: addAudit(
        prev,
        "jurnal_koreksi",
        jId,
        `Koreksi saldo ${nasabah.nama}: ${selisihRupiah > 0 ? "+" : ""}${selisihRupiah} (${alasan.trim()})`,
      ),
    }));
    return { ok: true, message: "Jurnal penyesuaian tersimpan" };
  };

  const addCashEntry: StoreContextValue["addCashEntry"] = (tipe, nominal, keterangan) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Akses ditolak" };
    }
    if (!Number.isInteger(nominal) || nominal <= 0) {
      return { ok: false, message: "Nominal harus bilangan bulat positif" };
    }
    if (!keterangan.trim()) return { ok: false, message: "Keterangan wajib diisi" };

    const kId = newId("kas");
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      cashEntries: [
        {
          id: kId,
          unitId: APP_CONFIG.unitId,
          tipe,
          nominal,
          keterangan: keterangan.trim(),
          tanggal: now,
          dibuatOleh: currentUser.uid,
        },
        ...prev.cashEntries,
      ],
      auditLogs: addAudit(prev, "catat_kas", kId, `${tipe}: Rp ${nominal} (${keterangan.trim()})`),
    }));
    return { ok: true, message: "Catatan kas pengelola disimpan" };
  };

  const addCollectorSale: StoreContextValue["addCollectorSale"] = (
    pengepul,
    totalBeratGram,
    totalNilaiJual,
    keterangan,
  ) => {
    if (!currentUser || currentUser.role !== "bendahara") {
      return { ok: false, message: "Akses ditolak" };
    }
    if (!pengepul.trim() || totalBeratGram <= 0 || totalNilaiJual <= 0) {
      return { ok: false, message: "Nama pengepul, berat, dan nilai jual wajib diisi dengan benar" };
    }
    const jId = newId("jual");
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      collectorSales: [
        {
          id: jId,
          unitId: APP_CONFIG.unitId,
          tanggal: now,
          pengepul: pengepul.trim(),
          totalBeratGram,
          totalNilaiJual,
          keterangan: keterangan.trim(),
          dibuatOleh: currentUser.uid,
        },
        ...prev.collectorSales,
      ],
      auditLogs: addAudit(prev, "jual_pengepul", jId, `Penjualan ke ${pengepul.trim()}: Rp ${totalNilaiJual}`),
    }));
    return { ok: true, message: "Penjualan ke pengepul dicatat" };
  };

  const resetDemoData = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
  };

  const value: StoreContextValue = {
    state,
    hydrated,
    currentUser,
    sessionMessage,
    clearSessionMessage,
    login,
    logout,
    changePassword,
    createAccount,
    updateAccountStatus,
    resetUserPassword,
    importNasabahBatch,
    updateCategoryPrice,
    addCategory,
    renameCategory,
    deleteCategory,
    createDeposit,
    requestWithdrawal,
    approveWithdrawal,
    rejectWithdrawal,
    directWithdrawal,
    createAdjustment,
    addCashEntry,
    addCollectorSale,
    resetDemoData,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore harus dipanggil di dalam StoreProvider");
  return ctx;
}
