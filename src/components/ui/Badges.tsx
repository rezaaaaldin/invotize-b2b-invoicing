import type { ClientGrade } from "@/lib/finance";

export function StatusPill({
  status,
  dark = false,
}: {
  status: string;
  dark?: boolean;
}) {
  const map: Record<string, { label: string; dot: string; cls: string; darkCls: string }> = {
    DRAFT: {
      label: "Draft",
      dot: "bg-[#8b909a]",
      cls: "bg-[#f3f4f6] text-[#5c6068]",
      darkCls: "bg-white/10 text-white/70",
    },
    SENT: {
      label: "Sent",
      dot: "bg-[#5a7d9a]",
      cls: "bg-[#eef3f7] text-[#35536b]",
      darkCls: "bg-[#5a7d9a]/25 text-[#c8dce9]",
    },
    VIEWED: {
      label: "Viewed",
      dot: "bg-[#5a7d9a]",
      cls: "bg-[#eef3f7] text-[#35536b]",
      darkCls: "bg-[#5a7d9a]/25 text-[#c8dce9]",
    },
    ACCEPTED: {
      label: "Accepted",
      dot: "bg-[#4f775d]",
      cls: "bg-[#edf4ef] text-[#2f573d]",
      darkCls: "bg-[#4f775d]/30 text-[#c7e2cf]",
    },
    PARTIALLY_PAID: {
      label: "DP Paid",
      dot: "bg-[#9a7b4f]",
      cls: "bg-[#f6f1e8] text-[#6d522b]",
      darkCls: "bg-[#b08d57]/25 text-[#ead8ba]",
    },
    PAID: {
      label: "Paid",
      dot: "bg-[#4f775d]",
      cls: "bg-[#edf4ef] text-[#2f573d]",
      darkCls: "bg-[#4f775d]/30 text-[#c7e2cf]",
    },
    PENDING: {
      label: "Pending",
      dot: "bg-[#8b909a]",
      cls: "bg-[#f3f4f6] text-[#5c6068]",
      darkCls: "bg-white/10 text-white/75",
    },
    OVERDUE: {
      label: "Overdue",
      dot: "bg-[#b85648]",
      cls: "bg-[#faeeec] text-[#8d3528]",
      darkCls: "bg-[#b85648]/30 text-[#f1c4bd]",
    },
    DECLINED: {
      label: "Declined",
      dot: "bg-[#b85648]",
      cls: "bg-[#faeeec] text-[#8d3528]",
      darkCls: "bg-[#b85648]/30 text-[#f1c4bd]",
    },
  };

  const entry = map[status] ?? {
    label: status,
    dot: "bg-[#8b909a]",
    cls: "bg-[#f3f4f6] text-[#5c6068]",
    darkCls: "bg-white/10 text-white/75",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
        dark ? entry.darkCls : entry.cls
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${entry.dot}`} />
      {entry.label}
    </span>
  );
}

export function GradeBadge({
  grade,
  avgPayDays,
  compact = false,
}: {
  grade: ClientGrade;
  avgPayDays?: number | null;
  compact?: boolean;
}) {
  const styles: Record<ClientGrade, string> = {
    A: "bg-[#edf4ef] text-[#264b33] border-[#cfe0d4]",
    B: "bg-[#eef3f7] text-[#2f4e68] border-[#d3e0ea]",
    C: "bg-[#f7efe6] text-[#7c4d25] border-[#e8d5c0]",
    D: "bg-[#faeeec] text-[#8d3528] border-[#eccac5]",
    NEW: "bg-[#f3f4f6] text-[#5c6068] border-[#e2e5ea]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${styles[grade]}`}
    >
      <span>{grade === "NEW" ? "New" : `Grade ${grade}`}</span>
      {!compact && avgPayDays !== null && avgPayDays !== undefined ? (
        <span className="opacity-75">· ~{avgPayDays}d</span>
      ) : null}
    </span>
  );
}

export function formatShortDate(date: string | Date): string {
  const d = new Date(date);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function toInputDate(date: string | Date): string {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
