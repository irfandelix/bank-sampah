"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { formatUnitCode, generateAccountNumber, nextAccountSequence } from "./account-number";
import { APP_CONFIG } from "./config";
import { buildMergeKey } from "./excel-nasabah";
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

const EMPTY_STATE: BankSampahState = {
  currentUserId: null,
  users: [],
  categories: [],
  priceHistory: [],
  deposits: [],
  withdrawals: [],
  adjustments: [],
  cashEntries: [],
  collectorSales: [],
  auditLogs: [],
};

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  tempPassword?: string;
  accountNumber?: string;
  user?: UserAccount;
}

type CreatedNasabah = {
  nama: string;
  noRekening: string;
  tempPassword: string;
  unitDaftar: string;
  noHp?: string;
};

interface StoreContextValue {
  state: BankSampahState;
  hydrated: boolean;
  isLiveFirebase: boolean;
  currentUser: UserAccount | null;
  sessionMessage: string | null;
  clearSessionMessage: () => void;
  refreshState: () => Promise<void>;
  login: (identifier: string, password: string, mode: "nasabah" | "pengurus") => Promise<ActionResult>;
  logout: () => Promise<void>;
  changePassword: (newPassword: string) => Promise<ActionResult>;
  createUnit: (input: {
    namaUnit: string;
    alamat?: string;
    adminNama: string;
    adminUsername: string;
    adminNoHp?: string;
  }) => Promise<ActionResult>;
  toggleUnitStatus: (unitId: string, status: "aktif" | "nonaktif") => Promise<ActionResult>;
  resetUnitAdminPassword: (unitId: string) => Promise<ActionResult>;
  updateUnitLogo: (unitId: string, logoUrl: string) => Promise<ActionResult>;
  updateUnitLocation: (unitId: string, lat: number, lng: number) => Promise<ActionResult>;
  createAccount: (input: {
    nama: string;
    role: Role;
    tipeNasabah?: NasabahType;
    username?: string;
    noHp?: string;
  }) => Promise<ActionResult>;
  updateAccountStatus: (uid: string, status: AccountStatus, alasan: string) => Promise<ActionResult>;
  resetUserPassword: (uid: string) => Promise<ActionResult>;
  importNasabahBatch: (
    rows: { nama: string; noHp?: string; unitDaftar?: string }[],
  ) => Promise<ActionResult & { created: CreatedNasabah[]; merged?: number }>;
  updateCategoryPrice: (sampahId: string, newPrice: number, tanggalISO: string, catatan: string) => Promise<ActionResult>;
  addCategory: (nama: string, hargaPerKg: number) => Promise<ActionResult>;
  renameCategory: (sampahId: string, newName: string) => Promise<ActionResult>;
  deleteCategory: (sampahId: string) => Promise<ActionResult>;
  createDeposit: (
    nasabahId: string,
    items: { sampahId: string; beratGram: number }[],
  ) => Promise<ActionResult & { tx?: DepositTransaction }>;
  requestWithdrawal: (catatan: string) => Promise<ActionResult>;
  approveWithdrawal: (withdrawalId: string, confirmPassword?: string) => Promise<ActionResult>;
  rejectWithdrawal: (withdrawalId: string, alasan: string) => Promise<ActionResult>;
  directWithdrawal: (nasabahId: string, catatan: string, confirmPassword?: string) => Promise<ActionResult>;
  createAdjustment: (
    nasabahId: string,
    selisihRupiah: number,
    alasan: string,
    referensiTxId?: string,
  ) => Promise<ActionResult>;
  addCashEntry: (tipe: CashEntry["tipe"], nominal: number, keterangan: string) => Promise<ActionResult>;
  addCollectorSale: (
    pengepul: string,
    totalBeratGram: number,
    totalNilaiJual: number,
    keterangan: string,
  ) => Promise<ActionResult>;
  saveCollector: (input: {
    id?: string;
    nama: string;
    alamat: string;
    noHp?: string;
    catatan?: string;
    hargaSampah: Record<string, number>;
  }) => Promise<ActionResult>;
  deleteCollector: (id: string) => Promise<ActionResult>;
  resetDemoData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<BankSampahState>(EMPTY_STATE);
  const [isLiveFirebase, setIsLiveFirebase] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);

  const clearSessionMessage = () => setSessionMessage(null);

  const getIdleLimitMs = (role: Role) =>
    (role === "nasabah" ? APP_CONFIG.session.nasabahIdleMinutes : APP_CONFIG.session.staffIdleMinutes) * 60 * 1000;

  async function refreshStateFromServer(): Promise<boolean> {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.status === 401) {
        setState(EMPTY_STATE);
        return false;
      }
      if (!res.ok) return false;
      const data = (await res.json()) as { ok: boolean; state?: BankSampahState };
      if (data.ok && data.state) {
        setState({ ...data.state, lastActivityAt: Date.now() });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const healthRes = await fetch("/api/health", { cache: "no-store" });
        const health = healthRes.ok ? ((await healthRes.json()) as { mode?: string }) : null;
        if (health?.mode === "firebase-admin-ready") {
          if (!active) return;
          setIsLiveFirebase(true);
          await refreshStateFromServer();
          return;
        }
      } catch {
        // Jatuh ke mode prototype lokal
      }

      if (!active) return;
      setIsLiveFirebase(false);
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as BankSampahState;
          if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.categories)) {
            setState(parsed);
            return;
          }
        }
        setState(INITIAL_STATE);
      } catch {
        setState(INITIAL_STATE);
      }
    })().finally(() => {
      if (active) setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated || isLiveFirebase) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Abaikan jika storage penuh
    }
  }, [state, hydrated, isLiveFirebase]);

  const currentUser = useMemo(
    () => state.users.find((u) => u.uid === state.currentUserId) ?? null,
    [state.users, state.currentUserId],
  );

  useEffect(() => {
    if (!hydrated || !currentUser) return;
    const limitMs = getIdleLimitMs(currentUser.role);
    let lastTouch = 0;

    const checkExpiry = () => {
      const last = state.lastActivityAt ?? Date.now();
      if (Date.now() - last > limitMs) {
        if (isLiveFirebase) {
          void fetch("/api/auth/logout", { method: "POST" });
          setState(EMPTY_STATE);
        } else {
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
        }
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
  }, [hydrated, currentUser, state.lastActivityAt, isLiveFirebase]);

  async function postAction<T extends ActionResult>(action: string, payload: Record<string, unknown>): Promise<T> {
    const res = await fetch("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, payload }),
    });
    const data = (await res.json()) as T;
    if (res.status === 401) {
      setState(EMPTY_STATE);
      setSessionMessage("Sesi Anda berakhir. Silakan masuk kembali.");
    } else if (data.ok) {
      await refreshStateFromServer();
    }
    return data;
  }

  function appendAudit(prev: BankSampahState, actor: UserAccount, action: string, targetId: string, summary: string) {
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

  const refreshState = async () => {
    if (isLiveFirebase) await refreshStateFromServer();
  };

  const login: StoreContextValue["login"] = async (identifier, password, mode) => {
    if (isLiveFirebase) {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, mode }),
      });
      const text = await res.text();
      let data: ActionResult;
      try {
        data = JSON.parse(text) as ActionResult;
      } catch {
        return { ok: false, message: `Server error (${res.status}). Periksa env Firebase di Vercel.` };
      }
      if (!res.ok || !data.ok) return { ok: false, message: data.message || "Login gagal" };
      setSessionMessage(null);
      await refreshStateFromServer();
      return data;
    }

    const norm = identifier.trim().toLowerCase();
    const unifiedError = "Nomor rekening/username atau password salah";
    if (!norm || !password) return { ok: false, message: unifiedError };
    const user = state.users.find((u) =>
      mode === "nasabah"
        ? u.role === "nasabah" && u.noRekening?.toLowerCase() === norm
        : (u.role === "bendahara" || u.role === "petugas") && u.username?.toLowerCase() === norm,
    );
    if (!user || user.passwordDemo !== password || user.statusAkun !== "aktif") {
      return { ok: false, message: unifiedError };
    }
    setSessionMessage(null);
    setState((prev) => ({
      ...prev,
      currentUserId: user.uid,
      lastActivityAt: Date.now(),
      auditLogs: appendAudit(prev, user, "login", user.uid, `${user.nama} masuk ke sistem (${user.noRekening ?? `@${user.username}`})`),
    }));
    return { ok: true, message: "Login berhasil", user };
  };

  const logout: StoreContextValue["logout"] = async () => {
    setSessionMessage(null);
    if (isLiveFirebase) {
      const oldToken = typeof window !== "undefined" ? window.localStorage.getItem("bank-sampah-fcm-token") : null;
      if (oldToken) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: oldToken }),
        }).catch(() => {});
        window.localStorage.removeItem("bank-sampah-fcm-token");
      }
      await fetch("/api/auth/logout", { method: "POST" });
      setState(EMPTY_STATE);
      return;
    }
    setState((prev) => {
      const actor = prev.users.find((u) => u.uid === prev.currentUserId);
      return {
        ...prev,
        currentUserId: null,
        lastActivityAt: undefined,
        auditLogs: actor ? appendAudit(prev, actor, "logout", actor.uid, `${actor.nama} keluar dari sistem`) : prev.auditLogs,
      };
    });
  };

  const changePassword: StoreContextValue["changePassword"] = async (newPassword) => {
    if (isLiveFirebase) {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const data = (await res.json()) as ActionResult;
      if (data.ok) await refreshStateFromServer();
      return data;
    }
    if (!currentUser) return { ok: false, message: "Sesi tidak ditemukan" };
    if (newPassword.trim().length < 6) return { ok: false, message: "Password baru minimal 6 karakter" };
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.uid === currentUser.uid ? { ...u, passwordDemo: newPassword.trim(), mustChangePassword: false } : u,
      ),
      auditLogs: addAudit(prev, "ganti_password", currentUser.uid, `${currentUser.nama} memperbarui password`),
    }));
    return { ok: true, message: "Password berhasil diperbarui" };
  };

  const createUnit: StoreContextValue["createUnit"] = async (input) => {
    if (isLiveFirebase) return postAction("create_unit", input);
    if (!currentUser || currentUser.role !== "bendahara" || !currentUser.isInduk) {
      return { ok: false, message: "Hanya Bendahara Pusat DLH yang dapat menambah unit" };
    }
    const namaUnit = input.namaUnit.trim();
    const adminNama = input.adminNama.trim();
    const adminUsername = input.adminUsername.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (!namaUnit || !adminNama || !adminUsername) {
      return { ok: false, message: "Nama unit, nama admin, dan username wajib diisi" };
    }
    const existingUnits = state.units ?? [];
    const nextCode = formatUnitCode(existingUnits.length + 1);
    const newUnitId = namaUnit.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `unit-${nextCode}`;
    const tempPassword = String(Math.floor(100000 + Math.random() * 900000));
    const now = new Date().toISOString();
    const adminUid = newId("u");
    setState((prev) => ({
      ...prev,
      units: [
        ...(prev.units ?? []),
        {
          id: newUnitId,
          unitCode: nextCode,
          nama: namaUnit,
          alamat: input.alamat?.trim() || undefined,
          isInduk: false,
          status: "aktif",
          adminUid,
          adminUsername,
          adminNama,
          adminNoHp: input.adminNoHp?.trim() || undefined,
          createdAt: now,
        },
      ],
      auditLogs: addAudit(prev, "buat_unit", newUnitId, `Unit baru ${namaUnit} (kode ${nextCode}), admin @${adminUsername}`),
    }));
    return { ok: true, message: `Unit "${namaUnit}" dibuat (kode ${nextCode})`, accountNumber: adminUsername, tempPassword };
  };

  const toggleUnitStatus: StoreContextValue["toggleUnitStatus"] = async (unitId, status) => {
    if (isLiveFirebase) return postAction("toggle_unit_status", { unitId, status });
    setState((prev) => ({
      ...prev,
      units: (prev.units ?? []).map((u) => (u.id === unitId ? { ...u, status } : u)),
      auditLogs: addAudit(prev, "ubah_status_unit", unitId, `Status unit ${unitId} menjadi ${status}`),
    }));
    return { ok: true, message: `Status unit diubah ke ${status}` };
  };

  const resetUnitAdminPassword: StoreContextValue["resetUnitAdminPassword"] = async (unitId) => {
    if (isLiveFirebase) return postAction("reset_unit_admin_password", { unitId });
    const tempPassword = String(Math.floor(100000 + Math.random() * 900000));
    const unit = (state.units ?? []).find((u) => u.id === unitId);
    return { ok: true, message: `Password baru dibuat untuk admin ${unit?.nama ?? unitId}`, accountNumber: unit?.adminUsername, tempPassword };
  };

  const updateUnitLogo: StoreContextValue["updateUnitLogo"] = async (unitId, logoUrl) => {
    if (isLiveFirebase) return postAction("update_unit_logo", { unitId, logoUrl });
    setState((prev) => ({
      ...prev,
      currentUnit: prev.currentUnit?.id === unitId ? { ...prev.currentUnit, logoUrl } : prev.currentUnit,
      units: (prev.units ?? []).map((u) => (u.id === unitId ? { ...u, logoUrl } : u)),
      auditLogs: addAudit(prev, "ubah_logo_unit", unitId, logoUrl ? "Logo unit diperbarui" : "Logo unit direset ke default"),
    }));
    return { ok: true, message: logoUrl ? "Logo unit berhasil diperbarui" : "Logo unit dikembalikan ke default" };
  };

  const updateUnitLocation: StoreContextValue["updateUnitLocation"] = async (unitId, lat, lng) => {
    if (isLiveFirebase) return postAction("update_unit_location", { unitId, lat, lng });
    const latFixed = Number(lat.toFixed(6));
    const lngFixed = Number(lng.toFixed(6));
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      currentUnit: prev.currentUnit?.id === unitId ? { ...prev.currentUnit, lat: latFixed, lng: lngFixed, lokasiDiperbarui: now } : prev.currentUnit,
      units: (prev.units ?? []).map((u) => (u.id === unitId ? { ...u, lat: latFixed, lng: lngFixed, lokasiDiperbarui: now } : u)),
      auditLogs: addAudit(prev, "ubah_lokasi_unit", unitId, `Titik lokasi unit disimpan (${latFixed}, ${lngFixed})`),
    }));
    return { ok: true, message: `Lokasi unit disimpan (${latFixed}, ${lngFixed}).` };
  };

  const createAccount: StoreContextValue["createAccount"] = async (input) => {
    if (isLiveFirebase) return postAction("create_account", input);
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const cleanName = input.nama.trim();
    if (!cleanName) return { ok: false, message: "Nama wajib diisi" };
    const tempPassword = String(Math.floor(100000 + Math.random() * 900000));
    const now = new Date().toISOString();
    const uCode = currentUser.unitCode ?? "01";

    if (input.role === "nasabah") {
      const noRekening = generateAccountNumber(uCode, nextAccountSequence(state.users.map((u) => u.noRekening), uCode));
      const uid = newId("u");
      setState((prev) => ({
        ...prev,
        users: [
          ...prev.users,
          {
            uid,
            unitId: APP_CONFIG.unitId,
            nama: cleanName,
            role: "nasabah",
            tipeNasabah: input.tipeNasabah ?? "perorangan",
            noRekening,
            noHp: input.noHp?.trim() || undefined,
            passwordDemo: tempPassword,
            saldo: 0,
            statusAkun: "aktif",
            mustChangePassword: true,
            createdAt: now,
            statusUpdatedAt: now,
          },
        ],
        auditLogs: addAudit(prev, "create_user", uid, `Akun nasabah baru ${cleanName} (${noRekening})`),
      }));
      return { ok: true, message: "Akun nasabah dibuat", tempPassword, accountNumber: noRekening };
    }

    const cleanUsername = (input.username ?? "").trim().toLowerCase();
    if (!cleanUsername) return { ok: false, message: "Username wajib diisi" };
    if (state.users.some((u) => u.username?.toLowerCase() === cleanUsername)) {
      return { ok: false, message: "Username sudah digunakan" };
    }
    const uid = newId("u");
    setState((prev) => ({
      ...prev,
      users: [
        ...prev.users,
        {
          uid,
          unitId: APP_CONFIG.unitId,
          nama: cleanName,
          role: input.role,
          username: cleanUsername,
          noHp: input.noHp?.trim() || undefined,
          passwordDemo: tempPassword,
          saldo: 0,
          statusAkun: "aktif",
          mustChangePassword: true,
          createdAt: now,
          statusUpdatedAt: now,
        },
      ],
      auditLogs: addAudit(prev, "create_user", uid, `Akun ${input.role} baru ${cleanName} (@${cleanUsername})`),
    }));
    return { ok: true, message: `Akun ${input.role} dibuat`, tempPassword, accountNumber: cleanUsername };
  };

  const updateAccountStatus: StoreContextValue["updateAccountStatus"] = async (uid, status, alasan) => {
    if (isLiveFirebase) return postAction("update_account_status", { uid, status, alasan });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const target = state.users.find((u) => u.uid === uid);
    if (!target) return { ok: false, message: "Akun tidak ditemukan" };
    if (uid === currentUser.uid && status !== "aktif") return { ok: false, message: "Tidak dapat menonaktifkan akun sendiri" };
    if (status !== "aktif" && !alasan.trim()) return { ok: false, message: "Alasan wajib diisi" };
    if (status === "arsip" && target.saldo > 0) return { ok: false, message: "Saldo harus Rp 0 sebelum diarsipkan" };
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.uid === uid ? { ...u, statusAkun: status, statusAlasan: alasan.trim(), statusUpdatedAt: now } : u)),
      auditLogs: addAudit(prev, "update_status_akun", uid, `${target.nama}: status ${target.statusAkun} -> ${status}`),
    }));
    return { ok: true, message: `Status ${target.nama} diubah ke ${status}` };
  };

  const resetUserPassword: StoreContextValue["resetUserPassword"] = async (uid) => {
    if (isLiveFirebase) return postAction("reset_password", { uid });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const target = state.users.find((u) => u.uid === uid);
    if (!target) return { ok: false, message: "Akun tidak ditemukan" };
    const tempPassword = String(Math.floor(100000 + Math.random() * 900000));
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.uid === uid ? { ...u, passwordDemo: tempPassword, mustChangePassword: true } : u)),
      auditLogs: addAudit(prev, "reset_password", uid, `Reset password untuk ${target.nama}`),
    }));
    return { ok: true, message: `Password sementara dibuat untuk ${target.nama}`, tempPassword, accountNumber: target.noRekening ?? target.username ?? target.uid };
  };

  const importNasabahBatch: StoreContextValue["importNasabahBatch"] = async (rows) => {
    if (isLiveFirebase) return postAction<ActionResult & { created: CreatedNasabah[]; merged?: number }>("import_nasabah_batch", { rows });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak", created: [] };
    const now = new Date().toISOString();
    const uCode = currentUser.unitCode ?? "01";
    let seq = nextAccountSequence(state.users.map((u) => u.noRekening), uCode);
    const mergeKeys = new Map<string, UserAccount>();
    for (const u of state.users.filter((x) => x.role === "nasabah")) {
      const k = buildMergeKey(u.nama, u.noHp);
      if (k) mergeKeys.set(k, u);
    }
    const existingNames = new Set(state.users.filter((u) => u.role === "nasabah").map((u) => u.nama.toLowerCase()));
    const newUsers: UserAccount[] = [];
    const created: CreatedNasabah[] = [];
    let merged = 0;
    for (const raw of rows) {
      const cleanName = raw.nama.trim();
      if (!cleanName) continue;
      const noHp = raw.noHp?.trim() || undefined;
      const unitDaftar = raw.unitDaftar?.trim() || APP_CONFIG.unitName;
      const key = buildMergeKey(cleanName, noHp);
      if (key && mergeKeys.has(key)) {
        merged += 1;
        continue;
      }
      if (!key && existingNames.has(cleanName.toLowerCase())) continue;
      existingNames.add(cleanName.toLowerCase());
      const noRekening = generateAccountNumber(uCode, seq++);
      const tempPassword = String(Math.floor(100000 + Math.random() * 900000));
      const acc: UserAccount = {
        uid: newId("u"),
        unitId: APP_CONFIG.unitId,
        unitIds: [APP_CONFIG.unitId],
        nama: cleanName,
        role: "nasabah",
        noRekening,
        noHp,
        passwordDemo: tempPassword,
        saldo: 0,
        saldoByUnit: { [APP_CONFIG.unitId]: 0 },
        statusAkun: "aktif",
        mustChangePassword: true,
        createdAt: now,
        statusUpdatedAt: now,
      };
      newUsers.push(acc);
      if (key) mergeKeys.set(key, acc);
      created.push({ nama: cleanName, noRekening, tempPassword, unitDaftar, noHp });
    }
    if (newUsers.length === 0 && merged === 0) return { ok: false, message: "Tidak ada data baru valid", created: [], merged: 0 };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, ...newUsers],
      auditLogs: addAudit(prev, "import_nasabah", "batch-excel", `Import massal Excel: ${newUsers.length} akun baru, ${merged} digabung`),
    }));
    return {
      ok: true,
      message: `${newUsers.length} nasabah baru dibuat${merged > 0 ? `, ${merged} digabung ke akun terpusat` : ""}.`,
      created,
      merged,
    };
  };

  const updateCategoryPrice: StoreContextValue["updateCategoryPrice"] = async (sampahId, newPrice, tanggalISO, catatan) => {
    if (isLiveFirebase) return postAction("update_category_price", { sampahId, newPrice, tanggalISO, catatan });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const cat = state.categories.find((c) => c.id === sampahId);
    if (!cat || !Number.isInteger(newPrice) || newPrice <= 0) return { ok: false, message: "Input harga tidak valid" };
    const updateDate = tanggalISO ? new Date(`${tanggalISO}T09:00:00+07:00`) : new Date();
    const fridayISO = toISODate(getFridayOfWeek(updateDate));
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => (c.id === sampahId ? { ...c, hargaPerKg: newPrice, updatedAt: updateDate.toISOString() } : c)),
      priceHistory: [
        ...prev.priceHistory,
        { id: newId("ph"), unitId: APP_CONFIG.unitId, sampahId, hargaPerKg: newPrice, berlakuMulai: updateDate.toISOString(), tanggalAcuanJumat: fridayISO, diubahOleh: currentUser.uid, catatan: catatan.trim() || "Pembaruan harga mingguan" },
      ],
      auditLogs: addAudit(prev, "update_harga", sampahId, `${cat.nama}: Rp ${cat.hargaPerKg} -> Rp ${newPrice}/kg`),
    }));
    return { ok: true, message: `Harga ${cat.nama} diperbarui menjadi Rp ${newPrice.toLocaleString("id-ID")}/kg` };
  };

  const addCategory: StoreContextValue["addCategory"] = async (nama, hargaPerKg) => {
    if (isLiveFirebase) return postAction("add_category", { nama, hargaPerKg });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const cleanName = nama.trim();
    if (!cleanName || !Number.isInteger(hargaPerKg) || hargaPerKg <= 0) return { ok: false, message: "Input tidak valid" };
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kategori";
    const id = state.categories.some((c) => c.id === slug) ? `${slug}-${Date.now().toString(36)}` : slug;
    const now = new Date();
    const fridayISO = toISODate(getFridayOfWeek(now));
    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, { id, unitId: APP_CONFIG.unitId, nama: cleanName, satuan: "kg", hargaPerKg, updatedAt: now.toISOString() }],
      priceHistory: [...prev.priceHistory, { id: newId("ph"), unitId: APP_CONFIG.unitId, sampahId: id, hargaPerKg, berlakuMulai: now.toISOString(), tanggalAcuanJumat: fridayISO, diubahOleh: currentUser.uid, catatan: "Kategori baru" }],
      auditLogs: addAudit(prev, "tambah_kategori", id, `Kategori baru: ${cleanName}`),
    }));
    return { ok: true, message: `Kategori "${cleanName}" ditambahkan` };
  };

  const renameCategory: StoreContextValue["renameCategory"] = async (sampahId, newName) => {
    if (isLiveFirebase) return postAction("rename_category", { sampahId, newName });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const cleanName = newName.trim();
    if (!cleanName) return { ok: false, message: "Nama tidak boleh kosong" };
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => (c.id === sampahId ? { ...c, nama: cleanName } : c)),
      auditLogs: addAudit(prev, "ubah_kategori", sampahId, `Ubah nama kategori menjadi "${cleanName}"`),
    }));
    return { ok: true, message: `Kategori diubah menjadi "${cleanName}"` };
  };

  const deleteCategory: StoreContextValue["deleteCategory"] = async (sampahId) => {
    if (isLiveFirebase) return postAction("delete_category", { sampahId });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    if (state.deposits.some((d) => d.items.some((i) => i.sampahId === sampahId))) {
      return { ok: false, message: "Kategori sudah dipakai di riwayat transaksi" };
    }
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== sampahId),
      auditLogs: addAudit(prev, "hapus_kategori", sampahId, `Hapus kategori ${sampahId}`),
    }));
    return { ok: true, message: "Kategori dihapus" };
  };

  const createDeposit: StoreContextValue["createDeposit"] = async (nasabahId, items) => {
    if (isLiveFirebase) return postAction<ActionResult & { tx?: DepositTransaction }>("create_deposit", { nasabahId, items });
    if (!currentUser || (currentUser.role !== "petugas" && currentUser.role !== "bendahara")) return { ok: false, message: "Akses ditolak" };
    const nasabah = state.users.find((u) => u.uid === nasabahId && u.role === "nasabah");
    if (!nasabah || nasabah.statusAkun !== "aktif") return { ok: false, message: "Nasabah tidak aktif" };
    const calc = calculateDepositTotals(items, state.categories, APP_CONFIG.nasabahSharePercent);
    if (calc.items.length === 0 || calc.totalKotor <= 0) return { ok: false, message: "Tambahkan minimal 1 item" };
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
      users: prev.users.map((u) => (u.uid === nasabahId ? { ...u, saldo: u.saldo + tx.bagianNasabah } : u)),
      cashEntries: [{ id: newId("kas"), unitId: APP_CONFIG.unitId, tipe: "masuk_20", nominal: tx.bagianPengelola, keterangan: `Bagi hasil 20% setoran ${nasabah.nama}`, tanggal: now, dibuatOleh: currentUser.uid, referensiId: tx.id }, ...prev.cashEntries],
      auditLogs: addAudit(prev, "create_setor", tx.id, `Setoran ${nasabah.nama}: kotor Rp ${tx.totalKotor}`),
    }));
    return { ok: true, message: "Setoran tersimpan dan terkunci", tx };
  };

  const requestWithdrawal: StoreContextValue["requestWithdrawal"] = async (catatan) => {
    if (isLiveFirebase) return postAction("request_withdrawal", { catatan });
    if (!currentUser || currentUser.role !== "nasabah" || currentUser.saldo <= 0) return { ok: false, message: "Tidak dapat mengajukan tarik tunai" };
    const wdId = newId("wd");
    setState((prev) => ({
      ...prev,
      withdrawals: [{ id: wdId, unitId: APP_CONFIG.unitId, nasabahId: currentUser.uid, nominal: currentUser.saldo, status: "menunggu", sumber: "nasabah", catatan: catatan.trim() || "Tarik tunai penuh", diajukanPada: new Date().toISOString() }, ...prev.withdrawals],
      auditLogs: addAudit(prev, "ajukan_tarik_tunai", wdId, `${currentUser.nama} mengajukan tarik tunai`),
    }));
    return { ok: true, message: "Pengajuan terkirim ke bendahara." };
  };

  const approveWithdrawal: StoreContextValue["approveWithdrawal"] = async (withdrawalId, confirmPassword) => {
    if (isLiveFirebase) return postAction("approve_withdrawal", { withdrawalId, confirmPassword });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    if (confirmPassword !== undefined && confirmPassword !== currentUser.passwordDemo) {
      return { ok: false, message: "Password bendahara salah. Pencairan dibatalkan." };
    }
    const wd = state.withdrawals.find((w) => w.id === withdrawalId);
    const nasabah = state.users.find((u) => u.uid === wd?.nasabahId);
    if (!wd || !nasabah) return { ok: false, message: "Data tidak valid" };
    setState((prev) => ({
      ...prev,
      withdrawals: prev.withdrawals.map((w) => (w.id === withdrawalId ? { ...w, nominal: nasabah.saldo, status: "disetujui", diprosesOleh: currentUser.uid, diprosesPada: new Date().toISOString() } : w)),
      users: prev.users.map((u) => (u.uid === nasabah.uid ? { ...u, saldo: 0 } : u)),
      auditLogs: addAudit(prev, "setujui_tarik_tunai", withdrawalId, `Tarik tunai ${nasabah.nama} disetujui`),
    }));
    return { ok: true, message: `Tarik tunai disetujui. Saldo sekarang Rp 0.` };
  };

  const rejectWithdrawal: StoreContextValue["rejectWithdrawal"] = async (withdrawalId, alasan) => {
    if (isLiveFirebase) return postAction("reject_withdrawal", { withdrawalId, alasan });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    setState((prev) => ({
      ...prev,
      withdrawals: prev.withdrawals.map((w) => (w.id === withdrawalId ? { ...w, status: "ditolak", diprosesOleh: currentUser.uid, diprosesPada: new Date().toISOString() } : w)),
      auditLogs: addAudit(prev, "tolak_tarik_tunai", withdrawalId, `Ditolak: ${alasan}`),
    }));
    return { ok: true, message: "Pengajuan ditolak" };
  };

  const directWithdrawal: StoreContextValue["directWithdrawal"] = async (nasabahId, catatan, confirmPassword) => {
    if (isLiveFirebase) return postAction("direct_withdrawal", { nasabahId, catatan, confirmPassword });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    if (confirmPassword !== undefined && confirmPassword !== currentUser.passwordDemo) {
      return { ok: false, message: "Password bendahara salah. Pencairan dibatalkan." };
    }
    const nasabah = state.users.find((u) => u.uid === nasabahId);
    if (!nasabah || nasabah.saldo <= 0) return { ok: false, message: "Saldo sudah Rp 0" };
    const wdId = newId("wd");
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      withdrawals: [{ id: wdId, unitId: APP_CONFIG.unitId, nasabahId, nominal: nasabah.saldo, status: "disetujui", sumber: "bendahara", catatan: catatan.trim() || "Tarik tunai langsung", diajukanPada: now, diprosesOleh: currentUser.uid, diprosesPada: now }, ...prev.withdrawals],
      users: prev.users.map((u) => (u.uid === nasabahId ? { ...u, saldo: 0 } : u)),
      auditLogs: addAudit(prev, "tarik_tunai_langsung", wdId, `Tarik tunai langsung ${nasabah.nama}`),
    }));
    return { ok: true, message: `Tarik tunai dicatat. Saldo menjadi Rp 0.` };
  };

  const createAdjustment: StoreContextValue["createAdjustment"] = async (nasabahId, selisihRupiah, alasan, referensiTxId) => {
    if (isLiveFirebase) return postAction("create_adjustment", { nasabahId, selisihRupiah, alasan, referensiTxId });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const jId = newId("jrn");
    setState((prev) => ({
      ...prev,
      adjustments: [{ id: jId, unitId: APP_CONFIG.unitId, nasabahId, referensiTxId, selisihRupiah, alasan, dibuatOleh: currentUser.uid, tanggal: new Date().toISOString() }, ...prev.adjustments],
      users: prev.users.map((u) => (u.uid === nasabahId ? { ...u, saldo: Math.max(0, u.saldo + selisihRupiah) } : u)),
      auditLogs: addAudit(prev, "jurnal_koreksi", jId, `Koreksi saldo: ${selisihRupiah}`),
    }));
    return { ok: true, message: "Jurnal penyesuaian tersimpan" };
  };

  const addCashEntry: StoreContextValue["addCashEntry"] = async (tipe, nominal, keterangan) => {
    if (isLiveFirebase) return postAction("add_cash_entry", { tipe, nominal, keterangan });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const kId = newId("kas");
    setState((prev) => ({
      ...prev,
      cashEntries: [{ id: kId, unitId: APP_CONFIG.unitId, tipe, nominal, keterangan, tanggal: new Date().toISOString(), dibuatOleh: currentUser.uid }, ...prev.cashEntries],
      auditLogs: addAudit(prev, "catat_kas", kId, `${tipe}: Rp ${nominal}`),
    }));
    return { ok: true, message: "Catatan kas disimpan" };
  };

  const addCollectorSale: StoreContextValue["addCollectorSale"] = async (pengepul, totalBeratGram, totalNilaiJual, keterangan) => {
    if (isLiveFirebase) return postAction("add_collector_sale", { pengepul, totalBeratGram, totalNilaiJual, keterangan });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const jId = newId("jual");
    setState((prev) => ({
      ...prev,
      collectorSales: [{ id: jId, unitId: APP_CONFIG.unitId, tanggal: new Date().toISOString(), pengepul, totalBeratGram, totalNilaiJual, keterangan, dibuatOleh: currentUser.uid }, ...prev.collectorSales],
      auditLogs: addAudit(prev, "jual_pengepul", jId, `Penjualan ke ${pengepul}: Rp ${totalNilaiJual}`),
    }));
    return { ok: true, message: "Penjualan dicatat" };
  };

  const saveCollector: StoreContextValue["saveCollector"] = async (input) => {
    if (isLiveFirebase) return postAction("save_collector", input);
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    const nama = input.nama.trim();
    const alamat = input.alamat.trim();
    if (!nama || !alamat) return { ok: false, message: "Nama dan alamat pengepul wajib diisi" };
    const id = input.id || newId("png");
    const now = new Date().toISOString();
    setState((prev) => {
      const list = prev.collectors ?? [];
      const next = input.id
        ? list.map((c) => (c.id === id ? { ...c, nama, alamat, noHp: input.noHp?.trim() || undefined, catatan: input.catatan?.trim() || undefined, hargaSampah: input.hargaSampah, updatedAt: now } : c))
        : [{ id, unitId: currentUser.unitId, nama, alamat, noHp: input.noHp?.trim() || undefined, catatan: input.catatan?.trim() || undefined, hargaSampah: input.hargaSampah, updatedAt: now }, ...list];
      return {
        ...prev,
        collectors: next,
        auditLogs: addAudit(prev, "simpan_pengepul", id, `${input.id ? "Perbarui" : "Tambah"} pengepul ${nama}`),
      };
    });
    return { ok: true, message: input.id ? `Data pengepul "${nama}" diperbarui.` : `Pengepul "${nama}" ditambahkan.` };
  };

  const deleteCollector: StoreContextValue["deleteCollector"] = async (id) => {
    if (isLiveFirebase) return postAction("delete_collector", { id });
    if (!currentUser || currentUser.role !== "bendahara") return { ok: false, message: "Akses ditolak" };
    setState((prev) => ({
      ...prev,
      collectors: (prev.collectors ?? []).filter((c) => c.id !== id),
      auditLogs: addAudit(prev, "hapus_pengepul", id, `Hapus pengepul ${id}`),
    }));
    return { ok: true, message: "Pengepul dihapus." };
  };

  const resetDemoData = () => {
    if (isLiveFirebase) return;
    window.localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
  };

  const value: StoreContextValue = {
    state,
    hydrated,
    isLiveFirebase,
    currentUser,
    sessionMessage,
    clearSessionMessage,
    refreshState,
    login,
    logout,
    changePassword,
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
    createDeposit,
    requestWithdrawal,
    approveWithdrawal,
    rejectWithdrawal,
    directWithdrawal,
    createAdjustment,
    addCashEntry,
    addCollectorSale,
    saveCollector,
    deleteCollector,
    resetDemoData,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore harus dipanggil di dalam StoreProvider");
  return ctx;
}
