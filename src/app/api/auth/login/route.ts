import { NextRequest } from "next/server";
import {
  appendAuditServer,
  getSessionMaxAgeSeconds,
  jsonNoStore,
  sanitizeUser,
  SESSION_COOKIE_NAME,
} from "@/lib/auth-session";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured, toInternalAuthEmail } from "@/lib/firebase-admin";
import type { UserAccount } from "@/lib/types";

const UNIFIED_ERR = "Nomor rekening/username atau password salah";

export async function POST(req: NextRequest) {
  if (!isFirebaseAdminConfigured()) {
    return jsonNoStore({ ok: false, message: "Backend Firebase belum dikonfigurasi." }, 503);
  }

  let body: { identifier?: string; password?: string; mode?: "nasabah" | "pengurus" };
  try {
    body = await req.json();
  } catch {
    return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 400);
  }

  const identifier = (body.identifier ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const mode = body.mode === "pengurus" ? "pengurus" : "nasabah";
  if (!identifier || !password) return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 401);

  const apiKey = (process.env.FIREBASE_WEB_API_KEY || process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "");
  if (!apiKey) {
    return jsonNoStore({ ok: false, message: "FIREBASE_WEB_API_KEY belum tersedia." }, 503);
  }

  try {
    const db = getAdminDb();
    const aliasSnap = await db.collection("auth_aliases").doc(identifier).get();
    if (!aliasSnap.exists) return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 401);

    const alias = aliasSnap.data() as { uid: string; role: string; statusAkun: string };
    if (alias.statusAkun !== "aktif") return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 401);
    if (mode === "nasabah" && alias.role !== "nasabah") return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 401);
    if (mode === "pengurus" && alias.role !== "bendahara" && alias.role !== "petugas") {
      return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 401);
    }

    const email = toInternalAuthEmail(identifier);
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    );
    if (!verifyRes.ok) return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 401);

    const authData = (await verifyRes.json()) as { idToken: string; localId: string };
    const userSnap = await db.collection("users").doc(authData.localId).get();
    if (!userSnap.exists) return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 401);
    const user = { ...(userSnap.data() as UserAccount), uid: userSnap.id };
    if (user.statusAkun !== "aktif") return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 401);

    const maxAgeSec = getSessionMaxAgeSeconds(user.role);
    const sessionCookie = await getAdminAuth().createSessionCookie(authData.idToken, {
      expiresIn: maxAgeSec * 1000,
    });

    await appendAuditServer(
      user,
      "login",
      user.uid,
      `${user.nama} masuk ke sistem (${user.noRekening ?? `@${user.username}`})`,
    );

    const res = jsonNoStore({ ok: true, message: "Login berhasil", user: sanitizeUser(user) });
    res.cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: maxAgeSec,
    });
    return res;
  } catch (err) {
    console.error("LOGIN_ERR:", err instanceof Error ? err.message : String(err));
    return jsonNoStore({ ok: false, message: UNIFIED_ERR }, 401);
  }
}
