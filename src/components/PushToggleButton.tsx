"use client";

import { useState, useSyncExternalStore } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";

const TOKEN_STORAGE_KEY = "bank-sampah-fcm-token";
const noopSubscribe = () => () => {};

function getPushSupportSnapshot(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "Notification" in window &&
    "PushManager" in window
  );
}

function getPushEnabledSnapshot(): boolean {
  return (
    getPushSupportSnapshot() &&
    Notification.permission === "granted" &&
    Boolean(window.localStorage.getItem(TOKEN_STORAGE_KEY))
  );
}

export function PushToggleButton({ compact = false }: { compact?: boolean }) {
  const supported = useSyncExternalStore(noopSubscribe, getPushSupportSnapshot, () => false);
  const initialEnabled = useSyncExternalStore(noopSubscribe, getPushEnabledSnapshot, () => false);
  const [enabledOverride, setEnabledOverride] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const enabled = enabledOverride ?? initialEnabled;
  const setEnabled = setEnabledOverride;

  if (!supported) return null;

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setNote("");
    try {
      if (enabled) {
        const oldToken = window.localStorage.getItem(TOKEN_STORAGE_KEY);
        if (oldToken) {
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: oldToken }),
          });
          window.localStorage.removeItem(TOKEN_STORAGE_KEY);
        }
        setEnabled(false);
        setNote("Notifikasi dimatikan.");
        return;
      }

      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setNote("Izin notifikasi ditolak di browser.");
        return;
      }

      const cfgRes = await fetch("/api/push/config", { cache: "no-store" });
      if (!cfgRes.ok) {
        setNote("Masuk ulang untuk mengaktifkan notifikasi.");
        return;
      }
      const cfg = await cfgRes.json();
      if (!cfg?.ok || !cfg.firebaseConfig?.apiKey || !cfg.vapidKey) {
        setNote("Konfigurasi push server belum lengkap.");
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const { initializeApp, getApps } = await import("firebase/app");
      const { getMessaging, getToken } = await import("firebase/messaging");
      const app = getApps().length > 0 ? getApps()[0] : initializeApp(cfg.firebaseConfig);
      const messaging = getMessaging(app);
      const token = await getToken(messaging, {
        vapidKey: cfg.vapidKey,
        serviceWorkerRegistration: reg,
      });
      if (!token) {
        setNote("Gagal mendapatkan token notifikasi.");
        return;
      }

      const saveRes = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!saveRes.ok) {
        setNote("Gagal menyimpan izin notifikasi.");
        return;
      }
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
      setEnabled(true);
      setNote("Notifikasi aktif.");
    } catch {
      setNote("Browser ini belum mendukung notifikasi PWA.");
    } finally {
      setBusy(false);
    }
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        title={note || (enabled ? "Notifikasi aktif (klik untuk matikan)" : "Aktifkan notifikasi PWA")}
        aria-label={enabled ? "Matikan notifikasi" : "Aktifkan notifikasi"}
        className={`p-2 rounded-lg border min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors ${
          enabled
            ? "bg-[#ecf3e5] border-[#cddbc0] text-[#487126]"
            : "bg-white border-[#e1e7db] text-[#525e4c] hover:bg-[#f1f5ec]"
        }`}
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden={true} /> : enabled ? <Bell className="w-4 h-4" aria-hidden={true} /> : <BellOff className="w-4 h-4" aria-hidden={true} />}
      </button>
    );
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border min-h-[40px] transition-colors ${
          enabled
            ? "bg-[#ecf3e5] border-[#cddbc0] text-[#3a5c1e]"
            : "bg-white border-[#e1e7db] text-[#525e4c] hover:bg-[#f1f5ec]"
        }`}
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden={true} /> : enabled ? <Bell className="w-3.5 h-3.5" aria-hidden={true} /> : <BellOff className="w-3.5 h-3.5" aria-hidden={true} />}
        <span>{enabled ? "Notifikasi Aktif" : "Aktifkan Notifikasi"}</span>
      </button>
      {note && <p className="text-[11px] text-[#525e4c] text-center">{note}</p>}
    </div>
  );
}
