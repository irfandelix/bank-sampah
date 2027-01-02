import { NextRequest } from "next/server";
import { appendAuditServer, forbidden, getSessionUser, jsonNoStore, unauthorized } from "@/lib/auth-session";
import { formatUnitCode, generateAccountNumber } from "@/lib/account-number";
import { APP_CONFIG } from "@/lib/config";
import { buildMergeKey } from "@/lib/excel-nasabah";
import { getAdminAuth, getAdminDb, toInternalAuthEmail } from "@/lib/firebase-admin";
import { calculateDepositTotals, getFridayOfWeek, toISODate } from "@/lib/pricing";
import { sendPushToUnitRole, sendPushToUser } from "@/lib/push-server";
import type { AccountStatus, CashEntry, DepositTransaction, NasabahType, Role, UnitInfo, UserAccount, WasteCategory } from "@/lib/types";

function randPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function verifyBendaharaPassword(user: UserAccount, password: string): Promise<boolean> {
  const cleanPw = password ?? "";
  if (!cleanPw || !user.username) return false;
  const apiKey = (process.env.FIREBASE_WEB_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  if (!apiKey) return false;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: toInternalAuthEmail(user.username),
        password: cleanPw,
        returnSecureToken: false,
      }),
    },
  );
  return res.ok;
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
    const unitId = user.unitId || APP_CONFIG.unitId;
    const unitCode = user.unitCode || "01";

    // 0. MULTI-UNIT MANAGEMENT (KHUSUS BENDAHARA INDUK DLH)
    if (action === "create_unit") {
      if (user.role !== "bendahara" || !user.isInduk) return forbidden("Hanya Bendahara Pusat DLH yang dapat menambah unit.");
      const namaUnit = String(payload.namaUnit ?? "").trim();
      const alamat = String(payload.alamat ?? "").trim();
      const adminNama = String(payload.adminNama ?? "").trim();
      const adminUsername = String(payload.adminUsername ?? "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
      const adminNoHp = String(payload.adminNoHp ?? "").trim() || undefined;
      if (!namaUnit || !adminNama || !adminUsername) {
        return jsonNoStore({ ok: false, message: "Nama unit, nama admin, dan username wajib diisi" }, 400);
      }

      const aliasSnap = await db.collection("auth_aliases").doc(adminUsername).get();
      if (aliasSnap.exists) return jsonNoStore({ ok: false, message: "Username admin unit sudah digunakan" }, 409);

      const unitCounterRef = db.collection("counters").doc("units");
      const nextCodeNum = await db.runTransaction(async (t) => {
        const snap = await t.get(unitCounterRef);
        const next = (snap.exists ? Number(snap.data()?.lastUnitCode || 1) : 1) + 1;
        t.set(unitCounterRef, { lastUnitCode: next }, { merge: true });
        return next;
      });
      const newUnitCode = formatUnitCode(nextCodeNum);
      const slugBase = namaUnit.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `unit-${newUnitCode}`;
      const newUnitId = (await db.collection("units").doc(slugBase).get()).exists ? `${slugBase}-${newUnitCode}` : slugBase;
      const tempPassword = randPin();

      const adminAuth = await auth.createUser({
        email: toInternalAuthEmail(adminUsername),
        password: tempPassword,
        displayName: adminNama,
      });

      const parentCats = await db.collection("kategori_sampah").where("unitId", "==", unitId).get();
      const fridayISO = toISODate(getFridayOfWeek(new Date()));
      const batch = db.batch();

      const unitDoc: UnitInfo = {
        id: newUnitId,
        unitCode: newUnitCode,
        nama: namaUnit,
        ...(alamat ? { alamat } : {}),
        isInduk: false,
        status: "aktif",
        adminUid: adminAuth.uid,
        adminUsername,
        adminNama,
        ...(adminNoHp ? { adminNoHp } : {}),
        createdAt: now,
      };
      batch.set(db.collection("units").doc(newUnitId), unitDoc);
      batch.set(db.collection("users").doc(adminAuth.uid), {
        uid: adminAuth.uid,
        unitId: newUnitId,
        unitCode: newUnitCode,
        isInduk: false,
        nama: adminNama,
        role: "bendahara",
        username: adminUsername,
        ...(adminNoHp ? { noHp: adminNoHp } : {}),
        saldo: 0,
        statusAkun: "aktif",
        mustChangePassword: true,
        createdAt: now,
        statusUpdatedAt: now,
      });
      batch.set(db.collection("auth_aliases").doc(adminUsername), {
        uid: adminAuth.uid,
        role: "bendahara",
        statusAkun: "aktif",
      });

      for (const doc of parentCats.docs) {
        const c = doc.data() as WasteCategory;
        const clonedSlug = String(c.nama).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || doc.id;
        const newCatId = `${newUnitId}--${clonedSlug}`;
        batch.set(db.collection("kategori_sampah").doc(newCatId), {
          id: newCatId,
          unitId: newUnitId,
          nama: c.nama,
          satuan: "kg",
          hargaPerKg: c.hargaPerKg,
          updatedAt: now,
        });
        const phRef = db.collection("riwayat_harga").doc();
        batch.set(phRef, {
          id: phRef.id,
          unitId: newUnitId,
          sampahId: newCatId,
          hargaPerKg: c.hargaPerKg,
          berlakuMulai: now,
          tanggalAcuanJumat: fridayISO,
          diubahOleh: user.uid,
          catatan: `Template awal dari ${APP_CONFIG.unitName}`,
        });
      }
      await batch.commit();

      await appendAuditServer(
        user,
        "buat_unit",
        newUnitId,
        `Unit baru ${namaUnit} (kode ${newUnitCode}), admin @${adminUsername}`,
      );
      return jsonNoStore({
        ok: true,
        message: `Unit "${namaUnit}" (kode ${newUnitCode}) berhasil dibuat`,
        accountNumber: adminUsername,
        tempPassword,
      });
    }

    if (action === "toggle_unit_status") {
      if (user.role !== "bendahara" || !user.isInduk) return forbidden("Hanya Bendahara Pusat DLH yang dapat mengubah status unit.");
      const targetUnitId = String(payload.unitId ?? "");
      const status = payload.status === "nonaktif" ? "nonaktif" : "aktif";
      const ref = db.collection("units").doc(targetUnitId);
      const snap = await ref.get();
      if (!snap.exists) return jsonNoStore({ ok: false, message: "Unit tidak ditemukan" }, 404);
      const uData = snap.data() as UnitInfo;
      if (uData.isInduk) return jsonNoStore({ ok: false, message: "Unit induk DLH tidak dapat dinonaktifkan" }, 400);

      await ref.update({ status });
      if (uData.adminUid && uData.adminUsername) {
        const batch = db.batch();
        batch.update(db.collection("users").doc(uData.adminUid), { statusAkun: status, statusUpdatedAt: now });
        batch.update(db.collection("auth_aliases").doc(uData.adminUsername.toLowerCase()), { statusAkun: status });
        await batch.commit();
        if (status !== "aktif") await auth.revokeRefreshTokens(uData.adminUid);
      }
      await appendAuditServer(user, "ubah_status_unit", targetUnitId, `Unit ${uData.nama}: status menjadi ${status}`);
      return jsonNoStore({ ok: true, message: `Status unit "${uData.nama}" diubah ke ${status}` });
    }

    if (action === "reset_unit_admin_password") {
      if (user.role !== "bendahara" || !user.isInduk) return forbidden("Hanya Bendahara Pusat DLH yang dapat mereset password admin unit.");
      const targetUnitId = String(payload.unitId ?? "");
      const snap = await db.collection("units").doc(targetUnitId).get();
      if (!snap.exists) return jsonNoStore({ ok: false, message: "Unit tidak ditemukan" }, 404);
      const uData = snap.data() as UnitInfo;
      if (!uData.adminUid) return jsonNoStore({ ok: false, message: "Admin unit tidak ditemukan" }, 404);
      const tempPassword = randPin();
      await auth.updateUser(uData.adminUid, { password: tempPassword });
      await auth.revokeRefreshTokens(uData.adminUid);
      await db.collection("users").doc(uData.adminUid).update({ mustChangePassword: true });
      await appendAuditServer(user, "reset_password_admin_unit", uData.adminUid, `Reset password admin unit ${uData.nama} (@${uData.adminUsername})`);
      return jsonNoStore({
        ok: true,
        message: `Password baru dibuat untuk admin ${uData.nama}`,
        accountNumber: uData.adminUsername,
        tempPassword,
      });
    }

    if (action === "update_unit_logo") {
      if (user.role !== "bendahara") return forbidden("Hanya Bendahara yang dapat mengubah logo unit.");
      const targetUnitId = String(payload.unitId ?? unitId).trim();
      if (!user.isInduk && targetUnitId !== unitId) {
        return forbidden("Admin unit hanya dapat mengubah logo unit sendiri.");
      }
      const logoUrl = String(payload.logoUrl ?? "").trim();
      const isValidDataUrl = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logoUrl);
      if (logoUrl !== "" && (!isValidDataUrl || logoUrl.length > 120_000)) {
        return jsonNoStore({ ok: false, message: "Format gambar harus PNG/JPG/WebP dan ukuran maksimal ~90 KB setelah dikompresi" }, 400);
      }
      const ref = db.collection("units").doc(targetUnitId);
      const snap = await ref.get();
      if (!snap.exists) return jsonNoStore({ ok: false, message: "Unit tidak ditemukan" }, 404);
      const uData = snap.data() as UnitInfo;
      await ref.update({ logoUrl: logoUrl || "" });
      await appendAuditServer(
        user,
        "ubah_logo_unit",
        targetUnitId,
        logoUrl ? `Logo profil unit ${uData.nama} diperbarui` : `Logo profil unit ${uData.nama} direset ke default`,
      );
      return jsonNoStore({
        ok: true,
        message: logoUrl ? `Logo unit "${uData.nama}" berhasil diperbarui` : `Logo unit "${uData.nama}" dikembalikan ke default`,
      });
    }

    if (action === "update_unit_location") {
      if (user.role !== "bendahara") return forbidden("Hanya Bendahara yang dapat memperbarui titik lokasi unit.");
      const targetUnitId = String(payload.unitId ?? unitId).trim();
      if (!user.isInduk && targetUnitId !== unitId) {
        return forbidden("Bendahara unit hanya dapat menyimpan lokasi unitnya sendiri.");
      }
      const lat = Number(payload.lat);
      const lng = Number(payload.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return jsonNoStore({ ok: false, message: "Koordinat GPS tidak valid." }, 400);
      }
      const ref = db.collection("units").doc(targetUnitId);
      const snap = await ref.get();
      if (!snap.exists) return jsonNoStore({ ok: false, message: "Unit tidak ditemukan" }, 404);
      const uData = snap.data() as UnitInfo;
      const latFixed = Number(lat.toFixed(6));
      const lngFixed = Number(lng.toFixed(6));
      await ref.update({ lat: latFixed, lng: lngFixed, lokasiDiperbarui: now });
      await appendAuditServer(
        user,
        "ubah_lokasi_unit",
        targetUnitId,
        `Titik lokasi unit ${uData.nama} disimpan (${latFixed}, ${lngFixed})`,
      );
      return jsonNoStore({
        ok: true,
        message: `Lokasi unit "${uData.nama}" berhasil disimpan (${latFixed}, ${lngFixed}).`,
      });
    }

    // 1. CREATE ACCOUNT (bendahara, terisolasi per unit)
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
        const counterRef = db.collection("counters").doc(`rekening-${unitCode}`);
        const seq = await db.runTransaction(async (tx) => {
          const snap = await tx.get(counterRef);
          const next = (snap.exists ? Number(snap.data()?.lastSeq || 0) : 0) + 1;
          tx.set(counterRef, { lastSeq: next }, { merge: true });
          return next;
        });
        loginId = generateAccountNumber(unitCode, seq);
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
        unitId,
        unitCode,
        isInduk: role === "bendahara" ? Boolean(user.isInduk) && unitId === APP_CONFIG.unitId : false,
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

    // 2. IMPORT NASABAH BATCH EXCEL (bendahara, auto-merge lintas unit by nama + no_hp)
    if (action === "import_nasabah_batch") {
      if (user.role !== "bendahara") return forbidden();
      const rows = Array.isArray(payload.rows)
        ? (payload.rows as { nama?: string; noHp?: string; unitDaftar?: string }[])
        : [];

      const [unitsSnap, allNasabahSnap] = await Promise.all([
        db.collection("units").get(),
        db.collection("users").where("role", "==", "nasabah").get(),
      ]);
      const allUnits = unitsSnap.docs.map((d) => ({ ...(d.data() as UnitInfo), id: d.id }));
      const resolveUnit = (label?: string): { id: string; code: string; nama: string } => {
        const clean = String(label ?? "").trim().toLowerCase();
        if (clean) {
          const hit = allUnits.find(
            (u) =>
              u.id.toLowerCase() === clean ||
              u.unitCode.toLowerCase() === clean ||
              u.nama.toLowerCase() === clean ||
              u.nama.toLowerCase().includes(clean),
          );
          if (hit) return { id: hit.id, code: hit.unitCode, nama: hit.nama };
        }
        const own = allUnits.find((u) => u.id === unitId);
        return { id: unitId, code: own?.unitCode ?? unitCode, nama: own?.nama ?? APP_CONFIG.unitName };
      };

      const mergeMap = new Map<string, UserAccount>();
      for (const d of allNasabahSnap.docs) {
        const data = d.data() as UserAccount;
        const key = buildMergeKey(data.nama ?? "", data.noHp);
        if (key && !mergeMap.has(key)) mergeMap.set(key, { ...data, uid: d.id });
      }
      const sameUnitNames = new Set(
        allNasabahSnap.docs
          .map((d) => d.data() as UserAccount)
          .filter((u) => u.unitId === unitId)
          .map((u) => String(u.nama ?? "").trim().toLowerCase()),
      );

      const created: { nama: string; noRekening: string; tempPassword: string; unitDaftar: string; noHp?: string }[] = [];
      let mergedCount = 0;

      for (const raw of rows) {
        const cleanName = String(raw.nama ?? "").trim();
        if (!cleanName) continue;
        const noHp = String(raw.noHp ?? "").trim() || undefined;
        const target = resolveUnit(raw.unitDaftar);
        if (!user.isInduk && target.id !== unitId) {
          target.id = unitId;
          target.code = unitCode;
        }

        const key = buildMergeKey(cleanName, noHp);
        if (key && mergeMap.has(key)) {
          const existing = mergeMap.get(key)!;
          const nextUnitIds = Array.from(new Set([...(existing.unitIds ?? [existing.unitId]), target.id]));
          if (!existing.unitIds?.includes(target.id) && existing.unitId !== target.id) {
            await db.collection("users").doc(existing.uid).update({
              unitIds: nextUnitIds,
              statusUpdatedAt: now,
            });
            existing.unitIds = nextUnitIds;
            mergedCount += 1;
          }
          continue;
        }

        if (!key && sameUnitNames.has(cleanName.toLowerCase())) continue;
        if (!key) sameUnitNames.add(cleanName.toLowerCase());

        const counterRef = db.collection("counters").doc(`rekening-${target.code}`);
        const seq = await db.runTransaction(async (tx) => {
          const snap = await tx.get(counterRef);
          const next = (snap.exists ? Number(snap.data()?.lastSeq || 0) : 0) + 1;
          tx.set(counterRef, { lastSeq: next }, { merge: true });
          return next;
        });
        const noRekening = generateAccountNumber(target.code, seq);
        const tempPassword = randPin();

        const authRecord = await auth.createUser({
          email: toInternalAuthEmail(noRekening),
          password: tempPassword,
          displayName: cleanName,
        });
        const newUser: Record<string, unknown> = {
          uid: authRecord.uid,
          unitId: target.id,
          unitIds: [target.id],
          unitCode: target.code,
          isInduk: false,
          nama: cleanName,
          role: "nasabah",
          noRekening,
          ...(noHp ? { noHp } : {}),
          saldo: 0,
          saldoByUnit: { [target.id]: 0 },
          statusAkun: "aktif",
          mustChangePassword: true,
          createdAt: now,
          statusUpdatedAt: now,
        };
        const batch = db.batch();
        batch.set(db.collection("users").doc(authRecord.uid), newUser);
        batch.set(db.collection("auth_aliases").doc(noRekening.toLowerCase()), {
          uid: authRecord.uid,
          role: "nasabah",
          statusAkun: "aktif",
        });
        await batch.commit();
        if (key) mergeMap.set(key, newUser as unknown as UserAccount);
        created.push({ nama: cleanName, noRekening, tempPassword, unitDaftar: target.nama, noHp });
      }

      if (created.length === 0 && mergedCount === 0) {
        return jsonNoStore({ ok: false, message: "Tidak ada data nasabah baru atau penggabungan yang perlu diproses.", created: [], merged: 0 }, 400);
      }
      await appendAuditServer(
        user,
        "import_nasabah",
        "batch-excel",
        `Import massal Excel: ${created.length} akun baru, ${mergedCount} digabung lintas unit`,
      );
      return jsonNoStore({
        ok: true,
        message: `${created.length} nasabah baru dibuat${mergedCount > 0 ? `, ${mergedCount} digabung ke akun terpusat` : ""}.`,
        created,
        merged: mergedCount,
      });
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
      if (target.unitId !== unitId) return forbidden("Tidak dapat mengubah akun unit lain");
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
      if (target.unitId !== unitId && !user.isInduk) return forbidden("Tidak dapat mereset akun unit lain");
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
      if (cat.unitId !== unitId) return forbidden("Tidak dapat mengubah harga unit lain");

      const updateDate = tanggalISO ? new Date(`${tanggalISO}T09:00:00+07:00`) : new Date();
      const fridayISO = toISODate(getFridayOfWeek(updateDate));
      const phRef = db.collection("riwayat_harga").doc();
      const batch = db.batch();
      batch.update(catRef, { hargaPerKg: newPrice, updatedAt: updateDate.toISOString() });
      batch.set(phRef, {
        id: phRef.id,
        unitId,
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
      const slug = `${unitId}--${nama.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kategori"}`;
      const existing = await db.collection("kategori_sampah").doc(slug).get();
      const id = existing.exists ? `${slug}-${Date.now().toString(36)}` : slug;
      const fridayISO = toISODate(getFridayOfWeek(new Date()));
      const phRef = db.collection("riwayat_harga").doc();
      const batch = db.batch();
      batch.set(db.collection("kategori_sampah").doc(id), {
        id,
        unitId,
        nama,
        satuan: "kg",
        hargaPerKg,
        updatedAt: now,
      });
      batch.set(phRef, {
        id: phRef.id,
        unitId,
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
      if (snap.data()?.unitId !== unitId) return forbidden("Tidak dapat mengubah kategori unit lain");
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
      if (snap.data()?.unitId !== unitId) return forbidden("Tidak dapat menghapus kategori unit lain");
      const depSnap = await db.collection("transaksi_setor").where("unitId", "==", unitId).get();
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

      const catSnap = await db.collection("kategori_sampah").where("unitId", "==", unitId).get();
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
        const allowedUnits = n.unitIds ?? [n.unitId];
        if (!allowedUnits.includes(unitId)) throw new Error("INACTIVE");

        const prevSaldoByUnit: Record<string, number> = n.saldoByUnit
          ? { ...n.saldoByUnit }
          : { [n.unitId]: n.saldo };
        prevSaldoByUnit[unitId] = (prevSaldoByUnit[unitId] ?? 0) + calc.bagianNasabah;

        const txData: DepositTransaction = {
          id: txRef.id,
          unitId,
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
        t.update(nasabahRef, {
          saldo: n.saldo + txData.bagianNasabah,
          saldoByUnit: prevSaldoByUnit,
          unitIds: Array.from(new Set([...allowedUnits, unitId])),
        });
        t.set(kasRef, {
          id: kasRef.id,
          unitId,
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
      void sendPushToUser(nasabahId, {
        title: "Setoran Sampah Tercatat",
        body: `Tabungan Anda bertambah Rp ${savedTx.txData.bagianNasabah.toLocaleString("id-ID")}.`,
        url: "/nasabah",
      });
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
        unitId,
        nasabahId: user.uid,
        nominal: user.saldo,
        status: "menunggu",
        sumber: "nasabah",
        catatan,
        diajukanPada: now,
      });
      await appendAuditServer(user, "ajukan_tarik_tunai", wdRef.id, `${user.nama} mengajukan tarik tunai penuh Rp ${user.saldo}`);
      void sendPushToUnitRole(unitId, "bendahara", {
        title: "Pengajuan Tarik Tunai Baru",
        body: `${user.nama} mengajukan tarik tunai penuh Rp ${user.saldo.toLocaleString("id-ID")}.`,
        url: "/bendahara",
      });
      return jsonNoStore({ ok: true, message: "Pengajuan terkirim ke bendahara. Saldo menjadi Rp 0 setelah disetujui." });
    }

    if (action === "approve_withdrawal") {
      if (user.role !== "bendahara") return forbidden();
      const confirmPassword = String(payload.confirmPassword ?? "");
      if (!(await verifyBendaharaPassword(user, confirmPassword))) {
        return jsonNoStore({ ok: false, message: "Password bendahara salah. Pencairan dibatalkan." }, 401);
      }
      const withdrawalId = String(payload.withdrawalId ?? "");
      const wdRef = db.collection("tarik_tunai").doc(withdrawalId);
      const result = await db.runTransaction(async (t) => {
        const wSnap = await t.get(wdRef);
        if (!wSnap.exists || wSnap.data()?.status !== "menunggu") throw new Error("INVALID_WD");
        const wData = wSnap.data()!;
        const nasabahId = String(wData.nasabahId ?? "");
        const nRef = db.collection("users").doc(nasabahId);
        const nSnap = await t.get(nRef);
        if (!nSnap.exists) throw new Error("NOT_FOUND");
        const n = nSnap.data() as UserAccount;
        const allowedUnits = n.unitIds ?? [n.unitId];
        if (wData.unitId !== unitId && !allowedUnits.includes(unitId)) throw new Error("WRONG_UNIT");
        if (!allowedUnits.includes(unitId)) throw new Error("WRONG_UNIT");
        const zeroMap: Record<string, number> = {};
        for (const k of Object.keys(n.saldoByUnit ?? { [n.unitId]: n.saldo })) zeroMap[k] = 0;
        t.update(wdRef, { nominal: n.saldo, status: "disetujui", diprosesOleh: user.uid, diprosesPada: now });
        t.update(nRef, { saldo: 0, saldoByUnit: zeroMap });
        return { nama: n.nama, nominal: n.saldo, nasabahId };
      });
      await appendAuditServer(user, "setujui_tarik_tunai", withdrawalId, `Tarik tunai penuh ${result.nama} disetujui: Rp ${result.nominal} (saldo menjadi Rp 0)`);
      void sendPushToUser(result.nasabahId, {
        title: "Tarik Tunai Disetujui",
        body: `Penarikan penuh Rp ${result.nominal.toLocaleString("id-ID")} disetujui. Saldo sekarang Rp 0.`,
        url: "/nasabah",
      });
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
      if (wSnap.data()?.unitId !== unitId) {
        return forbidden("Bendahara hanya dapat memproses pengajuan di unitnya sendiri.");
      }
      await wdRef.update({
        status: "ditolak",
        catatan: alasan ? `${wSnap.data()?.catatan ?? ""} | Ditolak: ${alasan}` : wSnap.data()?.catatan ?? "",
        diprosesOleh: user.uid,
        diprosesPada: now,
      });
      await appendAuditServer(user, "tolak_tarik_tunai", withdrawalId, `Pengajuan tarik tunai ditolak: ${alasan || "-"}`);
      const targetUid = String(wSnap.data()?.nasabahId ?? "");
      if (targetUid) {
        void sendPushToUser(targetUid, {
          title: "Pengajuan Tarik Tunai Ditolak",
          body: alasan ? `Alasan: ${alasan}` : "Silakan hubungi bendahara unit untuk informasi lanjut.",
          url: "/nasabah",
        });
      }
      return jsonNoStore({ ok: true, message: "Pengajuan ditolak" });
    }

    if (action === "direct_withdrawal") {
      if (user.role !== "bendahara") return forbidden();
      const confirmPassword = String(payload.confirmPassword ?? "");
      if (!(await verifyBendaharaPassword(user, confirmPassword))) {
        return jsonNoStore({ ok: false, message: "Password bendahara salah. Pencairan dibatalkan." }, 401);
      }
      const nasabahId = String(payload.nasabahId ?? "");
      const catatan = String(payload.catatan ?? "").trim() || "Tarik tunai langsung (lapor ke bendahara)";
      const nRef = db.collection("users").doc(nasabahId);
      const wdRef = db.collection("tarik_tunai").doc();
      const result = await db.runTransaction(async (t) => {
        const nSnap = await t.get(nRef);
        if (!nSnap.exists) throw new Error("NOT_FOUND");
        const n = nSnap.data() as UserAccount;
        const allowedUnits = n.unitIds ?? [n.unitId];
        if (!allowedUnits.includes(unitId)) throw new Error("WRONG_UNIT");
        if (n.saldo <= 0) throw new Error("ZERO_SALDO");
        t.set(wdRef, {
          id: wdRef.id,
          unitId,
          nasabahId,
          nominal: n.saldo,
          status: "disetujui",
          sumber: "bendahara",
          catatan,
          diajukanPada: now,
          diprosesOleh: user.uid,
          diprosesPada: now,
        });
        const zeroMap: Record<string, number> = {};
        for (const k of Object.keys(n.saldoByUnit ?? { [n.unitId]: n.saldo })) zeroMap[k] = 0;
        t.update(nRef, { saldo: 0, saldoByUnit: zeroMap });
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
          unitId,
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
      await kRef.set({ id: kRef.id, unitId, tipe, nominal, keterangan, tanggal: now, dibuatOleh: user.uid });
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
        unitId,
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

    if (action === "save_collector") {
      if (user.role !== "bendahara") return forbidden();
      const id = String(payload.id ?? "").trim();
      const nama = String(payload.nama ?? "").trim();
      const alamat = String(payload.alamat ?? "").trim();
      const noHp = String(payload.noHp ?? "").trim() || undefined;
      const catatan = String(payload.catatan ?? "").trim() || undefined;
      const rawPrices = (payload.hargaSampah ?? {}) as Record<string, unknown>;
      if (!nama || !alamat) {
        return jsonNoStore({ ok: false, message: "Nama dan alamat pengepul wajib diisi" }, 400);
      }
      const hargaSampah: Record<string, number> = {};
      for (const [k, v] of Object.entries(rawPrices)) {
        const num = Number(v);
        if (Number.isFinite(num) && num > 0) hargaSampah[k] = Math.round(num);
      }
      const ref = id ? db.collection("pengepul").doc(id) : db.collection("pengepul").doc();
      if (id) {
        const existing = await ref.get();
        if (!existing.exists || existing.data()?.unitId !== unitId) {
          return jsonNoStore({ ok: false, message: "Data pengepul tidak ditemukan" }, 404);
        }
      }
      await ref.set({
        id: ref.id,
        unitId,
        nama,
        alamat,
        ...(noHp ? { noHp } : {}),
        hargaSampah,
        ...(catatan ? { catatan } : {}),
        updatedAt: now,
      });
      await appendAuditServer(user, "simpan_pengepul", ref.id, `${id ? "Perbarui" : "Tambah"} pengepul ${nama}`);
      return jsonNoStore({ ok: true, message: id ? `Data pengepul "${nama}" diperbarui.` : `Pengepul "${nama}" ditambahkan.` });
    }

    if (action === "delete_collector") {
      if (user.role !== "bendahara") return forbidden();
      const id = String(payload.id ?? "").trim();
      if (!id) return jsonNoStore({ ok: false, message: "ID pengepul tidak valid" }, 400);
      const ref = db.collection("pengepul").doc(id);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.unitId !== unitId) {
        return jsonNoStore({ ok: false, message: "Data pengepul tidak ditemukan" }, 404);
      }
      const nama = String(snap.data()?.nama ?? id);
      await ref.delete();
      await appendAuditServer(user, "hapus_pengepul", id, `Hapus pengepul ${nama}`);
      return jsonNoStore({ ok: true, message: `Pengepul "${nama}" dihapus.` });
    }

    return jsonNoStore({ ok: false, message: `Aksi tidak dikenal: ${action}` }, 400);
  } catch (err) {
    const code = err instanceof Error ? err.message : "ERROR";
    if (code === "NOT_FOUND") return jsonNoStore({ ok: false, message: "Data tidak ditemukan" }, 404);
    if (code === "INACTIVE") return jsonNoStore({ ok: false, message: "Akun nasabah tidak aktif" }, 400);
    if (code === "ZERO_SALDO") return jsonNoStore({ ok: false, message: "Saldo nasabah sudah Rp 0" }, 400);
    if (code === "INVALID_WD") return jsonNoStore({ ok: false, message: "Pengajuan tarik tunai tidak valid" }, 400);
    if (code === "WRONG_UNIT") return forbidden("Bendahara hanya dapat mencairkan nasabah yang terhubung ke unitnya sendiri.");
    return jsonNoStore({ ok: false, message: "Terjadi kesalahan server" }, 500);
  }
}
