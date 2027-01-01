"use client";

import React from "react";

interface EmptyStateProps {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="py-8 px-4 flex flex-col items-center justify-center text-center gap-2.5">
      <span className="w-12 h-12 rounded-full bg-[#ecf3e5] text-[#487126] flex items-center justify-center">
        <Icon className="w-5 h-5" aria-hidden={true} />
      </span>
      <div className="space-y-0.5 max-w-sm">
        <p className="text-sm font-semibold text-[#1f3318]">{title}</p>
        <p className="text-xs text-[#525e4c] leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
