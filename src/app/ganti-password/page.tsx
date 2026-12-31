"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { useStore } from "@/lib/store";

export default function GantiPasswordPage() {
  const { currentUser, hydrated, changePassword, logout } = useStore();
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (hydrated && !currentUser) router.replace("/login");
  }, [hydrated, currentUser, router]);

  if (!currentUser) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (newPassword.trim().length < 6) {
      setError("Password baru minimal 6 karakter");
      return;
    }
    if (newPassword !== confirm) {
      setError("Konfirmasi password tidak sama");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await changePassword(newPassword);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      router.replace(`/${currentUser!.role}`);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f6f8f4] p-4">
      <section className="w-full max-w-md bg-white border border-[#e1e7db] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-lg bg-[#ecf3e5] text-[#487126] flex items-center justify-center">
            <KeyRound className="w-5 h-5" aria-hidden={true} />
          </div>
          <div>
            <h1 className="text-base font-bold text-[#1f3318]">Wajib Ganti Password</h1>
            <p className="text-xs text-[#525e4c]">Login pertama untuk {currentUser.nama}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="pw-new" className="block text-xs font-semibold">Password Baru</label>
            <div className="relative">
              <input
                id="pw-new"
                type={showNew ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full pl-3.5 pr-12 py-2.5 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                placeholder="Minimal 6 karakter"
                required
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? "Sembunyikan password baru" : "Tampilkan password baru"}
                className="absolute right-0 top-0 bottom-0 px-3 flex items-center justify-center text-[#525e4c] hover:text-[#487126] min-w-[44px]"
              >
                {showNew ? <EyeOff className="w-4 h-4" aria-hidden={true} /> : <Eye className="w-4 h-4" aria-hidden={true} />}
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="pw-confirm" className="block text-xs font-semibold">Ulangi Password Baru</label>
            <div className="relative">
              <input
                id="pw-confirm"
                type={showConfirm ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full pl-3.5 pr-12 py-2.5 text-sm border border-[#cdd6c5] rounded-lg min-h-[44px]"
                placeholder="Ulangi password baru"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? "Sembunyikan konfirmasi password" : "Tampilkan konfirmasi password"}
                className="absolute right-0 top-0 bottom-0 px-3 flex items-center justify-center text-[#525e4c] hover:text-[#487126] min-w-[44px]"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" aria-hidden={true} /> : <Eye className="w-4 h-4" aria-hidden={true} />}
              </button>
            </div>
          </div>
          {error && <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">{error}</p>}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] disabled:opacity-75 text-white text-sm font-semibold min-h-[46px] flex items-center justify-center gap-2"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden={true} />}
            {isSubmitting ? "Menyimpan password..." : "Simpan & Lanjutkan"}
          </button>
          <button
            type="button"
            onClick={async () => { await logout(); router.replace("/login"); }}
            className="w-full py-2 px-4 rounded-lg border border-[#e1e7db] text-xs font-medium text-[#525e4c] min-h-[40px]"
          >
            Batal &amp; Keluar
          </button>
        </form>
      </section>
    </main>
  );
}
