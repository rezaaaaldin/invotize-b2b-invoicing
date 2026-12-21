"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  FileText,
  Plus,
  Receipt,
  Search,
  Users,
} from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { GradeBadge, StatusPill } from "@/components/ui/Badges";
import { formatIDR } from "@/lib/finance";
import type {
  ClientsResponse,
  EstimatesResponse,
  InvoicesResponse,
} from "@/types/invotize";

interface SearchCatalog {
  invoices: InvoicesResponse["invoices"];
  estimates: EstimatesResponse["estimates"];
  clients: ClientsResponse["clients"];
}

export function CommandPaletteModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [catalog, setCatalog] = useState<SearchCatalog | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch("/api/invoices", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : { invoices: [] }
      ),
      fetch("/api/estimates", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : { estimates: [] }
      ),
      fetch("/api/clients", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : { clients: [] }
      ),
    ])
      .then(([inv, est, cli]) => {
        if (cancelled) return;
        setCatalog({
          invoices: inv.invoices ?? [],
          estimates: est.estimates ?? [],
          clients: cli.clients ?? [],
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const navigate = (href: string) => {
    onClose();
    router.push(href);
  };

  const results = useMemo(() => {
    if (!catalog) return { invoices: [], estimates: [], clients: [] };
    const q = query.trim().toLowerCase();
    if (!q) {
      return {
        invoices: catalog.invoices.slice(0, 4),
        estimates: catalog.estimates.slice(0, 3),
        clients: catalog.clients.slice(0, 3),
      };
    }
    return {
      invoices: catalog.invoices
        .filter(
          (i) =>
            i.invoiceNumber.toLowerCase().includes(q) ||
            i.title.toLowerCase().includes(q) ||
            i.client.name.toLowerCase().includes(q)
        )
        .slice(0, 5),
      estimates: catalog.estimates
        .filter(
          (e) =>
            e.estimateNumber.toLowerCase().includes(q) ||
            e.title.toLowerCase().includes(q) ||
            e.client.name.toLowerCase().includes(q)
        )
        .slice(0, 4),
      clients: catalog.clients
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.industry.toLowerCase().includes(q) ||
            c.contactName.toLowerCase().includes(q)
        )
        .slice(0, 4),
    };
  }, [catalog, query]);

  const hasMatches =
    results.invoices.length > 0 ||
    results.estimates.length > 0 ||
    results.clients.length > 0;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Quick Search"
      subtitle="Jump to any invoice, estimate, or client across your workspace (Ctrl + K)"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8b909a]" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search INV-214, EST-107, PT Nusantara, CV Sinar..."
            aria-label="Search workspace"
            className="w-full rounded-2xl border border-black/[0.12] bg-[#f8f9fb] py-3 pl-11 pr-4 text-sm text-[#111214] outline-none transition focus:border-[#111214] focus:bg-white"
          />
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate("/invoices?new=1")}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111214] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#23252a]"
          >
            <Plus className="h-3.5 w-3.5" /> New Invoice
          </button>
          <button
            type="button"
            onClick={() => navigate("/estimates?new=1")}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111214] hover:border-black/25"
          >
            <Plus className="h-3.5 w-3.5" /> New Estimate
          </button>
          <button
            type="button"
            onClick={() => navigate("/clients")}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111214] hover:border-black/25"
          >
            <Users className="h-3.5 w-3.5" /> Client Speed Scores
          </button>
        </div>

        {loading && !catalog ? (
          <div className="space-y-2">
            <div className="h-12 animate-pulse rounded-2xl bg-[#f3f4f6]" />
            <div className="h-12 animate-pulse rounded-2xl bg-[#f3f4f6]" />
          </div>
        ) : !hasMatches ? (
          <div className="rounded-2xl border border-dashed border-black/10 py-8 text-center text-xs text-[#8b909a]">
            No matching invoices, estimates, or clients for &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="space-y-4">
            {results.invoices.length > 0 ? (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8b909a]">
                  <Receipt className="h-3.5 w-3.5" /> Invoices
                </div>
                <div className="space-y-1.5">
                  {results.invoices.map((inv) => (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => navigate(`/invoices?selected=${inv.id}`)}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-black/[0.05] bg-[#fafbfc] px-3.5 py-2.5 text-left transition hover:border-black/20 hover:bg-white"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-[#111214] tabular-nums">
                            {inv.invoiceNumber}
                          </span>
                          <span className="truncate text-[#5c6068]">
                            {inv.client.name}
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-[#8b909a]">
                          {inv.title}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-medium text-[#111214] tabular-nums">
                          {formatIDR(inv.total)}
                        </span>
                        <StatusPill status={inv.status} />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {results.estimates.length > 0 ? (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8b909a]">
                  <FileText className="h-3.5 w-3.5" /> Estimates
                </div>
                <div className="space-y-1.5">
                  {results.estimates.map((est) => (
                    <button
                      key={est.id}
                      type="button"
                      onClick={() => navigate("/estimates")}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-black/[0.05] bg-[#fafbfc] px-3.5 py-2.5 text-left transition hover:border-black/20 hover:bg-white"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-[#111214] tabular-nums">
                            {est.estimateNumber}
                          </span>
                          <span className="truncate text-[#5c6068]">
                            {est.client.name}
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-[#8b909a]">
                          {est.title}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-medium text-[#111214] tabular-nums">
                          {formatIDR(est.total)}
                        </span>
                        <StatusPill status={est.status} />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {results.clients.length > 0 ? (
              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8b909a]">
                  <Users className="h-3.5 w-3.5" /> Clients
                </div>
                <div className="space-y-1.5">
                  {results.clients.map((cli) => (
                    <button
                      key={cli.id}
                      type="button"
                      onClick={() => navigate(`/clients?selected=${cli.id}`)}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-black/[0.05] bg-[#fafbfc] px-3.5 py-2.5 text-left transition hover:border-black/20 hover:bg-white"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-[#111214]">
                          {cli.name}
                        </div>
                        <div className="truncate text-[11px] text-[#8b909a]">
                          {cli.industry} · {cli.contactName}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <GradeBadge
                          grade={cli.metrics.grade}
                          avgPayDays={cli.metrics.avgPayDays}
                        />
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#8b909a]" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
