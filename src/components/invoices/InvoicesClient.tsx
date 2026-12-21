"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  Plus,
  Printer,
  Receipt,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import {
  MicroEqualizerBars,
  MicroNodeSparkline,
  RulerProgressBar,
} from "@/components/charts/Charts";
import {
  formatShortDate,
  GradeBadge,
  StatusPill,
  toInputDate,
} from "@/components/ui/Badges";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InvoiceFormModal } from "@/components/invoices/InvoiceFormModal";
import { PrintableInvoiceModal } from "@/components/invoices/PrintableInvoiceModal";
import { RecordPaymentModal } from "@/components/invoices/RecordPaymentModal";
import { formatIDR, formatIDRCompact } from "@/lib/finance";
import type {
  InvoiceDTO,
  InvoiceEventDTO,
  InvoicesResponse,
  UserProfile,
} from "@/types/invotize";

type FilterKey = "ALL" | "PAID" | "PARTIALLY_PAID" | "PENDING" | "OVERDUE";

const FILTER_OPTIONS: Array<{ key: FilterKey; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "PAID", label: "Paid" },
  { key: "PARTIALLY_PAID", label: "DP Paid" },
  { key: "PENDING", label: "Pending" },
  { key: "OVERDUE", label: "Overdue" },
];

const METHOD_LABELS: Record<string, string> = {
  BANK_TRANSFER: "Bank Transfer",
  VIRTUAL_ACCOUNT: "Virtual Account",
  QRIS: "QRIS",
};

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

function formatEventDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}

function findEventTimestamp(
  events: InvoiceEventDTO[],
  types: string[]
): string | null {
  const match = events.find((ev) => types.includes(ev.type));
  return match?.createdAt ?? null;
}

