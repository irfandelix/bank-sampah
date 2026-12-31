"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";
import { useStore } from "@/lib/store";

export default function LoginPage() {
  const { login, state, hydrated, isLiveFirebase, sessionMessage, clearSessionMessage } = useStore();
  const router = useRouter();
  const [mode, setMode] = useState<"nasabah" | "pengurus">("nasabah");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setError("");
    clearSessionMessage();
    setIsSubmitting(true);
    try {
      const res = await login(identifier, password, mode);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      const logged = res.user ?? state.users.find((u) =>
        mode === "nasabah"
          ? u.role === "nasabah" && u.noRekening?.toLowerCase() === identifier.trim().toLowerCase()
          : (u.role === "bendahara" || u.role === "petugas") &&
            u.username?.toLowerCase() === identifier.trim().toLowerCase(),
      );
      if (logged?.mustChangePassword) {
        router.replace("/ganti-password");
      } else if (logged) {
        router.replace(`/${logged.role}`);
      } else {
        router.replace("/");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function fillDemo(nextMode: "nasabah" | "pengurus", id: string, pw: string) {
    setMode(nextMode);
    setIdentifier(id);
    setPassword(pw);
    setError("");
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#f6f8f4] p-4 sm:p-6">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <img
            src="/logo-dlh.jpg"
            alt={`Logo ${APP_CONFIG.unitName}`}
            className="w-16 h-16 rounded-2xl object-cover border border-[#e1e7db] bg-white mx-auto"
          />
          <div>
            <h1 className="text-xl font-bold text-[#1f3318] tracking-tight">{APP_CONFIG.unitName}</h1>
            <p className="text-xs text-[#525e4c] mt-0.5">{APP_CONFIG.institutionName}</p>
          </div>
        </div>

        {/* Login Card */}
        <section className="bg-white border border-[#e1e7db] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 p-1 bg-[#f1f5ec] rounded-xl border border-[#e1e7db]" role="tablist" aria-label="Pilih jalur masuk">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "nasabah"}
              onClick={() => {
                setMode("nasabah");
                setError("");
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-md min-h-[40px] flex items-center justify-center gap-1.5 transition-colors ${
                mode === "nasabah" ? "bg-white text-[#487126] border border-[#d2dbca]" : "text-[#525e4c] hover:text-[#171d14]"
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" aria-hidden={true} />
              Nasabah
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "pengurus"}
              onClick={() => {
                setMode("pengurus");
                setError("");
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-md min-h-[40px] flex items-center justify-center gap-1.5 transition-colors ${
                mode === "pengurus" ? "bg-white text-[#487126] border border-[#d2dbca]" : "text-[#525e4c] hover:text-[#171d14]"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden={true} />
              Pengurus
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="identifier" className="block text-xs font-semibold text-[#171d14]">
                {mode === "nasabah" ? "Nomor Rekening" : "Username"}
              </label>
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={mode === "nasabah" ? "Contoh: 172026001" : "Contoh: bendahara"}
                className="w-full px-3.5 py-2.5 text-sm border border-[#cdd6c5] rounded-lg bg-white text-[#171d14] min-h-[44px] tab-nums"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-xs font-semibold text-[#171d14]">
                Password / PIN
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full pl-3.5 pr-12 py-2.5 text-sm border border-[#cdd6c5] rounded-lg bg-white text-[#171d14] min-h-[44px]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  className="absolute right-0 top-0 bottom-0 px-3 flex items-center justify-center text-[#525e4c] hover:text-[#487126] min-w-[44px]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" aria-hidden={true} /> : <Eye className="w-4 h-4" aria-hidden={true} />}
                </button>
              </div>
            </div>

            {(error || sessionMessage) && (
              <div
                role="alert"
                className={`flex items-start gap-2 p-3 rounded-lg border text-xs ${
                  error
                    ? "bg-rose-50 border-rose-200 text-rose-800"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden={true} />
                <span>{error || sessionMessage}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#487126] hover:bg-[#3a5c1e] disabled:opacity-75 text-white text-sm font-semibold min-h-[46px] flex items-center justify-center gap-2 transition-colors"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden={true} />
                  Memproses login...
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" aria-hidden={true} />
                  Masuk ke Sistem
                </>
              )}
            </button>
          </form>

          <p className="text-xs text-[#525e4c] leading-relaxed border-t border-[#e1e7db] pt-3">
            Tidak ada pendaftaran mandiri. Akun dibuatkan langsung oleh admin/bendahara. Sesi otomatis berakhir setelah {APP_CONFIG.session.staffIdleMinutes} menit tidak aktif (pengurus) atau {APP_CONFIG.session.nasabahIdleMinutes} menit (nasabah).
          </p>
        </section>

        {/* Demo Quick-Fill Panel (Prototype Only) */}
        {hydrated && !isLiveFirebase && (
        <section className="bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-[#f1f5ec] border-b border-[#e1e7db] flex items-center gap-1.5 text-xs font-semibold text-[#1f3318]">
            <KeyRound className="w-3.5 h-3.5" aria-hidden={true} />
            Akun Demo Prototype (klik untuk isi otomatis)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#e1e7db] text-xs">
            <button
              type="button"
              onClick={() => fillDemo("pengurus", "bendahara", "bendahara123")}
              className="px-3.5 py-2.5 hover:bg-[#ecf3e5] text-left min-h-[46px] transition-colors"
            >
              <div className="font-semibold text-[#171d14]">Bendahara</div>
              <div className="text-[#525e4c] tab-nums">bendahara</div>
            </button>
            <button
              type="button"
              onClick={() => fillDemo("pengurus", "petugas", "petugas123")}
              className="px-3.5 py-2.5 hover:bg-[#ecf3e5] text-left min-h-[46px] transition-colors"
            >
              <div className="font-semibold text-[#171d14]">Petugas</div>
              <div className="text-[#525e4c] tab-nums">petugas</div>
            </button>
            <button
              type="button"
              onClick={() => fillDemo("nasabah", "172026001", "123456")}
              className="px-3.5 py-2.5 hover:bg-[#ecf3e5] text-left min-h-[46px] transition-colors"
            >
              <div className="font-semibold text-[#171d14]">Nasabah</div>
              <div className="text-[#525e4c] tab-nums">172026001</div>
            </button>
          </div>
        </section>
        )}
      </div>
    </main>
  );
}
