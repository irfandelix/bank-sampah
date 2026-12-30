import type { AccountStatus, WithdrawalStatus } from "@/lib/types";

export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  const styles: Record<AccountStatus, string> = {
    aktif: "bg-emerald-50 text-emerald-800 border-emerald-200",
    nonaktif: "bg-amber-50 text-amber-800 border-amber-200",
    arsip: "bg-slate-100 text-slate-700 border-slate-300",
  };
  const labels: Record<AccountStatus, string> = {
    aktif: "Aktif",
    nonaktif: "Nonaktif",
    arsip: "Arsip",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

export function WithdrawalStatusBadge({ status }: { status: WithdrawalStatus }) {
  const styles: Record<WithdrawalStatus, string> = {
    menunggu: "bg-amber-50 text-amber-800 border-amber-200",
    disetujui: "bg-emerald-50 text-emerald-800 border-emerald-200",
    ditolak: "bg-rose-50 text-rose-800 border-rose-200",
  };
  const labels: Record<WithdrawalStatus, string> = {
    menunggu: "Menunggu",
    disetujui: "Disetujui",
    ditolak: "Ditolak",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}