function csvEscape(value: string | number): string {
  const str = String(value ?? "");
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function InvoicesClient({
  initialData = null,
  initialProfile = null,
}: {
  initialData?: InvoicesResponse | null;
  initialProfile?: UserProfile | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("selected");
  const wantsNew = searchParams.get("new") === "1";
  const handledNewParamRef = useRef(false);

  const [data, setData] = useState<InvoicesResponse | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (requestedId && initialData?.invoices.some((inv) => inv.id === requestedId)) {
      return requestedId;
    }
    return requestedId ?? initialData?.invoices[0]?.id ?? null;
  });
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("ALL");

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentMilestoneId, setPaymentMilestoneId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InvoiceDTO | null>(null);
  const [deletingInvoice, setDeletingInvoice] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(initialProfile);

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (wantsNew && !handledNewParamRef.current) {
      handledNewParamRef.current = true;
      setShowCreateModal(true);
      const nextUrl = requestedId
        ? `/invoices?selected=${encodeURIComponent(requestedId)}`
        : "/invoices";
      router.replace(nextUrl, { scroll: false });
    } else if (!wantsNew) {
      handledNewParamRef.current = false;
    }
  }, [wantsNew, requestedId, router]);

  useEffect(() => {
    if (initialProfile) return;
    let cancelled = false;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.user) {
          setProfile(json.user as UserProfile);
        }
      })
      .catch(() => {
        // Fallback company/bank details are used if profile lookup fails
      });
    return () => {
      cancelled = true;
    };
  }, [initialProfile]);

  const fetchInvoices = useCallback(async (preferredSelectId?: string | null) => {
    try {
      const res = await fetch("/api/invoices", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load invoices");
      const json = (await res.json()) as InvoicesResponse;
      setData(json);
      setError(null);

      setSelectedId((current) => {
        const candidate = preferredSelectId ?? current;
        if (candidate && json.invoices.some((inv) => inv.id === candidate)) {
          return candidate;
        }
        return json.invoices[0]?.id ?? null;
      });
    } catch {
      setError("Could not load invoices. Please refresh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (requestedId && data?.invoices.some((inv) => inv.id === requestedId)) {
      setSelectedId(requestedId);
    }
    if (initialData) return;
    void fetchInvoices(requestedId);
  }, [initialData, data, fetchInvoices, requestedId]);

  const filteredInvoices = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.invoices.filter((inv) => {
      if (filter === "PAID" && inv.status !== "PAID") return false;
      if (filter === "PARTIALLY_PAID" && inv.status !== "PARTIALLY_PAID") return false;
      if (filter === "OVERDUE" && inv.status !== "OVERDUE") return false;
      if (
        filter === "PENDING" &&
        inv.status !== "DRAFT" &&
        inv.status !== "SENT" &&
        inv.status !== "VIEWED"
      ) {
        return false;
      }

      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.title.toLowerCase().includes(q) ||
        inv.client.name.toLowerCase().includes(q)
      );
    });
  }, [data, filter, search]);

  const selectedInvoice = useMemo(() => {
    if (!data) return null;
    if (selectedId) {
      const direct = data.invoices.find((inv) => inv.id === selectedId);
      if (direct) return direct;
    }
    return filteredInvoices[0] ?? data.invoices[0] ?? null;
  }, [data, selectedId, filteredInvoices]);

  const handleStatusAction = async (
    invoice: InvoiceDTO,
    action: "MARK_SENT" | "MARK_VIEWED"
  ) => {
    setActionBusy(action);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json?.error || "Failed to update invoice.");
        return;
      }
      await fetchInvoices(invoice.id);
      showToast(
        action === "MARK_SENT"
          ? `${invoice.invoiceNumber} marked as sent`
          : `${invoice.invoiceNumber} marked as viewed`
      );
    } catch {
      showToast("Network error while updating invoice.");
    } finally {
      setActionBusy(null);
    }
  };

  const handleOpenPayment = (milestoneId: string | null = null) => {
    setPaymentMilestoneId(milestoneId);
    setPaymentModalOpen(true);
  };

  const handlePaymentSuccess = async (updated: InvoiceDTO) => {
    await fetchInvoices(updated.id);
    showToast(
      updated.status === "PAID"
        ? `${updated.invoiceNumber} fully settled`
        : `Payment recorded for ${updated.invoiceNumber}`
    );
  };

  const handleInvoiceCreated = async (created: InvoiceDTO) => {
    setFilter("ALL");
    setSearch("");
    await fetchInvoices(created.id);
    showToast(`${created.invoiceNumber} created`);
  };

  const handleCopyReminder = async (invoice: InvoiceDTO) => {
    const companyName = profile?.companyName || "Invotize Studio";
    const bankName = profile?.bankName || "Bank Central Asia (BCA)";
    const bankAccount =
      profile?.bankAccount || "8290-4412-88 · PT Invotize Studio";

    const nextMilestone =
      invoice.paymentScheme === "INSTALLMENT"
        ? invoice.milestones.find(
            (m) => m.status !== "PAID" && m.amount - m.amountPaid > 0
          )
        : undefined;

    const lines = [
      `Hi ${invoice.client.contactName},`,
      "",
      `Friendly payment reminder for Invoice ${invoice.invoiceNumber} — ${invoice.title}.`,
      `• Remaining Balance: ${formatIDR(invoice.remainingAmount)}`,
      ...(nextMilestone
        ? [
            `• Next Milestone: ${nextMilestone.label} — ${formatIDR(
              Math.max(0, nextMilestone.amount - nextMilestone.amountPaid)
            )} (Due ${formatShortDate(nextMilestone.dueDate)})`,
          ]
        : []),
      `• Due Date: ${formatShortDate(invoice.dueDate)}`,
      "",
      "Bank Transfer Details:",
      `${bankName}`,
      `${bankAccount}`,
      "",
      "Please let us know once the payment has been processed. Thank you!",
      `— ${companyName}`,
    ];

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showToast("Payment reminder copied to clipboard");
    } catch {
      showToast("Could not copy payment reminder.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingInvoice(true);
    try {
      const list =
        filteredInvoices.length > 0 ? filteredInvoices : data?.invoices ?? [];
      const idx = list.findIndex((inv) => inv.id === deleteTarget.id);
      const nextId = list[idx + 1]?.id ?? list[idx - 1]?.id ?? null;

      const res = await fetch(`/api/invoices/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(json?.error || "Failed to delete invoice.");
        return;
      }

      const deletedNumber = deleteTarget.invoiceNumber;
      setDeleteTarget(null);
      setSelectedId(nextId);
      await fetchInvoices(nextId);
      showToast(`${deletedNumber} deleted`);
    } catch {
      showToast("Network error while deleting invoice.");
    } finally {
      setDeletingInvoice(false);
    }
  };

  const handleExportCsv = () => {
    const rows = filteredInvoices;
    if (!rows.length) {
      showToast("No invoices to export.");
      return;
    }

    const header = [
      "Invoice Number",
      "Client",
      "Title",
      "Status",
      "Payment Scheme",
      "Issue Date",
      "Due Date",
      "Subtotal (IDR)",
      "PPN (IDR)",
      "Total (IDR)",
      "Paid (IDR)",
      "Remaining (IDR)",
    ];
    const lines = [
      header.map(csvEscape).join(","),
      ...rows.map((inv) =>
        [
          inv.invoiceNumber,
          inv.client.name,
          inv.title,
          inv.status,
          inv.paymentScheme,
          toInputDate(inv.issueDate),
          toInputDate(inv.dueDate),
          inv.subtotal,
          inv.taxAmount,
          inv.total,
          inv.amountPaid,
          inv.remainingAmount,
        ]
          .map(csvEscape)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `invotize-invoices-${toInputDate(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} invoice${rows.length === 1 ? "" : "s"} to CSV`);
  };

  const kpis = data?.kpis;
  const paidSpark = useMemo(() => {
    if (!data) return [24, 38, 32, 54, 48, 66];
    const paidVals = data.invoices
      .filter((inv) => inv.amountPaid > 0)
      .slice(0, 6)
      .reverse()
      .map((inv) => inv.amountPaid);
    return paidVals.length >= 2 ? paidVals : [24, 38, 32, 54, 48, 66];
  }, [data]);

  const dueBars = useMemo(() => {
    if (!data) return undefined;
    const upcoming = data.invoices
      .filter((inv) => inv.status !== "PAID" && inv.remainingAmount > 0)
      .slice(0, 12)
      .map((inv) => inv.remainingAmount);
    return upcoming.length >= 4 ? upcoming : undefined;
  }, [data]);

  // Stacked proportional bar shares for Total Invoiced KPI
  const stackTotal = Math.max(
    1,
    (kpis?.totalInvoiced.paidAmount ?? 0) +
      (kpis?.totalInvoiced.pendingAmount ?? 0) +
      (kpis?.totalInvoiced.overdueAmount ?? 0)
  );
  const paidShare = Math.round(((kpis?.totalInvoiced.paidAmount ?? 0) / stackTotal) * 100);
  const overdueShare = Math.round(
    ((kpis?.totalInvoiced.overdueAmount ?? 0) / stackTotal) * 100
  );
  const pendingShare = Math.max(0, 100 - paidShare - overdueShare);

  // Horizontal lifecycle timeline steps for selectedInvoice
  const lifecycleSteps = useMemo(() => {
    if (!selectedInvoice) return [];
    const ev = selectedInvoice.events;
    const isInstallment =
      selectedInvoice.paymentScheme === "INSTALLMENT" ||
      ev.some((e) => e.type === "DP_PAID");

    const createdAt = findEventTimestamp(ev, ["CREATED"]) ?? selectedInvoice.issueDate;
    const sentAt = findEventTimestamp(ev, ["SENT"]) ?? selectedInvoice.sentAt;
    const viewedAt = findEventTimestamp(ev, ["VIEWED"]) ?? selectedInvoice.viewedAt;
    const dpPaidAt =
      findEventTimestamp(ev, ["DP_PAID"]) ??
      (selectedInvoice.amountPaid > 0
        ? selectedInvoice.payments[selectedInvoice.payments.length - 1]?.paidAt ??
          selectedInvoice.paidAt
        : null);
    const settledAt = findEventTimestamp(ev, ["PAID"]) ?? selectedInvoice.paidAt;

    const steps: Array<{
      key: string;
      label: string;
      done: boolean;
      timestamp: string | null;
      overdue?: boolean;
    }> = [
      {
        key: "created",
        label: "Created",
        done: true,
        timestamp: createdAt,
      },
      {
        key: "sent",
        label: "Sent",
        done: Boolean(sentAt) || selectedInvoice.status !== "DRAFT",
        timestamp: sentAt,
      },
      {
        key: "viewed",
        label: "Viewed",
        done: Boolean(viewedAt) || selectedInvoice.status === "PAID",
        timestamp: viewedAt,
      },
    ];

    if (isInstallment) {
      steps.push({
        key: "dp",
        label: "DP Paid",
        done:
          Boolean(findEventTimestamp(ev, ["DP_PAID"])) ||
          selectedInvoice.amountPaid > 0 ||
          selectedInvoice.status === "PAID",
        timestamp: dpPaidAt,
      });
    }

    steps.push({
      key: "settled",
      label: selectedInvoice.status === "OVERDUE" ? "Overdue" : "Settled",
      done: selectedInvoice.status === "PAID",
      timestamp: settledAt,
      overdue: selectedInvoice.status === "OVERDUE",
    });

    return steps;
  }, [selectedInvoice]);

  const collectedPct = selectedInvoice && selectedInvoice.total > 0
    ? Math.round((selectedInvoice.amountPaid / selectedInvoice.total) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-light tracking-tight text-[#111214]">
            Invoices
          </h1>
          <p className="mt-1 text-sm text-[#6b707a]">
            Track billing flow, down payment milestones, and incoming settlements
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2.5 text-sm font-medium text-[#111214] transition hover:border-black/20"
          >
            <Download className="h-4 w-4 text-[#5c6068]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 rounded-full bg-[#111214] px-5 py-2.5 text-sm font-medium text-white shadow-[0_8px_20px_rgba(17,18,20,0.16)] transition hover:bg-[#23262b]"
          >
            <Plus className="h-4 w-4" />
            New Invoice
          </button>
        </div>
      </div>

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. Total Invoiced with stacked proportional bar */}
        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6b707a]">
              Total Invoiced
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f5f6f8] text-[#111214]">
              <Receipt className="h-4 w-4" />
            </span>
          </div>
          <div
            className="mt-3 text-2xl font-light tracking-tight text-[#111214] tabular-nums"
            title={loading ? undefined : formatIDR(kpis?.totalInvoiced.amount ?? 0)}
          >
            {loading ? "—" : formatIDRCompact(kpis?.totalInvoiced.amount ?? 0)}
          </div>
          <div className="mt-4 space-y-2">
            <div
              className="flex h-2 w-full overflow-hidden rounded-full bg-[#eef0f3]"
              aria-label="Invoiced amount breakdown"
            >
              <div
                className="h-full bg-[#111214] transition-all"
                style={{ width: `${paidShare}%` }}
                title={`Paid: ${formatIDR(kpis?.totalInvoiced.paidAmount ?? 0)}`}
              />
              <div
                className="h-full bg-[#9aa0ab] transition-all"
                style={{ width: `${pendingShare}%` }}
                title={`Pending: ${formatIDR(kpis?.totalInvoiced.pendingAmount ?? 0)}`}
              />
              <div
                className="h-full bg-[#b85648] transition-all"
                style={{ width: `${overdueShare}%` }}
                title={`Overdue: ${formatIDR(kpis?.totalInvoiced.overdueAmount ?? 0)}`}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#6b707a] tabular-nums">
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[#111214]" />
                Paid {paidShare}%
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[#9aa0ab]" />
                Pending {pendingShare}%
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[#b85648]" />
                Overdue {overdueShare}%
              </span>
            </div>
          </div>
        </div>

        {/* 2. Paid */}
        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6b707a]">Paid</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#edf4ef] text-[#2f573d]">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div
                className="text-2xl font-light tracking-tight text-[#111214] tabular-nums"
                title={loading ? undefined : formatIDR(kpis?.paid.amount ?? 0)}
              >
                {loading ? "—" : formatIDRCompact(kpis?.paid.amount ?? 0)}
              </div>
              <div className="mt-1 text-xs text-[#8b909a]">
                {kpis?.paid.count ?? 0} settled invoice
                {(kpis?.paid.count ?? 0) === 1 ? "" : "s"}
              </div>
            </div>
            <MicroNodeSparkline values={paidSpark} />
          </div>
        </div>

        {/* 3. Due in Next 14 Days */}
        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6b707a]">
              Due in Next 14 Days
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f5f6f8] text-[#111214]">
              <CalendarClock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div
                className="text-2xl font-light tracking-tight text-[#111214] tabular-nums"
                title={loading ? undefined : formatIDR(kpis?.dueIn14Days.amount ?? 0)}
              >
                {loading ? "—" : formatIDRCompact(kpis?.dueIn14Days.amount ?? 0)}
              </div>
              <div className="mt-1 text-xs text-[#8b909a]">
                {kpis?.dueIn14Days.count ?? 0} upcoming due
              </div>
            </div>
            <MicroEqualizerBars values={dueBars} />
          </div>
        </div>

        {/* 4. Average Pay Time */}
        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6b707a]">
              Average Pay Time
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f5f6f8] text-[#111214]">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div>
              <div className="text-2xl font-light tracking-tight text-[#111214] tabular-nums">
                {loading ? "—" : `${kpis?.avgPayTime.days ?? 0} days`}
              </div>
              <div className="mt-1 text-xs text-[#8b909a]">
                Mean settlement duration
              </div>
            </div>
            <MicroNodeSparkline values={kpis?.avgPayTime.trend ?? []} />
          </div>
        </div>
      </div>

      {error ? (
        <div className="inv-card p-6 text-sm text-[#8d3528]">{error}</div>
      ) : null}

      {/* Master-Detail Split Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 4 Cols: Obsidian Recent Flow Panel */}
        <aside className="inv-obsidian flex flex-col p-5 lg:col-span-4 lg:h-[780px]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50">
              Recent Flow
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-white/75 tabular-nums">
              {filteredInvoices.length} shown
            </span>
          </div>

          {/* Dark Search */}
          <div className="relative mt-3.5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
            <input
              type="search"
              placeholder="Search invoice, client, title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-2xl border border-white/[0.09] bg-white/[0.06] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-white/35 outline-none transition focus:border-white/25 focus:bg-white/[0.09]"
            />
          </div>

          {/* Translucent Dark Filter Pills */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilter(opt.key)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-white text-[#0b0c0e]"
                      : "border border-white/[0.08] bg-white/[0.04] text-white/65 hover:bg-white/[0.1] hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Scrollable Invoice List */}
          <div className="obsidian-scroll mt-4 flex-1 space-y-2 overflow-y-auto pr-1">
            {loading ? (
              Array.from({ length: 5 }, (_, i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-2xl bg-white/[0.05]"
                />
              ))
            ) : filteredInvoices.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 px-4 py-12 text-center">
                <p className="text-sm text-white/70">No matching invoices</p>
                <p className="mt-1 text-xs text-white/40">
                  Adjust filters or create a new invoice.
                </p>
              </div>
            ) : (
              filteredInvoices.map((inv) => {
                const isSelected = selectedInvoice?.id === inv.id;
                const paidStages = inv.milestones.filter(
                  (m) => m.status === "PAID"
                ).length;
                const invPct =
                  inv.total > 0
                    ? Math.round((inv.amountPaid / inv.total) * 100)
                    : 0;

                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => setSelectedId(inv.id)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      isSelected
                        ? "border-white/30 bg-white/[0.12] shadow-[0_8px_24px_rgba(0,0,0,0.28)]"
                        : "border-white/[0.06] bg-white/[0.03] hover:border-white/[0.14] hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-medium ${
                            isSelected
                              ? "bg-white text-[#0b0c0e]"
                              : "bg-white/10 text-white"
                          }`}
                        >
                          {getInitials(inv.client.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-white">
                            {inv.client.name}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/50 tabular-nums">
                            <span>{inv.invoiceNumber}</span>
                            <span>·</span>
                            <span>Due {formatEventDate(inv.dueDate)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-sm font-medium text-white tabular-nums">
                          {formatIDR(inv.total)}
                        </div>
                        <div className="mt-1">
                          <StatusPill status={inv.status} dark />
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] text-white/50">
                        {inv.title}
                      </span>
                      {inv.paymentScheme === "INSTALLMENT" ? (
                        <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-white/75 tabular-nums">
                          {paidStages}/{inv.milestones.length} stages · {invPct}%
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right 8 Cols: White Detail Canvas */}
        <section className="inv-card p-6 sm:p-7 lg:col-span-8">
          {loading ? (
            <div className="space-y-5">
              <div className="h-16 animate-pulse rounded-2xl bg-[#f3f4f6]" />
              <div className="h-24 animate-pulse rounded-2xl bg-[#f3f4f6]" />
              <div className="h-52 animate-pulse rounded-2xl bg-[#f3f4f6]" />
            </div>
          ) : !selectedInvoice ? (
            <div className="flex min-h-[420px] flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f5f6f8] text-[#111214]">
                <Receipt className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-normal text-[#111214]">
                No invoice selected
              </h2>
              <p className="mt-1 max-w-sm text-sm text-[#6b707a]">
                Select an invoice from the flow panel or issue a new invoice to track milestones and settlements.
              </p>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#111214] px-5 py-2.5 text-sm font-medium text-white"
              >
                <Plus className="h-4 w-4" />
                New Invoice
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Top Invoice Header Row */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-black/[0.06] pb-6">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#111214] text-sm font-medium text-white">
                    {getInitials(selectedInvoice.client.name)}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/clients?selected=${selectedInvoice.client.id}`}
                        className="inline-flex items-center gap-1 text-base font-medium text-[#111214] hover:underline"
                      >
                        {selectedInvoice.client.name}
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#8b909a]" />
                      </Link>
                      <GradeBadge
                        grade={selectedInvoice.client.metrics.grade}
                        avgPayDays={selectedInvoice.client.metrics.avgPayDays}
                      />
                    </div>
                    <h2 className="mt-1 text-lg font-normal text-[#111214]">
                      {selectedInvoice.title}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#6b707a]">
                      <span className="font-medium text-[#111214] tabular-nums">
                        #{selectedInvoice.invoiceNumber}
                      </span>
                      <span>·</span>
                      <span>Issued {formatShortDate(selectedInvoice.issueDate)}</span>
                      <span>·</span>
                      <span>Due {formatShortDate(selectedInvoice.dueDate)}</span>
                      <StatusPill status={selectedInvoice.status} />
                    </div>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-3xl font-light tracking-tight text-[#111214] tabular-nums">
                    {formatIDR(selectedInvoice.total)}
                  </div>
                  {selectedInvoice.remainingAmount > 0 ? (
                    <div className="mt-1 text-xs text-[#6b707a] tabular-nums">
                      Remaining:{" "}
                      <span className="font-medium text-[#111214]">
                        {formatIDR(selectedInvoice.remainingAmount)}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-1 text-xs font-medium text-[#2f573d]">
                      Settled in full
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#6b707a]">
                  {selectedInvoice.client.contactName} · {selectedInvoice.client.email}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedInvoice.storedStatus === "DRAFT" ? (
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => handleStatusAction(selectedInvoice, "MARK_SENT")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#111214] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#23262b] disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {actionBusy === "MARK_SENT" ? "Sending..." : "Mark as Sent"}
                    </button>
                  ) : null}

                  {selectedInvoice.storedStatus === "SENT" &&
                  !selectedInvoice.viewedAt &&
                  selectedInvoice.status !== "PAID" ? (
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => handleStatusAction(selectedInvoice, "MARK_VIEWED")}
                      className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 py-2 text-xs font-medium text-[#111214] transition hover:border-black/25 disabled:opacity-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {actionBusy === "MARK_VIEWED" ? "Updating..." : "Mark Viewed"}
                    </button>
                  ) : null}

                  {selectedInvoice.status !== "PAID" &&
                  selectedInvoice.storedStatus !== "DRAFT" ? (
                    <button
                      type="button"
                      onClick={() => void handleCopyReminder(selectedInvoice)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 py-2 text-xs font-medium text-[#111214] transition hover:border-black/25"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy Reminder
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setShowPrintModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 py-2 text-xs font-medium text-[#111214] transition hover:border-black/25"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / PDF
                  </button>

                  {selectedInvoice.status !== "PAID" &&
                  selectedInvoice.storedStatus !== "DRAFT" ? (
                    <button
                      type="button"
                      onClick={() => handleOpenPayment(null)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#111214] px-4 py-2 text-xs font-medium text-white shadow-[0_6px_16px_rgba(17,18,20,0.16)] transition hover:bg-[#23262b]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Record Payment
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => setDeleteTarget(selectedInvoice)}
                    aria-label={`Delete ${selectedInvoice.invoiceNumber}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#eccac5] bg-white px-3.5 py-2 text-xs font-medium text-[#8d3528] transition hover:bg-[#faeeec] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              {/* Horizontal Lifecycle Timeline */}
              <div className="rounded-2xl border border-black/[0.06] bg-[#fafbfc] p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b909a]">
                    Invoice Lifecycle
                  </span>
                  {selectedInvoice.status === "OVERDUE" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#faeeec] px-2.5 py-1 text-[11px] font-medium text-[#8d3528]">
                      <AlertTriangle className="h-3 w-3" />
                      Past due since {formatShortDate(selectedInvoice.dueDate)}
                    </span>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-4 sm:flex sm:items-start sm:justify-between sm:gap-0">
                  {lifecycleSteps.map((step, idx) => {
                    const isLast = idx === lifecycleSteps.length - 1;
                    const nextDone = !isLast && lifecycleSteps[idx + 1]?.done;
                    return (
                      <div
                        key={step.key}
                        className="relative flex flex-1 flex-col items-start sm:items-center"
                      >
                        {/* Horizontal Connector */}
                        {!isLast ? (
                          <div
                            aria-hidden="true"
                            className={`hidden sm:block sm:absolute sm:left-[calc(50%+16px)] sm:right-[calc(-50%+16px)] sm:top-3.5 sm:h-[2px] ${
                              nextDone
                                ? "bg-[#111214]"
                                : "border-t-2 border-dashed border-black/[0.14]"
                            }`}
                          />
                        ) : null}

                        <div
                          className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium transition ${
                            step.done
                              ? "bg-[#111214] text-white"
                              : step.overdue
                                ? "border-2 border-[#b85648] bg-[#faeeec] text-[#8d3528]"
                                : "border border-black/[0.15] bg-white text-[#8b909a]"
                          }`}
                        >
                          {step.done ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : step.overdue ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            idx + 1
                          )}
                        </div>

                        <div className="mt-2 sm:text-center">
                          <div
                            className={`text-xs font-medium ${
                              step.overdue
                                ? "text-[#8d3528]"
                                : step.done
                                  ? "text-[#111214]"
                                  : "text-[#8b909a]"
                            }`}
                          >
                            {step.label}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#8b909a] tabular-nums">
                            {step.timestamp
                              ? formatShortDate(step.timestamp)
                              : step.overdue
                                ? "Action required"
                                : "Pending"}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Payment Milestones / DP Breakdown Card */}
              <div className="rounded-2xl border border-black/[0.06] bg-[#f8f9fb] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b909a]">
                      Payment Milestones & Collection
                    </span>
                    <div className="mt-1 text-sm text-[#5c6068] tabular-nums">
                      <span className="font-semibold text-[#111214]">
                        {formatIDR(selectedInvoice.amountPaid)}
                      </span>{" "}
                      collected of{" "}
                      <span className="font-medium text-[#111214]">
                        {formatIDR(selectedInvoice.total)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-black/[0.07] bg-white px-2.5 py-1 text-[11px] font-medium text-[#5c6068]">
                      {selectedInvoice.paymentScheme === "INSTALLMENT"
                        ? "DP / Installments"
                        : "Full Payment"}
                    </span>
                    <span className="text-lg font-light text-[#111214] tabular-nums">
                      {collectedPct}%
                    </span>
                  </div>
                </div>

                <div className="mt-3">
                  <RulerProgressBar pct={collectedPct} />
                </div>

                <div className="mt-4 space-y-2">
                  {selectedInvoice.milestones.map((m) => {
                    const stageRemaining = Math.max(0, m.amount - m.amountPaid);
                    const canPayStage =
                      m.status !== "PAID" &&
                      stageRemaining > 0 &&
                      selectedInvoice.storedStatus !== "DRAFT";

                    return (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.05] bg-white px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums ${
                              m.status === "PAID"
                                ? "bg-[#111214] text-white"
                                : "bg-[#f3f4f6] text-[#5c6068]"
                            }`}
                          >
                            {m.status === "PAID" ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              String(m.order).padStart(2, "0")
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-medium text-[#111214]">
                                {m.label}
                              </span>
                              <span className="rounded-full bg-[#f5f6f8] px-2 py-0.5 text-[11px] font-medium text-[#5c6068] tabular-nums">
                                {m.percentage}%
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-[#8b909a]">
                              Due {formatShortDate(m.dueDate)}
                              {m.paidAt ? ` · Paid ${formatShortDate(m.paidAt)}` : ""}
                              {m.status !== "PAID" && m.amountPaid > 0
                                ? ` · Paid ${formatIDR(m.amountPaid)}`
                                : ""}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span className="text-sm font-medium text-[#111214] tabular-nums">
                            {formatIDR(m.amount)}
                          </span>
                          <StatusPill status={m.status} />
                          {canPayStage ? (
                            <button
                              type="button"
                              onClick={() => handleOpenPayment(m.id)}
                              className="rounded-full bg-[#111214] px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-[#23262b]"
                            >
                              Pay Stage
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Line Items Table + Financial Breakdown */}
              <div>
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b909a]">
                  Line Items
                </div>
                <div className="inv-table-wrapper rounded-2xl border border-black/[0.06]">
                  <table className="inv-table text-sm">
                    <thead>
                      <tr className="border-b border-black/[0.06] text-[11px] font-medium uppercase tracking-wider text-[#6b707a]">
                        <th scope="col" className="px-4 py-3 text-left">
                          Description
                        </th>
                        <th scope="col" className="px-3 py-3 text-right">
                          Qty
                        </th>
                        <th scope="col" className="px-3 py-3 text-right">
                          Unit Price
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.05]">
                      {selectedInvoice.items.map((item, idx) => (
                        <tr key={item.id ?? idx}>
                          <th
                            scope="row"
                            className="px-4 py-3 text-sm font-medium text-[#111214]"
                          >
                            {item.description}
                          </th>
                          <td
                            data-label="Qty"
                            className="px-3 py-3 text-right text-[#5c6068] tabular-nums"
                          >
                            {item.quantity}
                          </td>
                          <td
                            data-label="Unit Price"
                            className="px-3 py-3 text-right text-[#5c6068] tabular-nums"
                          >
                            {formatIDR(item.unitPrice)}
                          </td>
                          <td
                            data-label="Amount"
                            className="px-4 py-3 text-right font-medium text-[#111214] tabular-nums"
                          >
                            {formatIDR(item.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals Summary */}
                <div className="mt-4 flex justify-end">
                  <div className="w-full max-w-[300px] space-y-1.5 text-xs tabular-nums">
                    <div className="flex justify-between text-[#5c6068]">
                      <span>Subtotal</span>
                      <span>{formatIDR(selectedInvoice.subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-[#5c6068]">
                      <span>PPN ({selectedInvoice.taxRate}%)</span>
                      <span>{formatIDR(selectedInvoice.taxAmount)}</span>
                    </div>
                    <div className="flex justify-between border-t border-black/[0.06] pt-2 text-sm font-semibold text-[#111214]">
                      <span>Total</span>
                      <span>{formatIDR(selectedInvoice.total)}</span>
                    </div>
                    <div className="flex justify-between text-[#2f573d]">
                      <span>Collected</span>
                      <span>- {formatIDR(selectedInvoice.amountPaid)}</span>
                    </div>
                    <div className="flex justify-between rounded-xl bg-[#f5f6f8] px-3 py-2 text-sm font-semibold text-[#111214]">
                      <span>Remaining Balance</span>
                      <span>{formatIDR(selectedInvoice.remainingAmount)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment History */}
              {selectedInvoice.payments.length > 0 ? (
                <div className="border-t border-black/[0.06] pt-5">
                  <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b909a]">
                    Payment Receipts ({selectedInvoice.payments.length})
                  </div>
                  <div className="space-y-2">
                    {selectedInvoice.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.05] bg-[#fafbfc] px-4 py-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="rounded-full bg-[#edf4ef] px-2.5 py-0.5 font-medium text-[#2f573d]">
                            {METHOD_LABELS[p.method] ?? p.method}
                          </span>
                          <span className="font-medium text-[#111214]">
                            {formatShortDate(p.paidAt)}
                          </span>
                          {p.referenceNo ? (
                            <span className="text-[#6b707a] tabular-nums">
                              Ref: {p.referenceNo}
                            </span>
                          ) : null}
                          {p.notes ? (
                            <span className="text-[#8b909a]">· {p.notes}</span>
                          ) : null}
                        </div>
                        <span className="text-sm font-semibold text-[#111214] tabular-nums">
                          + {formatIDR(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Notes */}
              {selectedInvoice.notes ? (
                <div className="rounded-2xl border border-black/[0.05] bg-[#fafbfc] px-4 py-3 text-xs text-[#5c6068]">
                  <span className="font-semibold text-[#111214]">Notes: </span>
                  {selectedInvoice.notes}
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>

      {/* Modals */}
      <RecordPaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        invoice={selectedInvoice}
        initialMilestoneId={paymentMilestoneId}
        onSuccess={handlePaymentSuccess}
      />

      <InvoiceFormModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={handleInvoiceCreated}
      />

      <PrintableInvoiceModal
        open={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        invoice={selectedInvoice}
        initialProfile={profile}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deletingInvoice) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
        title={`Delete ${deleteTarget?.invoiceNumber ?? "invoice"}?`}
        description={`This will permanently delete ${deleteTarget?.invoiceNumber ?? "this invoice"} (${deleteTarget?.title ?? ""}) along with its milestones, payment receipts, and timeline history. This action cannot be undone.`}
        confirmLabel="Delete Invoice"
        busy={deletingInvoice}
      />

      {/* Obsidian Toast Notification */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/10 bg-[#0b0c0e] px-5 py-2.5 text-xs font-medium text-white shadow-[0_14px_34px_rgba(9,10,12,0.35)]"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}
