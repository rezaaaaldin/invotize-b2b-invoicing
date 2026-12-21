"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Clock,
  Kanban,
  Layers,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import type { EstimateDTO, EstimatesResponse } from "@/types/invotize";
import { formatIDR, formatIDRCompact } from "@/lib/finance";
import {
  MicroDotMatrix,
  MicroEqualizerBars,
  RulerProgressBar,
} from "@/components/charts/Charts";
import { GradeBadge, StatusPill, formatShortDate } from "@/components/ui/Badges";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ConvertToInvoiceModal } from "./ConvertToInvoiceModal";
import { EstimateFormModal } from "./EstimateFormModal";

type EstimateStatus = "DRAFT" | "SENT" | "ACCEPTED" | "DECLINED";

const COLUMNS: Array<{
  key: EstimateStatus;
  title: string;
  dot: string;
}> = [
  { key: "DRAFT", title: "Draft", dot: "bg-[#8b909a]" },
  { key: "SENT", title: "Waiting on Client", dot: "bg-[#5a7d9a]" },
  { key: "ACCEPTED", title: "Accepted", dot: "bg-[#4f775d]" },
  { key: "DECLINED", title: "Declined", dot: "bg-[#b85648]" },
];

interface UndoToastState {
  estimateId: string;
  estimateNumber: string;
  previousStatus: EstimateStatus;
  newStatus: EstimateStatus;
}

