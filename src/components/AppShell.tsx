"use client";

import React from "react";
import { LogOut, Recycle, RotateCcw } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";
import type { UserAccount } from "@/lib/types";

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  badge?: number;
}

interface AppShellProps {
  user: UserAccount;
  subtitle: string;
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
  navItems,
  activeTab,
  onTabChange,
  onLogout,
  onResetDemo,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col lg:flex-row bg-[#f3f5f4]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#e1e5e3]">
        <div className="px-5 py-5 border-b border-[#e1e5e3] flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg hero-civic flex items-center justify-center shrink-0">
            <Recycle className="w-5 h-5" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#1a3d4a] truncate">{APP_CONFIG.unitName}</div>
            <div className="text-xs text-[#4b5563] truncate">{subtitle}</div>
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
                    ? "bg-[#e6f4f1] text-[#0f766e] font-semibold"
                    : "text-[#3a3a3c] hover:bg-[#f3f5f4]"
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

        <div className="p-3 border-t border-[#e1e5e3] space-y-2">
          <div className="px-3 py-2 rounded-lg bg-[#f7f9f8] border border-[#e1e5e3]">
            <div className="text-xs font-semibold text-[#0a0a0a] truncate">{user.nama}</div>
            <div className="text-xs text-[#4b5563] tab-nums">
              {user.role === "nasabah" ? `Rek: ${user.noRekening}` : `@${user.username}`}
            </div>
          </div>
          {onResetDemo && (
            <button
              type="button"
              onClick={onResetDemo}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#4b5563] border border-[#e1e5e3] hover:bg-[#f3f5f4] min-h-[40px]"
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
      <header className="no-print lg:hidden sticky top-0 z-20 bg-white border-b border-[#e1e5e3] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg hero-civic flex items-center justify-center shrink-0">
            <Recycle className="w-4 h-4" aria-hidden={true} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#1a3d4a] truncate">{APP_CONFIG.unitName}</div>
            <div className="text-xs text-[#4b5563] truncate">{subtitle}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          aria-label="Keluar dari akun"
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#9a3412] border border-rose-200 hover:bg-rose-50 min-h-[44px]"
        >
          <LogOut className="w-4 h-4" aria-hidden={true} />
          <span>Keluar</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-8 min-w-0 print:pl-0 print:pb-0">
        <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 print:p-0 print:max-w-none print:space-y-3">{children}</div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 w-full z-20 bg-white border-t border-[#e1e5e3] flex items-stretch overflow-x-auto"
        aria-label="Navigasi bawah"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-xs min-h-[56px] ${
                navItems.length <= 4 ? "flex-1 min-w-0" : "shrink-0 min-w-[68px]"
              } ${
                active ? "text-[#0f766e] font-semibold" : "text-[#4b5563]"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span className="truncate max-w-full">{item.label.split(" ")[0]}</span>
              {typeof item.badge === "number" && item.badge > 0 && (
                <span className="absolute top-1.5 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-600 text-white text-[11px] font-bold flex items-center justify-center tab-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
