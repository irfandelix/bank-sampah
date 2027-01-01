import { getSessionUser, jsonNoStore, unauthorized } from "@/lib/auth-session";

// Public web config untuk FCM client SDK tanpa membutuhkan NEXT_PUBLIC_* di Vercel
const PUBLIC_VAPID_KEY_FALLBACK =
  "BC4IPGA_wKPufQq2LH6R1HUOXtSUOkKHFq_72FR8Q8_RrlL4jkHltieAg_vRysxrNn9Ql0wJ8hphlbm-nm2Egzs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorized();

  return jsonNoStore({
    ok: true,
    vapidKey: process.env.FIREBASE_VAPID_KEY?.trim() || PUBLIC_VAPID_KEY_FALLBACK,
    firebaseConfig: {
      apiKey: process.env.FIREBASE_WEB_API_KEY?.trim() || "",
      authDomain: "bank-sampah-dlh-sragen.firebaseapp.com",
      projectId: process.env.FIREBASE_PROJECT_ID?.trim() || "bank-sampah-dlh-sragen",
      messagingSenderId: "316983253133",
      appId: "1:316983253133:web:307ff95cef0c44bf876ac4",
    },
  });
}