export function EstimatesClient({
  initialData = null,
}: {
  initialData?: EstimatesResponse | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const openedFromQuery = useRef(false);

  const [data, setData] = useState<EstimatesResponse | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [listFilter, setListFilter] = useState<"ALL" | EstimateStatus>("ALL");
  const [search, setSearch] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<EstimateStatus | null>(null);
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const [infoToast, setInfoToast] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [convertingEstimate, setConvertingEstimate] = useState<EstimateDTO | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEstimate, setEditingEstimate] = useState<EstimateDTO | null>(null);
  const [deletingEstimate, setDeletingEstimate] = useState<EstimateDTO | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const loadEstimates = useCallback(async () => {
    try {
      const res = await fetch("/api/estimates", { cache: "no-store" });
      if (!res.ok) throw new Error("Could not load estimates.");
      const json: EstimatesResponse = await res.json();
      setData(json);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : "Failed to fetch estimates.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialData) return;
    loadEstimates();
  }, [initialData, loadEstimates]);

  // Support /estimates?new=1 deep-link from Dashboard & Quick Search
  useEffect(() => {
    if (searchParams.get("new") === "1" && !openedFromQuery.current) {
      openedFromQuery.current = true;
      setEditingEstimate(null);
      setFormOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!infoToast) return;
    const timer = setTimeout(() => setInfoToast(null), 3500);
    return () => clearTimeout(timer);
  }, [infoToast]);

  const moveEstimateStatus = async (
    estimate: EstimateDTO,
    targetStatus: EstimateStatus,
    skipToast = false
  ) => {
    if (estimate.status === targetStatus) return;
    setFeedbackError(null);

    if (estimate.convertedInvoiceId && targetStatus !== "ACCEPTED") {
      setFeedbackError(
        `${estimate.estimateNumber} has already been converted to ${estimate.convertedInvoiceNumber} and stays locked in Accepted.`
      );
      return;
    }

    const previousStatus = estimate.status;
    try {
      const res = await fetch(`/api/estimates/${estimate.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedbackError(json.error || "Could not update estimate status.");
        return;
      }
      await loadEstimates();
      if (!skipToast) {
        setInfoToast(null);
        setToast({
          estimateId: estimate.id,
          estimateNumber: estimate.estimateNumber,
          previousStatus,
          newStatus: targetStatus,
        });
      }
    } catch {
      setFeedbackError("Network error while moving estimate.");
    }
  };

  const handleUndo = async () => {
    if (!toast || !data) return;
    const est = data.estimates.find((e) => e.id === toast.estimateId);
    const prev = toast.previousStatus;
    setToast(null);
    if (est) {
      await moveEstimateStatus(est, prev, true);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEstimate) return;
    setDeletingBusy(true);
    setFeedbackError(null);
    try {
      const res = await fetch(`/api/estimates/${deletingEstimate.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedbackError(json.error || "Could not delete estimate.");
        return;
      }
      const deletedNum = deletingEstimate.estimateNumber;
      setDeletingEstimate(null);
      await loadEstimates();
      setToast(null);
      setInfoToast(`${deletedNum} deleted`);
    } catch {
      setFeedbackError("Network error while deleting estimate.");
    } finally {
      setDeletingBusy(false);
    }
  };

  const filteredList = useMemo(() => {
    const all = data?.estimates ?? [];
    return all.filter((e) => {
      if (listFilter !== "ALL" && e.status !== listFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.estimateNumber.toLowerCase().includes(q) ||
          e.title.toLowerCase().includes(q) ||
          e.client.name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data, listFilter, search]);

  const daysUntil = (iso: string) => {
    const diff = Math.ceil(
      (new Date(iso).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    );
    if (diff < 0) return `Expired ${Math.abs(diff)}d ago`;
    if (diff === 0) return "Expires today";
    return `${diff}d left`;
  };

  return (
    <div className="space-y-6">
      {/* Header matching ideas.mp4 + ideas-2.png calm typography */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-light tracking-tight text-[#111214] sm:text-[34px]">
            Estimates
          </h1>
          <p className="mt-1 text-sm text-[#6b707a]">
            Track quotes from draft to accepted — convert won deals into DP or full invoices in one click.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingEstimate(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 self-start rounded-full bg-[#111214] px-5 py-2.5 text-sm font-medium text-white shadow-[0_6px_18px_rgba(17,18,20,0.16)] transition hover:bg-[#23252a] sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          New Estimate
        </button>
      </div>

      {/* Board / List Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Estimates view mode"
          className="inline-flex rounded-full border border-black/[0.06] bg-white p-1"
        >
          <button
            type="button"
            onClick={() => setViewMode("board")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs transition ${
              viewMode === "board"
                ? "bg-[#111214] font-medium text-white"
                : "text-[#5c6068] hover:text-[#111214]"
            }`}
          >
            <Kanban className="h-3.5 w-3.5" />
            Board
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs transition ${
              viewMode === "list"
                ? "bg-[#111214] font-medium text-white"
                : "text-[#5c6068] hover:text-[#111214]"
            }`}
          >
            <List className="h-3.5 w-3.5" />
            List
          </button>
        </div>

        <p className="text-xs text-[#8b909a]">
          Drag cards across columns to update status & KPIs live
        </p>
      </div>

      {/* 4 Live Reactive KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-[#f8f9fb] text-[#111214]">
              <Layers className="h-4 w-4" />
            </span>
            <span className="text-[11px] font-medium text-[#8b909a]">
              {data ? `${data.kpis.inPipeline.count} open` : "—"}
            </span>
          </div>
          <div className="mt-4">
            <div className="text-xs text-[#5c6068]">In Pipeline</div>
            <div className="mt-1.5 flex items-end justify-between gap-2">
              <span
                title={data ? formatIDR(data.kpis.inPipeline.amount) : undefined}
                className="text-2xl font-light text-[#111214] tabular-nums"
              >
                {data ? formatIDRCompact(data.kpis.inPipeline.amount) : "—"}
              </span>
              <MicroDotMatrix ratio={0.62} />
            </div>
          </div>
        </div>

        <div className="inv-mist-hero flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
              {data ? `${data.kpis.readyToInvoice.count} accepted` : "—"}
            </span>
          </div>
          <div className="mt-4">
            <div className="text-xs text-white/85">Ready to Invoice</div>
            <div
              title={data ? formatIDR(data.kpis.readyToInvoice.amount) : undefined}
              className="mt-1.5 text-2xl font-light text-white tabular-nums"
            >
              {data ? formatIDRCompact(data.kpis.readyToInvoice.amount) : "—"}
            </div>
            <div className="mt-1 text-[11px] text-white/75">
              Awaiting 1-click DP / full conversion
            </div>
          </div>
        </div>

        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-[#f8f9fb] text-[#111214]">
              <Clock className="h-4 w-4" />
            </span>
            <span className="text-[11px] font-medium text-[#8b909a]">Next 7 days</span>
          </div>
          <div className="mt-4">
            <div className="text-xs text-[#5c6068]">Expiring This Week</div>
            <div className="mt-1.5 flex items-end justify-between gap-2">
              <div>
                <span className="text-2xl font-light text-[#111214] tabular-nums">
                  {data ? data.kpis.expiringThisWeek.count : "—"}
                </span>
                <span className="ml-2 text-xs text-[#8b909a] tabular-nums">
                  {data && data.kpis.expiringThisWeek.amount > 0
                    ? formatIDRCompact(data.kpis.expiringThisWeek.amount)
                    : "All clear"}
                </span>
              </div>
              <MicroEqualizerBars />
            </div>
          </div>
        </div>

        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-[#f8f9fb] text-[#111214]">
              <TrendingUp className="h-4 w-4" />
            </span>
            <span className="text-[11px] font-medium text-[#8b909a] tabular-nums">
              {data
                ? `${data.kpis.winRate.accepted}W · ${data.kpis.winRate.declined}L`
                : "—"}
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-[#5c6068]">Win Rate</span>
              <span className="text-2xl font-light text-[#111214] tabular-nums">
                {data ? `${data.kpis.winRate.pct}%` : "—"}
              </span>
            </div>
            <div className="mt-2.5">
              <RulerProgressBar pct={data?.kpis.winRate.pct ?? 0} />
            </div>
          </div>
        </div>
      </div>

      {feedbackError ? (
        <div
          role="alert"
          className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          <span>{feedbackError}</span>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            className="font-medium underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* BOARD VIEW: 4-Column Drag-and-Drop Kanban */}
      {viewMode === "board" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const colItems = (data?.estimates ?? []).filter(
              (e) => e.status === col.key
            );
            const colTotal = colItems.reduce((s, e) => s + e.total, 0);
            const isOver = dragOverCol === col.key;

            return (
              <div
                key={col.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.key) setDragOverCol(col.key);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col.key) setDragOverCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const id = e.dataTransfer.getData("text/plain") || draggedId;
                  setDraggedId(null);
                  const found = data?.estimates.find((item) => item.id === id);
                  if (found) moveEstimateStatus(found, col.key);
                }}
                className={`flex min-h-[420px] flex-col rounded-[24px] border p-3.5 transition ${
                  isOver
                    ? "border-[#111214] bg-white shadow-md"
                    : "border-black/[0.05] bg-[#eef0f3]/70"
                }`}
              >
                <div className="mb-3 flex items-center justify-between px-1.5">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                    <span className="text-xs font-medium text-[#111214]">
                      {col.title}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#6b707a] tabular-nums">
                      {colItems.length}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-[#6b707a] tabular-nums">
                    {formatIDRCompact(colTotal)}
                  </span>
                </div>

                <div className="flex-1 space-y-3">
                  {loading ? (
                    <>
                      <div className="h-36 animate-pulse rounded-[20px] bg-white/75" />
                      <div className="h-36 animate-pulse rounded-[20px] bg-white/55" />
                    </>
                  ) : colItems.length === 0 ? (
                    <div className="flex h-28 items-center justify-center rounded-2xl border border-dashed border-black/10 text-xs text-[#8b909a]">
                      Drop quote here
                    </div>
                  ) : (
                    colItems.map((est) => {
                      const isLocked = Boolean(est.convertedInvoiceId);
                      return (
                        <article
                          key={est.id}
                          draggable={!isLocked}
                          onDragStart={(e) => {
                            setDraggedId(est.id);
                            e.dataTransfer.setData("text/plain", est.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setDragOverCol(null);
                          }}
                          className={`rounded-[20px] border border-black/[0.06] bg-white p-4 shadow-[0_2px_8px_rgba(17,18,20,0.03)] transition ${
                            isLocked
                              ? "cursor-default"
                              : "cursor-grab active:cursor-grabbing hover:border-black/15 hover:shadow-md"
                          } ${draggedId === est.id ? "opacity-50" : "opacity-100"}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-medium text-[#8b909a] tabular-nums">
                                  {est.estimateNumber}
                                </span>
                                {!isLocked ? (
                                  <div className="flex items-center gap-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingEstimate(est);
                                        setFormOpen(true);
                                      }}
                                      aria-label={`Edit ${est.estimateNumber}`}
                                      className="rounded-full p-1 text-[#8b909a] transition hover:bg-[#f5f6f8] hover:text-[#111214]"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingEstimate(est)}
                                      aria-label={`Delete ${est.estimateNumber}`}
                                      className="rounded-full p-1 text-[#8b909a] transition hover:bg-[#faeeec] hover:text-[#8d3528]"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                ) : null}
                              </div>
                              <div className="mt-0.5 truncate text-sm font-medium text-[#111214]">
                                {est.client.name}
                              </div>
                            </div>
                            <GradeBadge grade={est.client.metrics.grade} compact />
                          </div>

                          <p className="mt-1 line-clamp-2 text-xs text-[#6b707a]">
                            {est.title}
                          </p>

                          <div className="mt-3.5 flex items-baseline justify-between gap-2">
                            <span className="text-base font-normal text-[#111214] tabular-nums">
                              {formatIDR(est.total)}
                            </span>
                            <span className="text-[11px] text-[#8b909a]">
                              {daysUntil(est.validUntil)}
                            </span>
                          </div>

                          {!isLocked && col.key !== "ACCEPTED" ? (
                            <div className="mt-3 flex items-center justify-between border-t border-black/[0.05] pt-2.5">
                              <span className="text-[10px] text-[#8b909a]">
                                Move to:
                              </span>
                              <div className="flex gap-1">
                                {col.key === "DRAFT" ? (
                                  <button
                                    type="button"
                                    onClick={() => moveEstimateStatus(est, "SENT")}
                                    className="rounded-full border border-black/[0.08] px-2.5 py-0.5 text-[10px] font-medium text-[#111214] hover:bg-[#111214] hover:text-white"
                                  >
                                    Sent
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => moveEstimateStatus(est, "ACCEPTED")}
                                  className="rounded-full border border-black/[0.08] px-2.5 py-0.5 text-[10px] font-medium text-[#111214] hover:bg-[#111214] hover:text-white"
                                >
                                  Accept
                                </button>
                              </div>
                            </div>
                          ) : null}

                          {col.key === "ACCEPTED" ? (
                            <div className="mt-3.5">
                              {est.convertedInvoiceId ? (
                                <Link
                                  href={`/invoices?selected=${est.convertedInvoiceId}`}
                                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-black/[0.1] bg-[#f5f6f8] px-4 py-2 text-xs font-medium text-[#111214] transition hover:bg-[#111214] hover:text-white"
                                >
                                  View {est.convertedInvoiceNumber || "Invoice"}
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConvertingEstimate(est)}
                                  className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[#111214] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#23252a]"
                                >
                                  Convert to Invoice
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          ) : null}
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* LIST VIEW: Filterable Responsive Table */
        <section className="inv-card overflow-hidden p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["ALL", "DRAFT", "SENT", "ACCEPTED", "DECLINED"] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setListFilter(st)}
                    className={`rounded-full px-3.5 py-1.5 text-xs transition ${
                      listFilter === st
                        ? "bg-[#111214] font-medium text-white"
                        : "border border-black/[0.07] bg-[#f8f9fb] text-[#5c6068] hover:text-[#111214]"
                    }`}
                  >
                    {st === "ALL"
                      ? "All"
                      : st === "SENT"
                        ? "Waiting"
                        : st.charAt(0) + st.slice(1).toLowerCase()}
                  </button>
                )
              )}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8b909a]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search estimate or client..."
                aria-label="Search estimates"
                className="w-full rounded-full border border-black/[0.08] bg-[#f8f9fb] py-2 pl-9 pr-4 text-xs text-[#111214] outline-none focus:border-[#111214] focus:bg-white"
              />
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="estimates-table-caption"
            className="inv-table-wrapper rounded-2xl border border-black/[0.06]"
          >
            <table className="inv-table text-sm">
              <caption id="estimates-table-caption" className="sr-only">
                Client estimates list with statuses and IDR totals
              </caption>
              <thead>
                <tr className="border-b border-black/[0.06] text-left text-[11px] font-medium uppercase tracking-wider text-[#8b909a]">
                  <th className="px-4 py-3">Estimate</th>
                  <th className="px-4 py-3">Client & Speed</th>
                  <th className="px-4 py-3">Amount (IDR)</th>
                  <th className="px-4 py-3">Valid Until</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {filteredList.map((est) => {
                  const isLocked = Boolean(est.convertedInvoiceId);
                  return (
                    <tr key={est.id} className="hover:bg-[#f8f9fb]">
                      <th className="px-4 py-3.5">
                        <div className="text-xs font-semibold text-[#111214] tabular-nums">
                          {est.estimateNumber}
                        </div>
                        <div className="text-xs text-[#6b707a]">{est.title}</div>
                      </th>
                      <td data-label="Client" className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-[#111214]">
                            {est.client.name}
                          </span>
                          <GradeBadge grade={est.client.metrics.grade} compact />
                        </div>
                      </td>
                      <td
                        data-label="Amount"
                        className="px-4 py-3.5 text-xs font-medium text-[#111214] tabular-nums"
                      >
                        {formatIDR(est.total)}
                      </td>
                      <td data-label="Valid Until" className="px-4 py-3.5 text-xs text-[#6b707a]">
                        {formatShortDate(est.validUntil)}
                      </td>
                      <td data-label="Status" className="px-4 py-3.5">
                        <StatusPill status={est.status} />
                      </td>
                      <td data-label="Action" className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!isLocked ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEstimate(est);
                                  setFormOpen(true);
                                }}
                                aria-label={`Edit ${est.estimateNumber}`}
                                className="rounded-full border border-black/[0.08] p-1.5 text-[#5c6068] hover:border-[#111214] hover:text-[#111214]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingEstimate(est)}
                                aria-label={`Delete ${est.estimateNumber}`}
                                className="rounded-full border border-black/[0.08] p-1.5 text-[#5c6068] hover:border-[#8d3528] hover:text-[#8d3528]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : null}

                          {est.status === "ACCEPTED" ? (
                            est.convertedInvoiceId ? (
                              <Link
                                href={`/invoices?selected=${est.convertedInvoiceId}`}
                                className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] px-3 py-1 text-xs font-medium text-[#111214] hover:bg-[#111214] hover:text-white"
                              >
                                {est.convertedInvoiceNumber || "View Invoice"}
                                <ArrowUpRight className="h-3 w-3" />
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConvertingEstimate(est)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#111214] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#23252a]"
                              >
                                Convert to Invoice
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() => moveEstimateStatus(est, "ACCEPTED")}
                              className="rounded-full border border-black/[0.08] px-3 py-1 text-xs text-[#5c6068] hover:border-[#111214] hover:text-[#111214]"
                            >
                              Mark Accepted
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Bottom Obsidian Undo Toast */}
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 rounded-full border border-white/15 bg-[#0d0f12] px-5 py-3 text-xs text-white shadow-2xl"
        >
          <span>
            <strong className="font-medium">{toast.estimateNumber}</strong> moved to{" "}
            <strong className="font-medium">
              {COLUMNS.find((c) => c.key === toast.newStatus)?.title}
            </strong>
          </span>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-medium text-[#111214] transition hover:bg-white/90"
          >
            <RotateCcw className="h-3 w-3" />
            Undo
          </button>
        </div>
      ) : infoToast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 rounded-full border border-white/15 bg-[#0d0f12] px-5 py-2.5 text-xs font-medium text-white shadow-2xl"
        >
          {infoToast}
        </div>
      ) : null}

      <ConvertToInvoiceModal
        estimate={convertingEstimate}
        onClose={() => setConvertingEstimate(null)}
        onConverted={(invoiceId) => {
          setConvertingEstimate(null);
          loadEstimates();
          router.push(`/invoices?selected=${invoiceId}`);
        }}
      />

      <EstimateFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingEstimate(null);
        }}
        estimate={editingEstimate}
        onSaved={(saved, wasEdit) => {
          setFormOpen(false);
          setEditingEstimate(null);
          loadEstimates();
          setToast(null);
          setInfoToast(
            wasEdit
              ? `${saved.estimateNumber} updated`
              : `${saved.estimateNumber} created`
          );
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingEstimate)}
        onClose={() => setDeletingEstimate(null)}
        onConfirm={handleConfirmDelete}
        title={
          deletingEstimate
            ? `Delete ${deletingEstimate.estimateNumber}?`
            : "Delete Estimate"
        }
        description={
          deletingEstimate
            ? `This permanently deletes "${deletingEstimate.title}" for ${deletingEstimate.client.name} (${formatIDR(deletingEstimate.total)}). This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete Estimate"
        busy={deletingBusy}
      />
    </div>
  );
}
