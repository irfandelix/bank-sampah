import { appendAuditServer, getSessionUser, jsonNoStore, SESSION_COOKIE_NAME } from "@/lib/auth-session";
import { getAdminAuth, isFirebaseAdminConfigured } from "@/lib/firebase-admin";

export async function POST() {
  if (isFirebaseAdminConfigured()) {
    const user = await getSessionUser();
    if (user) {
      try {
        await getAdminAuth().revokeRefreshTokens(user.uid);
        await appendAuditServer(user, "logout", user.uid, `${user.nama} keluar dari sistem`);
      } catch {
        // Tetap hapus cookie walau pencabutan gagal
      }
    }
  }
  const res = jsonNoStore({ ok: true, message: "Logout berhasil" });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return res;
}
