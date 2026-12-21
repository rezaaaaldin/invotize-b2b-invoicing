"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Clock,
  FileText,
  Plus,
  Wallet,
} from "lucide-react";
import type { DashboardResponse } from "@/types/invotize";
import { formatIDR, formatIDRCompact } from "@/lib/finance";
import {
  CollectedVsInvoicedChart,
  MicroDotMatrix,
  MicroEqualizerBars,
  MicroNodeSparkline,
  RadialArcGauge,
} from "@/components/charts/Charts";
import { StatusPill, formatShortDate } from "@/components/ui/Badges";

export function OverviewClient({
  initialData = null,
}: {
  initialData?: DashboardResponse | null;
}) {
  const [range, setRange] = useState<"3m" | "12m">(initialData?.range ?? "12m");
  const [data, setData] = useState<DashboardResponse | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const cacheRef = useRef<Partial<Record<"3m" | "12m", DashboardResponse>>>(
    initialData ? { [initialData.range]: initialData } : {}
  );

  const loadDashboard = useCallback(async (selectedRange: "3m" | "12m") => {
    const cached = cacheRef.current[selectedRange];
    if (cached) {
      setData(cached);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/dashboard?range=${selectedRange}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load overview metrics.");
      const json: DashboardResponse = await res.json();
      cacheRef.current[selectedRange] = json;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(range);
  }, [range, loadDashboard]);

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const firstName = data?.user.name.split(" ")[0] || "there";

  return (
    <div className="space-y-6">
      {/* Page Header (layout modeled on ideas.mp4, typography on ideas-2.png) */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-light tracking-tight text-[#111214] sm:text-[34px]">
            Good morning, {firstName}
          </h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[#6b707a]">
            <span>{todayFormatted}</span>
            <span className="text-black/20">·</span>
            {data ? (
              data.overdueSummary.count > 0 ? (
                <Link
                  href="/invoices"
                  className="inline-flex items-center gap-1.5 font-medium text-[#8d3528] hover:underline"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#b85648]" />
                  {data.overdueSummary.count} invoice
                  {data.overdueSummary.count > 1 ? "s" : ""} overdue ·{" "}
                  <span className="tabular-nums">
                    {formatIDR(data.overdueSummary.totalRemaining)}
                  </span>{" "}
                  remaining
                </Link>
              ) : (
                <span className="text-[#2f573d]">All invoices are on schedule</span>
              )
            ) : (
              <span>Loading billing pulse...</span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/estimates?new=1"
            className="rounded-full border border-black/[0.08] bg-white px-4 py-2.5 text-sm font-normal text-[#111214] transition hover:border-black/20"
          >
            New Estimate
          </Link>
          <Link
            href="/invoices?new=1"
            className="inline-flex items-center gap-2 rounded-full bg-[#111214] px-5 py-2.5 text-sm font-medium text-white shadow-[0_6px_18px_rgba(17,18,20,0.16)] transition hover:bg-[#23252a]"
          >
            <Plus className="h-4 w-4" />
            New Invoice
          </Link>
        </div>
      </div>

      {error ? (
        <div className="inv-card border-red-200 bg-red-50/70 p-6 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {/* Main Hero Row: Left ~68% Collected vs Invoiced Chart + Right ~32% Obsidian Invoices Health */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Hero Card */}
        <section className="inv-card flex flex-col justify-between p-6 sm:p-7 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#8b909a]">
                Collected vs Invoiced
              </div>
              <div className="mt-2 text-3xl font-light tracking-tight text-[#111214] tabular-nums sm:text-[40px]">
                {data ? formatIDR(data.heroCollected) : "Rp —"}
              </div>
              <p className="mt-1 text-xs text-[#6b707a] tabular-nums">
                {data
                  ? `Collected (solid) vs invoiced (dashed) · ${formatIDR(data.heroCollectedThisMonth)} collected this month`
                  : "Calculating revenue timeline..."}
              </p>
            </div>

            {/* 3 Months / 12 Months Toggle (ideas.mp4 interaction, ideas-2.png pill style) */}
            <div
              role="group"
              aria-label="Chart range"
              className="inline-flex rounded-full border border-black/[0.06] bg-[#f5f6f8] p-1"
            >
              {(["3m", "12m"] as const).map((key) => {
                const active = range === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRange(key)}
                    className={`rounded-full px-4 py-1.5 text-xs transition ${
                      active
                        ? "bg-[#111214] font-medium text-white shadow-sm"
                        : "text-[#5c6068] hover:text-[#111214]"
                    }`}
                  >
                    {key === "3m" ? "3 Months" : "12 Months"}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`mt-5 transition-opacity ${loading && data ? "opacity-50" : "opacity-100"}`}>
            {loading && !data ? (
              <div className="h-[225px] animate-pulse rounded-2xl bg-[#f3f4f6]" />
            ) : (
              <CollectedVsInvoicedChart series={data?.series ?? []} />
            )}
          </div>
        </section>

        {/* Right Obsidian Card: Invoices Health (ideas-2.png dark panel + radial dial gauge) */}
        <section className="inv-obsidian flex flex-col justify-between p-6 sm:p-7 lg:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-normal text-white">Invoices Health</h2>
              <p className="text-xs text-white/50">Collection & on-time rhythm</p>
            </div>
            <Link
              href="/clients"
              aria-label="Inspect client payment scores"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white transition hover:bg-white hover:text-[#111214]"
            >
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="my-3">
            <RadialArcGauge
              score={data?.health.score ?? 0}
              label={data?.health.label ?? "Calculating"}
            />
          </div>

          {/* 3 Dark Pill Breakdown Rows (inspired by Program left-column pills in ideas-2.png) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.04] px-4 py-2.5 text-xs">
              <span className="text-white/65">Collection rate</span>
              <span className="font-medium text-white tabular-nums">
                {data ? `${data.health.collectionRatePct}%` : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.04] px-4 py-2.5 text-xs">
              <span className="text-white/65">On-time settlements</span>
              <span className="font-medium text-white tabular-nums">
                {data ? `${data.health.onTimeRatePct}%` : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.04] px-4 py-2.5 text-xs">
              <span className="text-white/65">Overdue ratio</span>
              <span className="font-medium text-white tabular-nums">
                {data ? `${data.health.overdueRatioPct}%` : "—"}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Row: 4 Signature KPI Cards (1 Atmospheric Mist Callout + 3 Crisp Monochrome Micro-Chart Cards) */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Atmospheric Mist Hero Card (ideas-2.png AI Insight aesthetic) */}
        <Link
          href="/invoices"
          className="inv-mist-hero group flex flex-col justify-between p-6 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white">
              <Wallet className="h-4 w-4" />
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#111214] transition group-hover:scale-105">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-6">
            <div className="text-xs font-medium text-white/80">Collected This Month</div>
            <div className="mt-1.5 text-2xl font-light tracking-tight text-white tabular-nums">
              {data ? formatIDRCompact(data.kpis.collectedThisMonth.amount) : "—"}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-xs text-white/75 tabular-nums">
                {data ? `${data.kpis.collectedThisMonth.count} payments settled` : "..."}
              </span>
              <MicroNodeSparkline
                values={data?.kpis.collectedThisMonth.spark ?? []}
                dark
              />
            </div>
          </div>
        </Link>

        {/* Card 2: Awaiting Payment (incl. Active DP Schedules) */}
        <Link
          href="/invoices"
          className="inv-card group flex flex-col justify-between p-6 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.08] bg-[#f8f9fb] text-[#111214]">
              <Clock className="h-4 w-4" />
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111214] text-white transition group-hover:scale-105">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-6">
            <div className="text-xs font-medium text-[#5c6068]">Awaiting Payment</div>
            <div className="mt-1 text-[11px] text-[#8b909a]">
              {data
                ? `${data.kpis.awaitingPayment.count} open · ${data.kpis.awaitingPayment.partialCount} in DP milestones`
                : "..."}
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <span className="text-2xl font-light tracking-tight text-[#111214] tabular-nums">
                {data ? formatIDRCompact(data.kpis.awaitingPayment.amount) : "—"}
              </span>
              <MicroDotMatrix
                ratio={
                  data && data.kpis.awaitingPayment.count > 0
                    ? Math.min(1, 0.35 + data.kpis.awaitingPayment.partialCount * 0.2)
                    : 0.45
                }
              />
            </div>
          </div>
        </Link>

        {/* Card 3: Overdue Exposure */}
        <Link
          href="/invoices"
          className="inv-card group flex flex-col justify-between p-6 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.08] bg-[#f8f9fb] text-[#111214]">
              <AlertCircle className="h-4 w-4" />
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111214] text-white transition group-hover:scale-105">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-6">
            <div className="text-xs font-medium text-[#5c6068]">Overdue Balance</div>
            <div className="mt-1 text-[11px] text-[#8b909a]">
              {data
                ? `${data.kpis.overdueExposure.count} invoice${data.kpis.overdueExposure.count === 1 ? "" : "s"} past due`
                : "..."}
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <span className="text-2xl font-light tracking-tight text-[#111214] tabular-nums">
                {data ? formatIDRCompact(data.kpis.overdueExposure.amount) : "—"}
              </span>
              <MicroEqualizerBars />
            </div>
          </div>
        </Link>

        {/* Card 4: Active Estimates Pipeline */}
        <Link
          href="/estimates"
          className="inv-card group flex flex-col justify-between p-6 transition hover:-translate-y-0.5"
        >
          <div className="flex items-start justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.08] bg-[#f8f9fb] text-[#111214]">
              <FileText className="h-4 w-4" />
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111214] text-white transition group-hover:scale-105">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-6">
            <div className="text-xs font-medium text-[#5c6068]">Estimates Pipeline</div>
            <div className="mt-1 text-[11px] text-[#8b909a]">
              {data
                ? `${data.kpis.activeEstimates.count} active · ${data.kpis.activeEstimates.readyCount} ready to invoice`
                : "..."}
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <span className="text-2xl font-light tracking-tight text-[#111214] tabular-nums">
                {data ? formatIDRCompact(data.kpis.activeEstimates.amount) : "—"}
              </span>
              <MicroNodeSparkline values={[34, 48, 42, 66, 74, 88]} />
            </div>
          </div>
        </Link>
      </div>

      {/* Attention Queue Strip: Direct Action Links into Invoices */}
      {data && data.recentAttention.length > 0 ? (
        <section className="inv-card p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-medium text-[#111214]">Needs Follow-Up</h2>
              <p className="text-xs text-[#8b909a]">
                Open invoices & pending DP settlements prioritized by due date
              </p>
            </div>
            <Link
              href="/invoices"
              className="text-xs font-medium text-[#111214] underline underline-offset-4"
            >
              Open Invoices Workspace
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {data.recentAttention.map((item) => (
              <Link
                key={item.id}
                href={`/invoices?selected=${item.id}`}
                className="flex flex-col justify-between rounded-2xl border border-black/[0.06] bg-[#f8f9fb] p-4 transition hover:border-black/20 hover:bg-white"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#5c6068] tabular-nums">
                    {item.invoiceNumber}
                  </span>
                  <StatusPill status={item.status} />
                </div>
                <div className="mt-3 text-sm font-medium text-[#111214]">
                  {item.clientName}
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-base font-light text-[#111214] tabular-nums">
                    {formatIDR(item.remaining)}
                  </span>
                  <span className="text-[11px] text-[#8b909a]">
                    Due {formatShortDate(item.dueDate)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
