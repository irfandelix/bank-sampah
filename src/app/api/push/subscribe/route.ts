import crypto from "crypto";
import { NextRequest } from "next/server";
import { getSessionUser, jsonNoStore, unauthorized } from "@/lib/auth-session";
import { getAdminDb } from "@/lib/firebase-admin";

function tokenDocId(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex").slice(0, 32);
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  let body: { token?: string };
  try {
    body = await req.json();
  } catch {
    return jsonNoStore({ ok: false, message: "Format tidak valid" }, 400);
  }
  const token = String(body.token ?? "").trim();
  if (token.length < 20) {
    return jsonNoStore({ ok: false, message: "Token notifikasi tidak valid" }, 400);
  }

  const db = getAdminDb();
  await db.collection("push_tokens").doc(tokenDocId(token)).set({
    token,
    uid: user.uid,
    unitId: user.unitId,
    role: user.role,
    updatedAt: new Date().toISOString(),
  });
  return jsonNoStore({ ok: true, message: "Notifikasi perangkat diaktifkan" });
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  let body: { token?: string };
  try {
    body = await req.json();
  } catch {
    return jsonNoStore({ ok: false, message: "Format tidak valid" }, 400);
  }
  const token = String(body.token ?? "").trim();
  if (!token) return jsonNoStore({ ok: true });

  const db = getAdminDb();
  await db.collection("push_tokens").doc(tokenDocId(token)).delete();
  return jsonNoStore({ ok: true, message: "Notifikasi perangkat dimatikan" });
}
