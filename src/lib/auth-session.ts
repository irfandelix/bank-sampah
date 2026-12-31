import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { APP_CONFIG } from "./config";
import { getAdminAuth, getAdminDb, isFirebaseAdminConfigured } from "./firebase-admin";
import type { Role, UserAccount } from "./types";

export const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || "__session";

export function getSessionMaxAgeSeconds(role: Role): number {
  if (role === "nasabah") {
    return Number.parseInt(process.env.SESSION_COOKIE_NASABAH_SECONDS || "", 10) || APP_CONFIG.session.nasabahIdleMinutes * 60;
  }
  return Number.parseInt(process.env.SESSION_COOKIE_STAFF_SECONDS || "", 10) || APP_CONFIG.session.staffIdleMinutes * 60;
}

export async function getSessionUser(): Promise<UserAccount | null> {
  if (!isFirebaseAdminConfigured()) return null;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) return null;

  try {
    const decoded = await getAdminAuth().verifySessionCookie(sessionCookie, true);
    const snap = await getAdminDb().collection("users").doc(decoded.uid).get();
    if (!snap.exists) return null;
    const data = snap.data() as UserAccount;
    if (data.statusAkun !== "aktif") return null;
    return { ...data, uid: snap.id, passwordDemo: "" };
  } catch (err) {
    console.error("SESSION_ERR:", err instanceof Error ? err.message : String(err));
    return null;
  }
}

export function unauthorized(message = "Sesi tidak valid atau telah berakhir") {
  return NextResponse.json(
    { ok: false, message },
    { status: 401, headers: { "Cache-Control": "no-store, private" } },
  );
}

export function forbidden(message = "Akses ditolak") {
  return NextResponse.json(
    { ok: false, message },
    { status: 403, headers: { "Cache-Control": "no-store, private" } },
  );
}

export function jsonNoStore(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, private" },
  });
}

export async function appendAuditServer(
  actor: Pick<UserAccount, "uid" | "role">,
  action: string,
  targetId: string,
  summary: string,
) {
  const db = getAdminDb();
  const ref = db.collection("audit_logs").doc();
  await ref.set({
    id: ref.id,
    unitId: APP_CONFIG.unitId,
    actorUid: actor.uid,
    actorRole: actor.role,
    action,
    targetId,
    summary,
    timestamp: new Date().toISOString(),
  });
}

export function sanitizeUser(u: UserAccount): UserAccount {
  return { ...u, passwordDemo: "" };
}
