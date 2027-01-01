import { NextResponse } from "next/server";
import { forbidden, getSessionUser, unauthorized } from "@/lib/auth-session";
import { getAdminDb } from "@/lib/firebase-admin";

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

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  if (user.role !== "bendahara" || !user.isInduk) {
    return forbidden("Hanya Bendahara Pusat DLH yang dapat mengunduh backup penuh.");
  }

  const db = getAdminDb();
  const dateKey = new Date().toISOString().slice(0, 10);
  const payload: Record<string, unknown[]> = {};

  for (const col of BACKUP_COLLECTIONS) {
    const snap = await db.collection(col).get();
    payload[col] = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  const json = JSON.stringify({ exportedAt: new Date().toISOString(), collections: payload }, null, 2);
  return new NextResponse(json, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="backup-bank-sampah-${dateKey}.json"`,
      "Cache-Control": "no-store, private",
    },
  });
}
