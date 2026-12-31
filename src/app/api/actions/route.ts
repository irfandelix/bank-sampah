import { NextRequest } from "next/server";
import { appendAuditServer, forbidden, getSessionUser, jsonNoStore, unauthorized } from "@/lib/auth-session";
import { generateAccountNumber } from "@/lib/account-number";
import { APP_CONFIG } from "@/lib/config";
import { getAdminAuth, getAdminDb, toInternalAuthEmail } from "@/lib/firebase-admin";
import { calculateDepositTotals, getFridayOfWeek, toISODate } from "@/lib/pricing";
import type { AccountStatus, CashEntry, DepositTransaction, NasabahType, Role, UserAccount, WasteCategory } from "@/lib/types";

function randPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  let body: { action?: string; payload?: Record<string, unknown> };
  try {
    body = await req.json();
  } catch {
    return jsonNoStore({ ok: false, message: "Format permintaan tidak valid" }, 400);
  }

  const action = body.action ?? "";
  const payload = body.payload ?? {};
  const db = getAdminDb();
  const auth = getAdminAuth();
  const now = new Date().toISOString();

  try {
    // 1. CREATE ACCOUNT (bendahara)
    if (action === "create_account") {
      if (user.role !== "bendahara") return forbidden();
      const nama = String(payload.nama ?? "").trim();
      const role = payload.role as Role;
      const tipeNasabah: NasabahType = payload.tipeNasabah === "unit" ? "unit" : "perorangan";
      const noHp = String(payload.noHp ?? "").trim() || undefined;
      if (!nama || !["nasabah", "petugas", "bendahara"].includes(role)) {
        return jsonNoStore({ ok: false, message: "Nama dan role wajib diisi" }, 400);
      }

      const tempPassword = randPin();
      let loginId = "";
      if (role === "nasabah") {
        const year = new Date().getFullYear();
        const counterRef = db.collection("counters").doc(`rekening-${year}`);
        const seq = await db.runTransaction(async (tx) => {
          const snap = await tx.get(counterRef);
          const next = (snap.exists ? Number(snap.data()?.lastSeq || 0) : 0) + 1;
          tx.set(counterRef, { lastSeq: next }, { merge: true });
          return next;
        });
        loginId = generateAccountNumber(year, seq);
      } else {
        loginId = String(payload.username ?? "").trim().toLowerCase();
        if (!loginId) return jsonNoStore({ ok: false, message: "Username wajib diisi" }, 400);
        const existingAlias = await db.collection("auth_aliases").doc(loginId).get();
        if (existingAlias.exists) return jsonNoStore({ ok: false, message: "Username sudah digunakan" }, 409);
      }

      const authRecord = await auth.createUser({
        email: toInternalAuthEmail(loginId),
        password: tempPassword,
        displayName: nama,
      });

      const docData: Omit<UserAccount, "passwordDemo"> = {
        uid: authRecord.uid,
        unitId: APP_CONFIG.unitId,
        nama,
        role,
        ...(role === "nasabah" ? { tipeNasabah, noRekening: loginId } : { username: loginId }),
        ...(noHp ? { noHp } : {}),
        saldo: 0,
        statusAkun: "aktif",
        mustChangePassword: true,
        createdAt: now,
        statusUpdatedAt: now,
      };

      const batch = db.batch();
      batch.set(db.collection("users").doc(authRecord.uid), docData);
      batch.set(db.collection("auth_aliases").doc(loginId.toLowerCase()), {
        uid: authRecord.uid,
        role,
        statusAkun: "aktif",
      });
      await batch.commit();
      await appendAuditServer(user, "create_user", authRecord.uid, `Akun ${role} baru ${nama} (${loginId})`);

      return jsonNoStore({ ok: true, message: `Akun ${role} dibuat`, accountNumber: loginId, tempPassword });
    }

    // 2. IMPORT NASABAH BATCH CSV (bendahara)
    if (action === "import_nasabah_batch") {
      if (user.role !== "bendahara") return forbidden();
      const rows = Array.isArray(payload.rows) ? (payload.rows as { nama?: string; tipeNasabah?: NasabahType; noHp?: string }[]) : [];
      const existingSnap = await db.collection("users").where("role", "==", "nasabah").get();
      const existingNames = new Set(existingSnap.docs.map((d) => String(d.data().nama ?? "").toLowerCase()));
      const year = new Date().getFullYear();
      const created: { nama: string; noRekening: string; tempPassword: string; tipeNasabah: NasabahType; noHp?: string }[] = [];

      for (const raw of rows) {
        const cleanName = String(raw.nama ?? "").trim();
        if (!cleanName || existingNames.has(cleanName.toLowerCase())) continue;
        existingNames.add(cleanName.toLowerCase());

        const counterRef = db.collection("counters").doc(`rekening-${year}`);
        const seq = await db.runTransaction(async (tx) => {
          const snap = await tx.get(counterRef);
          const next = (snap.exists ? Number(snap.data()?.lastSeq || 0) : 0) + 1;
          tx.set(counterRef, { lastSeq: next }, { merge: true });
          return next;
        });
        const noRekening = generateAccountNumber(year, seq);
        const tempPassword = randPin();
        const tipeNasabah: NasabahType = raw.tipeNasabah === "unit" ? "unit" : "perorangan";
        const noHp = String(raw.noHp ?? "").trim() || undefined;

        const authRecord = await auth.createUser({
          email: toInternalAuthEmail(noRekening),
          password: tempPassword,
          displayName: cleanName,
        });
        const batch = db.batch();
        batch.set(db.collection("users").doc(authRecord.uid), {
          uid: authRecord.uid,
          unitId: APP_CONFIG.unitId,
          nama: cleanName,
          role: "nasabah",
          tipeNasabah,
          noRekening,
          ...(noHp ? { noHp } : {}),
          saldo: 0,
          statusAkun: "aktif",
          mustChangePassword: true,
          createdAt: now,
          statusUpdatedAt: now,
        });
        batch.set(db.collection("auth_aliases").doc(noRekening.toLowerCase()), {
          uid: authRecord.uid,
          role: "nasabah",
          statusAkun: "aktif",
        });
        await batch.commit();
        created.push({ nama: cleanName, noRekening, tempPassword, tipeNasabah, noHp });
      }

      if (created.length === 0) {
        return jsonNoStore({ ok: false, message: "Tidak ada data nasabah baru yang valid untuk diimpor.", created: [] }, 400);
      }
      await appendAuditServer(user, "import_nasabah", "batch-csv", `Import massal CSV: ${created.length} akun nasabah baru`);
      return jsonNoStore({ ok: true, message: `${created.length} nasabah berhasil diimpor.`, created });
    }

    // 3. UPDATE ACCOUNT STATUS (bendahara)
    if (action === "update_account_status") {
      if (user.role !== "bendahara") return forbidden();
      const uid = String(payload.uid ?? "");
      const status = payload.status as AccountStatus;
      const alasan = String(payload.alasan ?? "").trim();
      if (!uid || !["aktif", "nonaktif", "arsip"].includes(status)) {
        return jsonNoStore({ ok: false, message: "Input tidak valid" }, 400);
      }
      if (uid === user.uid && status !== "aktif") {
        return jsonNoStore({ ok: false, message: "Tidak dapat menonaktifkan akun yang sedang dipakai" }, 400);
      }
      if (status !== "aktif" && !alasan) {
        return jsonNoStore({ ok: false, message: "Alasan wajib diisi untuk nonaktif/arsip" }, 400);
      }

      const targetRef = db.collection("users").doc(uid);
      const targetSnap = await targetRef.get();
      if (!targetSnap.exists) return jsonNoStore({ ok: false, message: "Akun tidak ditemukan" }, 404);
      const target = targetSnap.data() as UserAccount;
      if (status === "arsip" && target.saldo > 0) {
        return jsonNoStore({ ok: false, message: "Saldo harus Rp 0 sebelum diarsipkan" }, 400);
      }

      const aliasKey = (target.noRekening ?? target.username ?? "").toLowerCase();
      const batch = db.batch();
      batch.update(targetRef, { statusAkun: status, statusAlasan: alasan, statusUpdatedAt: now });
      if (aliasKey) {
        batch.update(db.collection("auth_aliases").doc(aliasKey), { statusAkun: status });
      }
      await batch.commit();
      if (status !== "aktif") await auth.revokeRefreshTokens(uid);
      await appendAuditServer(user, "update_status_akun", uid, `${target.nama}: status ${target.statusAkun} -> ${status} (${alasan || "diaktifkan"})`);

      return jsonNoStore({ ok: true, message: `Status ${target.nama} diubah ke ${status}` });
    }

    // 4. RESET PASSWORD (bendahara)
    if (action === "reset_password") {
      if (user.role !== "bendahara") return forbidden();
      const uid = String(payload.uid ?? "");
      const targetSnap = await db.collection("users").doc(uid).get();
      if (!targetSnap.exists) return jsonNoStore({ ok: false, message: "Akun tidak ditemukan" }, 404);
      const target = targetSnap.data() as UserAccount;
      const tempPassword = randPin();

      await auth.updateUser(uid, { password: tempPassword });
      await auth.revokeRefreshTokens(uid);
      await db.collection("users").doc(uid).update({ mustChangePassword: true });
      await appendAuditServer(user, "reset_password", uid, `Reset password untuk ${target.nama}`);

      return jsonNoStore({
        ok: true,
        message: `Password sementara baru dibuat untuk ${target.nama}`,
        accountNumber: target.noRekening ?? target.username ?? uid,
        tempPassword,
      });
    }

    // 5. CATEGORY & PRICE MANAGEMENT (bendahara)
    if (action === "update_category_price") {
      if (user.role !== "bendahara") return forbidden();
      const sampahId = String(payload.sampahId ?? "");
      const newPrice = Number(payload.newPrice);
      const tanggalISO = String(payload.tanggalISO ?? "");
      const catatan = String(payload.catatan ?? "").trim();
      if (!Number.isInteger(newPrice) || newPrice <= 0) {
        return jsonNoStore({ ok: false, message: "Harga harus bilangan bulat positif" }, 400);
      }
      const catRef = db.collection("kategori_sampah").doc(sampahId);
      const catSnap = await catRef.get();
      if (!catSnap.exists) return jsonNoStore({ ok: false, message: "Kategori tidak ditemukan" }, 404);
      const cat = catSnap.data() as WasteCategory;

      const updateDate = tanggalISO ? new Date(`${tanggalISO}T09:00:00+07:00`) : new Date();
      const fridayISO = toISODate(getFridayOfWeek(updateDate));
      const phRef = db.collection("riwayat_harga").doc();
      const batch = db.batch();
      batch.update(catRef, { hargaPerKg: newPrice, updatedAt: updateDate.toISOString() });
      batch.set(phRef, {
        id: phRef.id,
        unitId: APP_CONFIG.unitId,
        sampahId,
        hargaPerKg: newPrice,
        berlakuMulai: updateDate.toISOString(),
        tanggalAcuanJumat: fridayISO,
        diubahOleh: user.uid,
        catatan: catatan || "Pembaruan harga mingguan",
      });
      await batch.commit();
      await appendAuditServer(user, "update_harga", sampahId, `${cat.nama}: Rp ${cat.hargaPerKg} -> Rp ${newPrice}/kg (acuan Jumat ${fridayISO})`);
      return jsonNoStore({ ok: true, message: `Harga ${cat.nama} diperbarui menjadi Rp ${newPrice.toLocaleString("id-ID")}/kg` });
    }

    if (action === "add_category") {
      if (user.role !== "bendahara") return forbidden();
      const nama = String(payload.nama ?? "").trim();
      const hargaPerKg = Number(payload.hargaPerKg);
      if (!nama || !Number.isInteger(hargaPerKg) || hargaPerKg <= 0) {
        return jsonNoStore({ ok: false, message: "Nama kategori dan harga awal wajib diisi" }, 400);
      }
      const slug = nama.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kategori";
      const existing = await db.collection("kategori_sampah").doc(slug).get();
      const id = existing.exists ? `${slug}-${Date.now().toString(36)}` : slug;
      const fridayISO = toISODate(getFridayOfWeek(new Date()));
      const phRef = db.collection("riwayat_harga").doc();
      const batch = db.batch();
      batch.set(db.collection("kategori_sampah").doc(id), {
        id,
        unitId: APP_CONFIG.unitId,
        nama,
        satuan: "kg",
        hargaPerKg,
        updatedAt: now,
      });
      batch.set(phRef, {
        id: phRef.id,
        unitId: APP_CONFIG.unitId,
        sampahId: id,
        hargaPerKg,
        berlakuMulai: now,
        tanggalAcuanJumat: fridayISO,
        diubahOleh: user.uid,
        catatan: "Kategori baru",
      });
      await batch.commit();
      await appendAuditServer(user, "tambah_kategori", id, `Kategori baru: ${nama} (${hargaPerKg}/kg)`);
      return jsonNoStore({ ok: true, message: `Kategori "${nama}" berhasil ditambahkan` });
    }

    if (action === "rename_category") {
      if (user.role !== "bendahara") return forbidden();
      const sampahId = String(payload.sampahId ?? "");
      const newName = String(payload.newName ?? "").trim();
      if (!newName) return jsonNoStore({ ok: false, message: "Nama tidak boleh kosong" }, 400);
      const ref = db.collection("kategori_sampah").doc(sampahId);
      const snap = await ref.get();
      if (!snap.exists) return jsonNoStore({ ok: false, message: "Kategori tidak ditemukan" }, 404);
      const oldName = String(snap.data()?.nama ?? "");
      await ref.update({ nama: newName, updatedAt: now });
      await appendAuditServer(user, "ubah_kategori", sampahId, `Ubah nama kategori: "${oldName}" menjadi "${newName}"`);
      return jsonNoStore({ ok: true, message: `Kategori diubah menjadi "${newName}"` });
    }

    if (action === "delete_category") {
      if (user.role !== "bendahara") return forbidden();
      const sampahId = String(payload.sampahId ?? "");
      const ref = db.collection("kategori_sampah").doc(sampahId);
      const snap = await ref.get();
      if (!snap.exists) return jsonNoStore({ ok: false, message: "Kategori tidak ditemukan" }, 404);
      const depSnap = await db.collection("transaksi_setor").get();
      const used = depSnap.docs.some((d) =>
        ((d.data().items as { sampahId: string }[]) ?? []).some((i) => i.sampahId === sampahId),
      );
      if (used) return jsonNoStore({ ok: false, message: "Kategori sudah dipakai di riwayat transaksi sehingga tidak bisa dihapus" }, 400);
      const oldName = String(snap.data()?.nama ?? "");
      await ref.delete();
      await appendAuditServer(user, "hapus_kategori", sampahId, `Hapus kategori belum terpakai: "${oldName}"`);
      return jsonNoStore({ ok: true, message: `Kategori "${oldName}" berhasil dihapus` });
    }

    // 6. CREATE DEPOSIT (petugas/bendahara - ATOMIC & SERVER-CALCULATED 80/20)
    if (action === "create_deposit") {
      if (user.role !== "petugas" && user.role !== "bendahara") return forbidden();
      const nasabahId = String(payload.nasabahId ?? "");
      const draftItems = Array.isArray(payload.items) ? (payload.items as { sampahId: string; beratGram: number }[]) : [];
      if (!nasabahId || draftItems.length === 0) {
        return jsonNoStore({ ok: false, message: "Nasabah dan item sampah wajib diisi" }, 400);
      }

      const catSnap = await db.collection("kategori_sampah").get();
      const categories = catSnap.docs.map((d) => ({ ...(d.data() as WasteCategory), id: d.id }));
      const calc = calculateDepositTotals(draftItems, categories, APP_CONFIG.nasabahSharePercent);
      if (calc.items.length === 0 || calc.totalKotor <= 0) {
        return jsonNoStore({ ok: false, message: "Tambahkan minimal 1 item sampah dengan berat > 0 kg" }, 400);
      }

      const txRef = db.collection("transaksi_setor").doc();
      const kasRef = db.collection("buku_kas").doc();
      const nasabahRef = db.collection("users").doc(nasabahId);

      const savedTx = await db.runTransaction(async (t) => {
        const nSnap = await t.get(nasabahRef);
        if (!nSnap.exists) throw new Error("NOT_FOUND");
        const n = nSnap.data() as UserAccount;
        if (n.role !== "nasabah" || n.statusAkun !== "aktif") throw new Error("INACTIVE");

        const txData: DepositTransaction = {
          id: txRef.id,
          unitId: APP_CONFIG.unitId,
          nasabahId,
          petugasId: user.uid,
          tanggal: now,
          items: calc.items,
          totalKotor: calc.totalKotor,
          nasabahSharePercent: APP_CONFIG.nasabahSharePercent,
          pengelolaSharePercent: APP_CONFIG.pengelolaSharePercent,
          bagianNasabah: calc.bagianNasabah,
          bagianPengelola: calc.bagianPengelola,
        };

        t.set(txRef, txData);
        t.update(nasabahRef, { saldo: n.saldo + txData.bagianNasabah });
        t.set(kasRef, {
          id: kasRef.id,
          unitId: APP_CONFIG.unitId,
          tipe: "masuk_20",
          nominal: txData.bagianPengelola,
          keterangan: `Bagi hasil 20% setoran ${n.nama}`,
          tanggal: now,
          dibuatOleh: user.uid,
          referensiId: txRef.id,
        });
        return { txData, nasabahNama: n.nama };
      });

      await appendAuditServer(
        user,
        "create_setor",
        savedTx.txData.id,
        `Setoran ${savedTx.nasabahNama}: kotor Rp ${savedTx.txData.totalKotor}, nasabah Rp ${savedTx.txData.bagianNasabah}, pengelola Rp ${savedTx.txData.bagianPengelola}`,
      );
      return jsonNoStore({ ok: true, message: "Setoran tersimpan dan terkunci", tx: savedTx.txData });
    }

    // 7. WITHDRAWALS (FULL RESET TO RP 0)
    if (action === "request_withdrawal") {
      if (user.role !== "nasabah") return forbidden();
      if (user.saldo <= 0) return jsonNoStore({ ok: false, message: "Saldo Anda Rp 0" }, 400);
      const pendingSnap = await db.collection("tarik_tunai").where("nasabahId", "==", user.uid).where("status", "==", "menunggu").get();
      if (!pendingSnap.empty) return jsonNoStore({ ok: false, message: "Masih ada pengajuan tarik tunai yang menunggu" }, 400);
      const catatan = String(payload.catatan ?? "").trim() || "Pengajuan tarik tunai penuh (saldo menjadi Rp 0)";
      const wdRef = db.collection("tarik_tunai").doc();
      await wdRef.set({
        id: wdRef.id,
        unitId: APP_CONFIG.unitId,
        nasabahId: user.uid,
        nominal: user.saldo,
        status: "menunggu",
        sumber: "nasabah",
        catatan,
        diajukanPada: now,
      });
      await appendAuditServer(user, "ajukan_tarik_tunai", wdRef.id, `${user.nama} mengajukan tarik tunai penuh Rp ${user.saldo}`);
      return jsonNoStore({ ok: true, message: "Pengajuan terkirim ke bendahara. Saldo menjadi Rp 0 setelah disetujui." });
    }

    if (action === "approve_withdrawal") {
      if (user.role !== "bendahara") return forbidden();
      const withdrawalId = String(payload.withdrawalId ?? "");
      const wdRef = db.collection("tarik_tunai").doc(withdrawalId);
      const result = await db.runTransaction(async (t) => {
        const wSnap = await t.get(wdRef);
        if (!wSnap.exists || wSnap.data()?.status !== "menunggu") throw new Error("INVALID_WD");
        const nasabahId = String(wSnap.data()?.nasabahId ?? "");
        const nRef = db.collection("users").doc(nasabahId);
        const nSnap = await t.get(nRef);
        if (!nSnap.exists) throw new Error("NOT_FOUND");
        const n = nSnap.data() as UserAccount;
        t.update(wdRef, { nominal: n.saldo, status: "disetujui", diprosesOleh: user.uid, diprosesPada: now });
        t.update(nRef, { saldo: 0 });
        return { nama: n.nama, nominal: n.saldo };
      });
      await appendAuditServer(user, "setujui_tarik_tunai", withdrawalId, `Tarik tunai penuh ${result.nama} disetujui: Rp ${result.nominal} (saldo menjadi Rp 0)`);
      return jsonNoStore({ ok: true, message: `Tarik tunai ${result.nama} disetujui. Saldo sekarang Rp 0.` });
    }

    if (action === "reject_withdrawal") {
      if (user.role !== "bendahara") return forbidden();
      const withdrawalId = String(payload.withdrawalId ?? "");
      const alasan = String(payload.alasan ?? "").trim();
      const wdRef = db.collection("tarik_tunai").doc(withdrawalId);
      const wSnap = await wdRef.get();
      if (!wSnap.exists || wSnap.data()?.status !== "menunggu") {
        return jsonNoStore({ ok: false, message: "Pengajuan tidak valid" }, 400);
      }
      await wdRef.update({
        status: "ditolak",
        catatan: alasan ? `${wSnap.data()?.catatan ?? ""} | Ditolak: ${alasan}` : wSnap.data()?.catatan ?? "",
        diprosesOleh: user.uid,
        diprosesPada: now,
      });
      await appendAuditServer(user, "tolak_tarik_tunai", withdrawalId, `Pengajuan tarik tunai ditolak: ${alasan || "-"}`);
      return jsonNoStore({ ok: true, message: "Pengajuan ditolak" });
    }

    if (action === "direct_withdrawal") {
      if (user.role !== "bendahara") return forbidden();
      const nasabahId = String(payload.nasabahId ?? "");
      const catatan = String(payload.catatan ?? "").trim() || "Tarik tunai langsung (lapor ke bendahara)";
      const nRef = db.collection("users").doc(nasabahId);
      const wdRef = db.collection("tarik_tunai").doc();
      const result = await db.runTransaction(async (t) => {
        const nSnap = await t.get(nRef);
        if (!nSnap.exists) throw new Error("NOT_FOUND");
        const n = nSnap.data() as UserAccount;
        if (n.saldo <= 0) throw new Error("ZERO_SALDO");
        t.set(wdRef, {
          id: wdRef.id,
          unitId: APP_CONFIG.unitId,
          nasabahId,
          nominal: n.saldo,
          status: "disetujui",
          sumber: "bendahara",
          catatan,
          diajukanPada: now,
          diprosesOleh: user.uid,
          diprosesPada: now,
        });
        t.update(nRef, { saldo: 0 });
        return { nama: n.nama, nominal: n.saldo };
      });
      await appendAuditServer(user, "tarik_tunai_langsung", wdRef.id, `Tarik tunai langsung ${result.nama}: Rp ${result.nominal} (saldo menjadi Rp 0)`);
      return jsonNoStore({ ok: true, message: `Tarik tunai ${result.nama} dicatat. Saldo menjadi Rp 0.` });
    }

    // 8. ADJUSTMENT, CASH ENTRY, COLLECTOR SALE (bendahara)
    if (action === "create_adjustment") {
      if (user.role !== "bendahara") return forbidden();
      const nasabahId = String(payload.nasabahId ?? "");
      const selisihRupiah = Number(payload.selisihRupiah);
      const alasan = String(payload.alasan ?? "").trim();
      if (!nasabahId || !Number.isInteger(selisihRupiah) || selisihRupiah === 0 || !alasan) {
        return jsonNoStore({ ok: false, message: "Data koreksi tidak valid" }, 400);
      }
      const nRef = db.collection("users").doc(nasabahId);
      const jRef = db.collection("jurnal_penyesuaian").doc();
      const nama = await db.runTransaction(async (t) => {
        const nSnap = await t.get(nRef);
        if (!nSnap.exists) throw new Error("NOT_FOUND");
        const n = nSnap.data() as UserAccount;
        t.set(jRef, {
          id: jRef.id,
          unitId: APP_CONFIG.unitId,
          nasabahId,
          selisihRupiah,
          alasan,
          dibuatOleh: user.uid,
          tanggal: now,
        });
        t.update(nRef, { saldo: Math.max(0, n.saldo + selisihRupiah) });
        return n.nama;
      });
      await appendAuditServer(user, "jurnal_koreksi", jRef.id, `Koreksi saldo ${nama}: ${selisihRupiah > 0 ? "+" : ""}${selisihRupiah} (${alasan})`);
      return jsonNoStore({ ok: true, message: "Jurnal penyesuaian tersimpan" });
    }

    if (action === "add_cash_entry") {
      if (user.role !== "bendahara") return forbidden();
      const tipe = payload.tipe as CashEntry["tipe"];
      const nominal = Number(payload.nominal);
      const keterangan = String(payload.keterangan ?? "").trim();
      if (!["masuk_20", "laba_pemilahan", "pengeluaran"].includes(tipe) || !Number.isInteger(nominal) || nominal <= 0 || !keterangan) {
        return jsonNoStore({ ok: false, message: "Input kas tidak valid" }, 400);
      }
      const kRef = db.collection("buku_kas").doc();
      await kRef.set({ id: kRef.id, unitId: APP_CONFIG.unitId, tipe, nominal, keterangan, tanggal: now, dibuatOleh: user.uid });
      await appendAuditServer(user, "catat_kas", kRef.id, `${tipe}: Rp ${nominal} (${keterangan})`);
      return jsonNoStore({ ok: true, message: "Catatan kas pengelola disimpan" });
    }

    if (action === "add_collector_sale") {
      if (user.role !== "bendahara") return forbidden();
      const pengepul = String(payload.pengepul ?? "").trim();
      const totalBeratGram = Number(payload.totalBeratGram);
      const totalNilaiJual = Number(payload.totalNilaiJual);
      const keterangan = String(payload.keterangan ?? "").trim();
      if (!pengepul || totalBeratGram <= 0 || totalNilaiJual <= 0) {
        return jsonNoStore({ ok: false, message: "Data penjualan pengepul tidak valid" }, 400);
      }
      const sRef = db.collection("jual_pengepul").doc();
      await sRef.set({
        id: sRef.id,
        unitId: APP_CONFIG.unitId,
        tanggal: now,
        pengepul,
        totalBeratGram,
        totalNilaiJual,
        keterangan,
        dibuatOleh: user.uid,
      });
      await appendAuditServer(user, "jual_pengepul", sRef.id, `Penjualan ke ${pengepul}: Rp ${totalNilaiJual}`);
      return jsonNoStore({ ok: true, message: "Penjualan ke pengepul dicatat" });
    }

    return jsonNoStore({ ok: false, message: `Aksi tidak dikenal: ${action}` }, 400);
  } catch (err) {
    const code = err instanceof Error ? err.message : "ERROR";
    if (code === "NOT_FOUND") return jsonNoStore({ ok: false, message: "Data tidak ditemukan" }, 404);
    if (code === "INACTIVE") return jsonNoStore({ ok: false, message: "Akun nasabah tidak aktif" }, 400);
    if (code === "ZERO_SALDO") return jsonNoStore({ ok: false, message: "Saldo nasabah sudah Rp 0" }, 400);
    if (code === "INVALID_WD") return jsonNoStore({ ok: false, message: "Pengajuan tarik tunai tidak valid" }, 400);
    return jsonNoStore({ ok: false, message: "Terjadi kesalahan server" }, 500);
  }
}
