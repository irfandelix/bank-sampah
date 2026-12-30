"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";

export default function HomePage() {
  const { currentUser, hydrated } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated) return;
    if (!currentUser) {
      router.replace("/login");
    } else if (currentUser.mustChangePassword) {
      router.replace("/ganti-password");
    } else {
      router.replace(`/${currentUser.role}`);
    }
  }, [currentUser, hydrated, router]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f3f5f4] p-4">
      <p className="text-sm text-[#4b5563]">Memuat halaman...</p>
    </main>
  );
}
