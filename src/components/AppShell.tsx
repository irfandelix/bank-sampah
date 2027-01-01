"use client";

import React, { useState } from "react";
import { LogOut, MoreHorizontal, RotateCcw, X } from "lucide-react";
import { PushToggleButton } from "@/components/PushToggleButton";
import { APP_CONFIG } from "@/lib/config";
import type { UserAccount } from "@/lib/types";

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  badge?: number;
}

interface AppShellProps {
  user: UserAccount;
  subtitle: string;
  logoUrl?: string;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  onLogout: () => void;
  onResetDemo?: () => void;
  children: React.ReactNode;
}

export function AppShell({
  user,
  subtitle,
  logoUrl,
  navItems,
  activeTab,
  onTabChange,
  onLogout,
  onResetDemo,
  children,
}: AppShellProps) {
  const brandLogo = logoUrl || "/logo-dlh.jpg";
  const [moreOpen, setMoreOpen] = useState(false);
  const hasOverflow = navItems.length > 5;
  const mobilePrimaryItems = hasOverflow ? navItems.slice(0, 4) : navItems;
  const mobileExtraItems = hasOverflow ? navItems.slice(4) : [];
  const extraActive = mobileExtraItems.some((item) => item.id === activeTab);
  const extraBadge = mobileExtraItems.reduce((sum, item) => sum + (item.badge ?? 0), 0);

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col lg:flex-row bg-[#f6f8f4]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#e1e7db]">
        <div className="px-5 py-5 border-b border-[#e1e7db] flex items-center gap-3">
          <img
            src={brandLogo}
            alt={`Logo ${APP_CONFIG.unitName}`}
            className="w-9 h-9 rounded-lg object-cover border border-[#e1e7db] bg-white shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#1f3318] truncate">{APP_CONFIG.unitName}</div>
            <div className="text-xs text-[#525e4c] truncate">{subtitle}</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Menu utama">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={active ? "page" : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
                  active
                    ? "bg-[#ecf3e5] text-[#487126] font-semibold"
                    : "text-[#35402f] hover:bg-[#f6f8f4]"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="px-1.5 py-0.5 text-xs font-semibold rounded bg-amber-100 text-amber-800 tab-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#e1e7db] space-y-2">
          <div className="px-3 py-2 rounded-lg bg-[#f1f5ec] border border-[#e1e7db]">
            <div className="text-xs font-semibold text-[#171d14] truncate">{user.nama}</div>
            <div className="text-xs text-[#525e4c] tab-nums">
              {user.role === "nasabah" ? `Rek: ${user.noRekening}` : `@${user.username}`}
            </div>
          </div>
          <PushToggleButton />
          {onResetDemo && (
            <button
              type="button"
              onClick={onResetDemo}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#525e4c] border border-[#e1e7db] hover:bg-[#f6f8f4] min-h-[40px]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden={true} />
              Reset Data Demo
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-[#9a3412] border border-rose-200 hover:bg-rose-50 min-h-[44px]"
          >
            <LogOut className="w-4 h-4" aria-hidden={true} />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="no-print lg:hidden sticky top-0 z-20 bg-white border-b border-[#e1e7db] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={brandLogo}
            alt={`Logo ${APP_CONFIG.unitName}`}
            className="w-8 h-8 rounded-lg object-cover border border-[#e1e7db] bg-white shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#1f3318] truncate">{APP_CONFIG.unitName}</div>
            <div className="text-xs text-[#525e4c] truncate">{subtitle}</div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <PushToggleButton compact />
          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar dari akun"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#9a3412] border border-rose-200 hover:bg-rose-50 min-h-[44px]"
          >
            <LogOut className="w-4 h-4" aria-hidden={true} />
            <span>Keluar</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-8 min-w-0 print:pl-0 print:pb-0">
        <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 print:p-0 print:max-w-none print:space-y-3">{children}</div>
      </main>

      {/* Mobile Bottom Nav (maks 5 slot agar tidak sesak / terpotong) */}
      <nav
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 w-full z-20 bg-white border-t border-[#e1e7db] flex items-stretch"
        aria-label="Navigasi bawah"
      >
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onTabChange(item.id);
              }}
              aria-current={active ? "page" : undefined}
              className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-2 px-1 text-xs leading-tight min-h-[60px] ${
                active ? "text-[#3a5c1e] font-semibold" : "text-[#525e4c]"
              }`}
            >
              <span className={`px-3 py-1 rounded-full flex items-center justify-center transition-colors ${active ? "bg-[#ecf3e5]" : ""}`}>
                <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
              </span>
              <span className="truncate max-w-full">{item.shortLabel ?? item.label.split(" ")[0]}</span>
              {typeof item.badge === "number" && item.badge > 0 && (
                <span className="absolute top-1.5 right-3 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center tab-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
        {hasOverflow && (
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-controls="mobile-more-menu"
            className={`relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 py-2 px-1 text-xs leading-tight min-h-[58px] ${
              moreOpen || extraActive ? "text-[#487126] font-semibold" : "text-[#525e4c]"
            }`}
          >
            <MoreHorizontal className="w-4 h-4 shrink-0" aria-hidden={true} />
            <span>Lainnya</span>
            {extraBadge > 0 && (
              <span className="absolute top-1.5 right-3 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center tab-nums">
                {extraBadge}
              </span>
            )}
          </button>
        )}
      </nav>

      {/* Mobile "Lainnya" Bottom Sheet */}
      {hasOverflow && moreOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 z-30 bg-black/35 flex items-end"
          onClick={() => setMoreOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setMoreOpen(false);
          }}
        >
          <div
            id="mobile-more-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu lainnya"
            className="w-full bg-white rounded-t-2xl border-t border-[#e1e7db] p-4 pb-6 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#e1e7db]">
              <span className="text-sm font-bold text-[#1f3318]">Menu Lainnya</span>
              <button
                type="button"
                aria-label="Tutup menu"
                onClick={() => setMoreOpen(false)}
                className="p-2 rounded-lg text-[#525e4c] hover:bg-[#f6f8f4] min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden={true} />
              </button>
            </div>
            <div className="space-y-1">
              {mobileExtraItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onTabChange(item.id);
                      setMoreOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-lg text-sm font-medium min-h-[48px] ${
                      active ? "bg-[#ecf3e5] text-[#487126] font-semibold" : "text-[#171d14] hover:bg-[#f6f8f4]"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span className="px-2 py-0.5 text-xs font-semibold rounded bg-amber-100 text-amber-800 tab-nums">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {onResetDemo && (
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onResetDemo();
                }}
                className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 mt-2 rounded-lg text-xs font-medium text-[#525e4c] border border-[#e1e7db] hover:bg-[#f6f8f4] min-h-[44px]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden={true} />
                Reset Data Demo
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
