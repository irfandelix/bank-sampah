import { NextRequest } from "next/server";
import { jsonNoStore } from "@/lib/auth-session";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase-admin";

const BACKUP_COLLECTIONS = [
  "units",
  "users",
  "kategori_sampah",
  "riwayat_harga",
  "transaksi_setor",
  "tarik_tunai",
  "jurnal_penyesuaian",
  "buku_kas",
  "jual_pengepul",
  "pengepul",
  "audit_logs",
] as const;

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return jsonNoStore({ ok: false, message: "CRON_SECRET belum dikonfigurasi di server." }, 503);
  }
  const authHeader = req.headers.get("authorization") ?? "";
  if (authHeader !== `Bearer ${cronSecret}`) {
    return jsonNoStore({ ok: false, message: "Tidak diizinkan." }, 401);
  }
  if (!isFirebaseAdminConfigured()) {
    return jsonNoStore({ ok: false, message: "Firebase belum dikonfigurasi." }, 503);
  }

  const db = getAdminDb();
  const dateKey = new Date().toISOString().slice(0, 10);
  const backupRef = db.collection("backups").doc(dateKey);
  const counts: Record<string, number> = {};

  for (const col of BACKUP_COLLECTIONS) {
    const snap = await db.collection(col).get();
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    counts[col] = rows.length;
    await backupRef.collection("collections").doc(col).set({
      collection: col,
      count: rows.length,
      dataJson: JSON.stringify(rows),
      backedUpAt: new Date().toISOString(),
    });
  }

  await backupRef.set({
    dateKey,
    counts,
    createdAt: new Date().toISOString(),
  });

  return jsonNoStore({ ok: true, dateKey, counts });
}
