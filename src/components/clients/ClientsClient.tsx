"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Clock,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  FiveDotSpeedRating,
  MicroDotMatrix,
  MicroEqualizerBars,
  MicroNodeSparkline,
} from "@/components/charts/Charts";
import {
  formatShortDate,
  GradeBadge,
  StatusPill,
} from "@/components/ui/Badges";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ClientFormModal } from "@/components/clients/ClientFormModal";
import { DP_PRESETS, formatIDR, formatIDRCompact } from "@/lib/finance";
import type {
  ClientDetailDTO,
  ClientsResponse,
  ClientWithMetrics,
} from "@/types/invotize";

type GradeFilter = "ALL" | "A" | "B" | "CD" | "NEW";

const GRADE_FILTERS: Array<{ key: GradeFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "A", label: "Grade A" },
  { key: "B", label: "Grade B" },
  { key: "CD", label: "Grade C / D" },
  { key: "NEW", label: "New" },
];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export function ClientsClient({
  initialData = null,
  initialDetail = null,
}: {
  initialData?: ClientsResponse | null;
  initialDetail?: ClientDetailDTO | null;
}) {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("selected");

  const [data, setData] = useState<ClientsResponse | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (requestedId && initialData?.clients.some((c) => c.id === requestedId)) {
      return requestedId;
    }
    return requestedId ?? initialDetail?.id ?? initialData?.clients[0]?.id ?? null;
  });
  const [detail, setDetail] = useState<ClientDetailDTO | null>(initialDetail);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [gradeFilter, setGradeFilter] = useState<GradeFilter>("ALL");
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientWithMetrics | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClientWithMetrics | null>(null);
  const [deletingClient, setDeletingClient] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const fetchClients = useCallback(async (preferredId?: string | null) => {
    try {
      const res = await fetch("/api/clients", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load clients");
      const json = (await res.json()) as ClientsResponse;
      setData(json);
      setError(null);

      setSelectedId((current) => {
        const candidate = preferredId ?? current;
        if (candidate && json.clients.some((c) => c.id === candidate)) {
          return candidate;
        }
        return json.clients[0]?.id ?? null;
      });
    } catch {
      setError("Could not load clients. Please refresh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (requestedId && data?.clients.some((c) => c.id === requestedId)) {
      setSelectedId(requestedId);
    }
    if (initialData) return;
    void fetchClients(requestedId);
  }, [initialData, data, fetchClients, requestedId]);

  const filteredClients = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.clients.filter((c) => {
      if (gradeFilter === "A" && c.metrics.grade !== "A") return false;
      if (gradeFilter === "B" && c.metrics.grade !== "B") return false;
      if (
        gradeFilter === "CD" &&
        c.metrics.grade !== "C" &&
        c.metrics.grade !== "D"
      ) {
        return false;
      }
      if (gradeFilter === "NEW" && c.metrics.grade !== "NEW") return false;

      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [data, gradeFilter, search]);

  const activeClientId = useMemo(() => {
    if (!data) return null;
    if (selectedId && data.clients.some((c) => c.id === selectedId)) {
      return selectedId;
    }
    return filteredClients[0]?.id ?? data.clients[0]?.id ?? null;
  }, [data, selectedId, filteredClients]);

  const selectedSummary = useMemo(
    () => data?.clients.find((c) => c.id === activeClientId) ?? null,
    [data, activeClientId]
  );

  const fetchClientDetail = useCallback(async (id: string, signal?: AbortSignal) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/clients/${id}`, {
        cache: "no-store",
        signal,
      });
      if (!res.ok) return;
      const json = await res.json();
      if (!signal?.aborted && json?.client) {
        setDetail(json.client as ClientDetailDTO);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
    } finally {
      if (!signal?.aborted) {
        setLoadingDetail(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!activeClientId) {
      setDetail(null);
      return;
    }
    if (detail && detail.id === activeClientId) {
      return;
    }
    const controller = new AbortController();
    void fetchClientDetail(activeClientId, controller.signal);
    return () => controller.abort();
  }, [activeClientId, detail, fetchClientDetail]);

  const handleOpenCreate = () => {
    setEditingClient(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (client: ClientWithMetrics) => {
    setEditingClient(client);
    setFormOpen(true);
  };

  const handleSavedClient = async (saved: ClientWithMetrics) => {
    const wasEdit = Boolean(editingClient);
    await fetchClients(saved.id);
    await fetchClientDetail(saved.id);
    setToast(wasEdit ? `${saved.name} updated` : `${saved.name} added`);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingClient(true);
    try {
      const list =
        filteredClients.length > 0 ? filteredClients : data?.clients ?? [];
      const idx = list.findIndex((c) => c.id === deleteTarget.id);
      const nextId = list[idx + 1]?.id ?? list[idx - 1]?.id ?? null;

      const res = await fetch(`/api/clients/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setToast(json?.error || "Failed to delete client.");
        return;
      }

      setDeleteTarget(null);
      setDetail(null);
      setSelectedId(nextId);
      await fetchClients(nextId);
      setToast("Client deleted");
    } catch {
      setToast("Network error while deleting client.");
    } finally {
      setDeletingClient(false);
    }
  };

  const summary = data?.summary;

  const ratedCount = useMemo(
    () => (data?.clients ?? []).filter((c) => c.metrics.score !== null).length,
    [data]
  );

  const slowOutstanding = useMemo(
    () =>
      (data?.clients ?? [])
        .filter((c) => c.metrics.grade === "C" || c.metrics.grade === "D")
        .reduce((sum, c) => sum + c.metrics.outstandingBalance, 0),
    [data]
  );

  const payTimeBars = useMemo(() => {
    const vals = (data?.clients ?? [])
      .map((c) => c.metrics.avgPayDays)
      .filter((v): v is number => v !== null && v > 0);
    return vals.length >= 4 ? vals.slice(0, 12) : undefined;
  }, [data]);

  const activeClient =
    detail && detail.id === activeClientId ? detail : selectedSummary;
  const activeMetrics = activeClient?.metrics ?? null;
  const isRiskyActive =
    activeMetrics?.grade === "C" || activeMetrics?.grade === "D";

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-light tracking-tight text-[#111214]">
            Clients
          </h1>
          <p className="mt-1 text-sm text-[#6b707a]">
            Payment speed intelligence and automated DP recommendations
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 rounded-full bg-[#111214] px-5 py-2.5 text-sm font-medium text-white shadow-[0_8px_20px_rgba(17,18,20,0.16)] transition hover:bg-[#23262b]"
        >
          <Plus className="h-4 w-4" />
          New Client
        </button>
      </div>

      {/* Top 4 KPI Cards (ideas-2.png style) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. Total Active Clients */}
        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6b707a]">
              Total Active Clients
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f5f6f8] text-[#111214]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <div className="text-3xl font-light tracking-tight text-[#111214] tabular-nums">
                {loading ? "—" : summary?.totalClients ?? 0}
              </div>
              <div className="mt-1 text-xs text-[#8b909a] tabular-nums">
                {ratedCount} scored ·{" "}
                {Math.max(0, (summary?.totalClients ?? 0) - ratedCount)} new
              </div>
            </div>
            <MicroDotMatrix
              ratio={
                summary && summary.totalClients > 0
                  ? ratedCount / summary.totalClients
                  : 0.5
              }
            />
          </div>
        </div>

        {/* 2. Avg. Pay Time */}
        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6b707a]">
              Avg. Pay Time
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f5f6f8] text-[#111214]">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <div className="text-3xl font-light tracking-tight text-[#111214] tabular-nums">
                {loading ? "—" : `${summary?.avgPayDays ?? 0} days`}
              </div>
              <div className="mt-1 text-xs text-[#8b909a]">
                Company-wide settlement avg
              </div>
            </div>
            <MicroEqualizerBars values={payTimeBars} />
          </div>
        </div>

        {/* 3. Fastest Payer (Atmospheric Mist Hero Card) */}
        <div className="inv-mist-hero flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-white/85">
              Fastest Payer
            </span>
            <button
              type="button"
              disabled={!summary?.fastestClient}
              onClick={() => {
                if (!summary?.fastestClient) return;
                setGradeFilter("ALL");
                setSearch("");
                setSelectedId(summary.fastestClient.id);
              }}
              aria-label="Inspect fastest paying client"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#111214] shadow-sm transition hover:scale-105 disabled:opacity-50"
            >
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
          {summary?.fastestClient ? (
            <div className="mt-3">
              <div className="truncate text-base font-medium text-white">
                {summary.fastestClient.name}
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="text-3xl font-light tracking-tight text-white tabular-nums">
                  ~{summary.fastestClient.avgPayDays}d avg
                </span>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm tabular-nums">
                  Grade {summary.fastestClient.grade} · {summary.fastestClient.score}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <div className="text-lg font-light text-white/90">
                Awaiting settlements
              </div>
              <div className="mt-0.5 text-xs text-white/70">
                Scores appear after first payment
              </div>
            </div>
          )}
        </div>

        {/* 4. Slow / At-Risk Payers */}
        <div className="inv-card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6b707a]">
              Slow / At-Risk Payers
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faeeec] text-[#8d3528]">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-light tracking-tight text-[#111214] tabular-nums">
                {loading ? "—" : summary?.slowClientsCount ?? 0}
              </span>
              <span className="text-xs text-[#8b909a]">Grade C / D</span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-[#5c6068] tabular-nums">
              <span>
                At-risk AR:{" "}
                <strong className="font-medium text-[#8d3528]">
                  {formatIDR(slowOutstanding)}
                </strong>
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-[#8b909a] tabular-nums">
              Total outstanding: {formatIDRCompact(summary?.totalOutstanding ?? 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Grade Filter Pills + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {GRADE_FILTERS.map((opt) => {
            const active = gradeFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setGradeFilter(opt.key)}
                className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                  active
                    ? "bg-[#111214] text-white shadow-[0_6px_14px_rgba(17,18,20,0.14)]"
                    : "border border-black/[0.06] bg-white text-[#5c6068] hover:border-black/15 hover:text-[#111214]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8b909a]" />
          <input
            type="search"
            placeholder="Search clients, industry, contact..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-full border border-black/[0.08] bg-white py-2 pl-10 pr-4 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
          />
        </div>
      </div>

      {error ? (
        <div className="inv-card p-6 text-sm text-[#8d3528]">{error}</div>
      ) : null}

      {/* Master-Detail Split Grid (5 cols list + 7 cols intelligence panel) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left 5 Cols: Client Speed Score Cards */}
        <div className="space-y-3 lg:col-span-5">
          {loading ? (
            Array.from({ length: 5 }, (_, i) => (
              <div
                key={i}
                className="inv-card h-32 animate-pulse bg-white/80"
              />
            ))
          ) : filteredClients.length === 0 ? (
            <div className="inv-card flex flex-col items-center justify-center p-10 text-center">
              <p className="text-sm font-medium text-[#111214]">
                No clients match your filter
              </p>
              <p className="mt-1 text-xs text-[#6b707a]">
                Try another grade filter or add a new client.
              </p>
              <button
                type="button"
                onClick={handleOpenCreate}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#111214] px-4 py-2 text-xs font-medium text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Client
              </button>
            </div>
          ) : (
            filteredClients.map((client) => {
              const isSelected = activeClientId === client.id;
              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => setSelectedId(client.id)}
                  className={`inv-card w-full p-4 text-left transition sm:p-5 ${
                    isSelected
                      ? "ring-2 ring-[#111214] shadow-[0_10px_28px_rgba(17,18,20,0.08)]"
                      : "hover:border-black/[0.14]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-medium transition ${
                          isSelected
                            ? "bg-[#111214] text-white"
                            : "bg-[#f3f4f6] text-[#111214]"
                        }`}
                      >
                        {getInitials(client.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-[#111214]">
                          {client.name}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-[#8b909a]">
                          {client.industry} · {client.contactName}
                        </div>
                      </div>
                    </div>

                    <GradeBadge grade={client.metrics.grade} compact />
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-black/[0.05] pt-3">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-[#111214] tabular-nums">
                        {client.metrics.score !== null
                          ? `${client.metrics.score} / 100`
                          : "Unrated"}
                      </span>
                      <FiveDotSpeedRating dots={client.metrics.speedDots} />
                    </div>

                    <div className="text-right text-xs text-[#6b707a] tabular-nums">
                      <span>
                        {client.metrics.avgPayDays !== null
                          ? `~${client.metrics.avgPayDays}d avg`
                          : "No history"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[#8b909a]">
                      {client.metrics.invoiceCount} invoice
                      {client.metrics.invoiceCount === 1 ? "" : "s"}
                    </span>
                    <span className="text-[#5c6068]">
                      Outstanding:{" "}
                      <strong className="font-medium text-[#111214]">
                        {formatIDR(client.metrics.outstandingBalance)}
                      </strong>
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right 7 Cols: Deep Client Intelligence Panel */}
        <section className="lg:col-span-7">
          <div className="inv-card p-6 sm:p-7">
            {loading ? (
              <div className="space-y-4">
                <div className="h-16 animate-pulse rounded-2xl bg-[#f3f4f6]" />
                <div className="h-56 animate-pulse rounded-2xl bg-[#f3f4f6]" />
                <div className="h-44 animate-pulse rounded-2xl bg-[#f3f4f6]" />
              </div>
            ) : !activeClient || !activeMetrics ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f5f6f8] text-[#111214]">
                  <Building2 className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-lg font-normal text-[#111214]">
                  Select a client
                </h2>
                <p className="mt-1 max-w-sm text-sm text-[#6b707a]">
                  Choose a client on the left to inspect payment velocity, DP recommendations, and billing history.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Client Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#111214] text-sm font-medium text-white">
                      {getInitials(activeClient.name)}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-2xl font-light tracking-tight text-[#111214]">
                          {activeClient.name}
                        </h2>
                        <GradeBadge
                          grade={activeMetrics.grade}
                          avgPayDays={activeMetrics.avgPayDays}
                        />
                      </div>
                      <div className="mt-1 text-xs font-medium text-[#6b707a]">
                        {activeClient.industry} · Contact: {activeClient.contactName}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6b707a]">
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 text-[#8b909a]" />
                          {activeClient.email}
                        </span>
                        {activeClient.phone ? (
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <Phone className="h-3.5 w-3.5 text-[#8b909a]" />
                            {activeClient.phone}
                          </span>
                        ) : null}
                      </div>
                      {activeClient.address ? (
                        <div className="mt-1 inline-flex items-start gap-1.5 text-xs text-[#8b909a]">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{activeClient.address}</span>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(activeClient)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 py-2 text-xs font-medium text-[#111214] transition hover:border-black/25"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Client
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(activeClient)}
                      aria-label={`Delete ${activeClient.name}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#eccac5] bg-white px-3.5 py-2 text-xs font-medium text-[#8d3528] transition hover:bg-[#faeeec]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>

                {/* Dark Obsidian Score Showcase Block */}
                <div className="inv-obsidian p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50">
                        Payment Speed Intelligence
                      </div>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span className="text-4xl font-light tracking-tight text-white tabular-nums">
                          {activeMetrics.score !== null ? activeMetrics.score : "NEW"}
                        </span>
                        {activeMetrics.score !== null ? (
                          <span className="text-base font-light text-white/45">
                            / 100
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <FiveDotSpeedRating dots={activeMetrics.speedDots} dark />
                        <span className="text-xs text-white/70">
                          {activeMetrics.gradeLabel}
                        </span>
                      </div>
                    </div>

                    {/* Pay Days Trend Sparkline */}
                    <div className="flex flex-col items-start rounded-2xl border border-white/[0.08] bg-white/[0.04] px-4 py-3 sm:items-end">
                      <span className="text-[11px] font-medium text-white/55">
                        Pay Days Trend
                      </span>
                      <div className="mt-1.5">
                        {activeMetrics.payDaysHistory.length >= 2 ? (
                          <MicroNodeSparkline
                            values={activeMetrics.payDaysHistory}
                            dark
                          />
                        ) : (
                          <span className="text-xs text-white/40">
                            Need ≥2 settled invoices
                          </span>
                        )}
                      </div>
                      {activeMetrics.payDaysHistory.length >= 2 ? (
                        <span className="mt-1 text-[10px] text-white/45 tabular-nums">
                          {activeMetrics.payDaysHistory.join("d → ")}d
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Key Speed Metrics Row */}
                  <div className="mt-5 grid grid-cols-3 gap-2.5">
                    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3">
                      <div className="text-[11px] text-white/50">Avg. Pay Days</div>
                      <div className="mt-1 text-lg font-light text-white tabular-nums">
                        {activeMetrics.avgPayDays !== null
                          ? `${activeMetrics.avgPayDays}d`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3">
                      <div className="text-[11px] text-white/50">On-Time Rate</div>
                      <div className="mt-1 text-lg font-light text-white tabular-nums">
                        {activeMetrics.onTimeRate !== null
                          ? `${activeMetrics.onTimeRate}%`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-3">
                      <div className="text-[11px] text-white/50">Active Overdue</div>
                      <div className="mt-1 text-lg font-light text-white tabular-nums">
                        {activeMetrics.overdueCount}
                      </div>
                    </div>
                  </div>

                  {/* Smart DP Policy Recommendation Card */}
                  <div
                    className={`mt-4 rounded-2xl p-4 ${
                      isRiskyActive ? "inv-mist-copper" : "inv-mist-teal"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
                          {isRiskyActive ? (
                            <ShieldAlert className="h-4 w-4" />
                          ) : activeMetrics.grade === "NEW" ? (
                            <Sparkles className="h-4 w-4" />
                          ) : (
                            <ShieldCheck className="h-4 w-4" />
                          )}
                        </span>
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">
                            Smart DP Policy Recommendation
                          </div>
                          <div className="mt-0.5 text-sm font-medium text-white">
                            {activeMetrics.recommendationTitle}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-white/75">
                            {activeMetrics.recommendationReason}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                        {DP_PRESETS[activeMetrics.recommendedPreset].shortLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Financial Summary Metrics */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-2xl border border-black/[0.06] bg-[#fafbfc] p-3.5">
                    <div className="text-[11px] text-[#8b909a]">Total Billed</div>
                    <div className="mt-1 text-sm font-semibold text-[#111214] tabular-nums">
                      {formatIDR(activeMetrics.totalBilled)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-black/[0.06] bg-[#fafbfc] p-3.5">
                    <div className="text-[11px] text-[#8b909a]">Total Collected</div>
                    <div className="mt-1 text-sm font-semibold text-[#2f573d] tabular-nums">
                      {formatIDR(activeMetrics.totalPaid)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-black/[0.06] bg-[#fafbfc] p-3.5">
                    <div className="text-[11px] text-[#8b909a]">
                      Outstanding Balance
                    </div>
                    <div className="mt-1 text-sm font-semibold text-[#111214] tabular-nums">
                      {formatIDR(activeMetrics.outstandingBalance)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-black/[0.06] bg-[#fafbfc] p-3.5">
                    <div className="text-[11px] text-[#8b909a]">
                      Active DP Schedules
                    </div>
                    <div className="mt-1 text-sm font-semibold text-[#111214] tabular-nums">
                      {activeMetrics.activeInstallmentCount} active
                    </div>
                  </div>
                </div>

                {/* Linked Invoices History */}
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b909a]">
                      <Receipt className="h-3.5 w-3.5" />
                      Linked Invoices (
                      {detail && detail.id === activeClientId
                        ? detail.invoices.length
                        : activeMetrics.invoiceCount}
                      )
                    </div>
                    <Link
                      href="/invoices"
                      className="text-xs font-medium text-[#5c6068] hover:text-[#111214]"
                    >
                      All Invoices →
                    </Link>
                  </div>

                  {loadingDetail && (!detail || detail.id !== activeClientId) ? (
                    <div className="space-y-2">
                      <div className="h-14 animate-pulse rounded-2xl bg-[#f3f4f6]" />
                      <div className="h-14 animate-pulse rounded-2xl bg-[#f3f4f6]" />
                    </div>
                  ) : detail && detail.id === activeClientId && detail.invoices.length > 0 ? (
                    <div className="space-y-2">
                      {detail.invoices.map((inv) => (
                        <Link
                          key={inv.id}
                          href={`/invoices?selected=${inv.id}`}
                          className="group flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-white px-4 py-3 transition hover:border-black/20 hover:bg-[#fafbfc]"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-[#111214] tabular-nums">
                                {inv.invoiceNumber}
                              </span>
                              <span className="truncate text-sm text-[#111214]">
                                {inv.title}
                              </span>
                              {inv.paymentScheme === "INSTALLMENT" ? (
                                <span className="rounded-full bg-[#f3f4f6] px-2 py-0.5 text-[10px] font-medium text-[#5c6068]">
                                  DP
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-0.5 text-xs text-[#8b909a]">
                              Issued {formatShortDate(inv.issueDate)} · Due{" "}
                              {formatShortDate(inv.dueDate)}
                              {inv.paidAt
                                ? ` · Paid ${formatShortDate(inv.paidAt)}`
                                : ""}
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-medium text-[#111214] tabular-nums">
                              {formatIDR(inv.total)}
                            </span>
                            <StatusPill status={inv.status} />
                            <ArrowUpRight className="h-4 w-4 text-[#8b909a] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#111214]" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-black/[0.1] px-4 py-6 text-center text-xs text-[#8b909a]">
                      No invoices issued for this client yet.
                    </div>
                  )}
                </div>

                {/* Linked Estimates History */}
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8b909a]">
                      <FileText className="h-3.5 w-3.5" />
                      Linked Estimates (
                      {detail && detail.id === activeClientId
                        ? detail.estimates.length
                        : 0}
                      )
                    </div>
                    <Link
                      href="/estimates"
                      className="text-xs font-medium text-[#5c6068] hover:text-[#111214]"
                    >
                      Estimates Pipeline →
                    </Link>
                  </div>

                  {loadingDetail && (!detail || detail.id !== activeClientId) ? (
                    <div className="h-14 animate-pulse rounded-2xl bg-[#f3f4f6]" />
                  ) : detail && detail.id === activeClientId && detail.estimates.length > 0 ? (
                    <div className="space-y-2">
                      {detail.estimates.map((est) => (
                        <Link
                          key={est.id}
                          href={
                            est.convertedInvoiceId
                              ? `/invoices?selected=${est.convertedInvoiceId}`
                              : "/estimates"
                          }
                          className="group flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-white px-4 py-3 transition hover:border-black/20 hover:bg-[#fafbfc]"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-[#111214] tabular-nums">
                                {est.estimateNumber}
                              </span>
                              <span className="truncate text-sm text-[#111214]">
                                {est.title}
                              </span>
                            </div>
                            <div className="mt-0.5 text-xs text-[#8b909a]">
                              Issued {formatShortDate(est.issueDate)} · Valid until{" "}
                              {formatShortDate(est.validUntil)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-medium text-[#111214] tabular-nums">
                              {formatIDR(est.total)}
                            </span>
                            <StatusPill status={est.status} />
                            <ArrowUpRight className="h-4 w-4 text-[#8b909a] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#111214]" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-black/[0.1] px-4 py-6 text-center text-xs text-[#8b909a]">
                      No estimates created for this client yet.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Create / Edit Client Modal */}
      <ClientFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        client={editingClient}
        onSaved={handleSavedClient}
      />

      {/* Delete Client Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deletingClient) setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
        title={`Delete ${deleteTarget?.name ?? "client"}?`}
        description={`Deleting ${deleteTarget?.name ?? "this client"} will permanently remove all linked estimates, invoices, payment milestones, and receipts for this client. This action cannot be undone.`}
        confirmLabel="Delete Client"
        busy={deletingClient}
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
