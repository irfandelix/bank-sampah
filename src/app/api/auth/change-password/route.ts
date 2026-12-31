import { NextRequest } from "next/server";
import { appendAuditServer, getSessionUser, jsonNoStore, unauthorized } from "@/lib/auth-session";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  let body: { newPassword?: string };
  try {
    body = await req.json();
  } catch {
    return jsonNoStore({ ok: false, message: "Permintaan tidak valid" }, 400);
  }

  const newPassword = (body.newPassword ?? "").trim();
  if (newPassword.length < 6) {
    return jsonNoStore({ ok: false, message: "Password baru minimal 6 karakter" }, 400);
  }

  await getAdminAuth().updateUser(user.uid, { password: newPassword });
  await getAdminDb().collection("users").doc(user.uid).update({ mustChangePassword: false });
  await appendAuditServer(user, "ganti_password", user.uid, `${user.nama} memperbarui password`);

  return jsonNoStore({ ok: true, message: "Password berhasil diperbarui" });
}
