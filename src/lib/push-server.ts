import { getAdminDb, getAdminMessaging } from "./firebase-admin";

interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

async function dispatchToTokens(tokenDocs: { id: string; token: string }[], payload: PushPayload) {
  if (tokenDocs.length === 0) return;
  try {
    const messaging = getAdminMessaging();
    const res = await messaging.sendEachForMulticast({
      tokens: tokenDocs.map((t) => t.token),
      notification: { title: payload.title, body: payload.body },
      data: { url: payload.url ?? "/" },
      webpush: {
        notification: {
          title: payload.title,
          body: payload.body,
          icon: "/logo-dlh.jpg",
          badge: "/logo-dlh.jpg",
        },
        fcmOptions: { link: payload.url ?? "/" },
      },
    });
    const db = getAdminDb();
    await Promise.all(
      res.responses.map(async (r, idx) => {
        if (!r.success) {
          const code = r.error?.code ?? "";
          if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") {
            await db.collection("push_tokens").doc(tokenDocs[idx].id).delete().catch(() => {});
          }
        }
      }),
    );
  } catch {
    // Jangan pernah gagalkan transaksi utama hanya karena push gagal
  }
}

export async function sendPushToUser(uid: string, payload: PushPayload) {
  const db = getAdminDb();
  const snap = await db.collection("push_tokens").where("uid", "==", uid).get();
  await dispatchToTokens(
    snap.docs.map((d) => ({ id: d.id, token: String(d.data().token ?? "") })).filter((t) => t.token),
    payload,
  );
}

export async function sendPushToUnitRole(unitId: string, role: "bendahara" | "petugas", payload: PushPayload) {
  const db = getAdminDb();
  const snap = await db
    .collection("push_tokens")
    .where("unitId", "==", unitId)
    .where("role", "==", role)
    .get();
  await dispatchToTokens(
    snap.docs.map((d) => ({ id: d.id, token: String(d.data().token ?? "") })).filter((t) => t.token),
    payload,
  );
}
