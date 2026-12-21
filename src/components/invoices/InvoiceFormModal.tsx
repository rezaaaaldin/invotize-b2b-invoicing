"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, ShieldAlert, ShieldCheck, Sparkles, Trash2, UserPlus } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { GradeBadge, toInputDate } from "@/components/ui/Badges";
import { FiveDotSpeedRating } from "@/components/charts/Charts";
import {
  addDays,
  DP_PRESETS,
  formatIDR,
  type DpPresetKey,
} from "@/lib/finance";
import type {
  ClientsResponse,
  ClientWithMetrics,
  InvoiceDTO,
} from "@/types/invotize";

interface InvoiceFormModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (invoice: InvoiceDTO) => void;
  defaultClientId?: string;
}

interface DraftLineItem {
  id: string;
  description: string;
  quantity: string;
  unitPrice: string;
}

interface DraftMilestone {
  id: string;
  label: string;
  percentage: string;
  dueDate: string;
}

const INSTALLMENT_PRESET_KEYS: DpPresetKey[] = ["dp30", "dp50", "split3"];

function buildPresetMilestones(
  presetKey: DpPresetKey,
  baseDateStr: string
): DraftMilestone[] {
  const baseDate = baseDateStr ? new Date(`${baseDateStr}T12:00:00`) : new Date();
  const validBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
  return DP_PRESETS[presetKey].stages.map((stage, idx) => ({
    id: `ms-${presetKey}-${idx}-${Date.now()}`,
    label: stage.label,
    percentage: String(stage.percentage),
    dueDate: toInputDate(addDays(validBase, stage.offsetDays)),
  }));
}

export function InvoiceFormModal({
  open,
  onClose,
  onCreated,
  defaultClientId,
}: InvoiceFormModalProps) {
  const [clients, setClients] = useState<ClientWithMetrics[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);

  const [clientId, setClientId] = useState("");
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<"SENT" | "DRAFT">("SENT");
  const [issueDate, setIssueDate] = useState(() => toInputDate(new Date()));
  const [taxRate, setTaxRate] = useState("11");
  const [notes, setNotes] = useState("");

  const [items, setItems] = useState<DraftLineItem[]>([
    { id: "item-1", description: "", quantity: "1", unitPrice: "" },
  ]);

  const [paymentScheme, setPaymentScheme] = useState<"FULL" | "INSTALLMENT">("FULL");
  const [activePreset, setActivePreset] = useState<DpPresetKey | null>("full");
  const [fullDueDate, setFullDueDate] = useState(() =>
    toInputDate(addDays(new Date(), 14))
  );
  const [milestones, setMilestones] = useState<DraftMilestone[]>(() =>
    buildPresetMilestones("dp30", toInputDate(new Date()))
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = useCallback(
    (presetKey: DpPresetKey, baseDateStr: string) => {
      const preset = DP_PRESETS[presetKey];
      setActivePreset(presetKey);
      setPaymentScheme(preset.scheme);
      if (preset.scheme === "FULL") {
        const base = baseDateStr ? new Date(`${baseDateStr}T12:00:00`) : new Date();
        setFullDueDate(
          toInputDate(
            addDays(Number.isNaN(base.getTime()) ? new Date() : base, preset.stages[0].offsetDays)
          )
        );
      } else {
        setMilestones(buildPresetMilestones(presetKey, baseDateStr));
      }
    },
    []
  );

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const todayStr = toInputDate(new Date());
    setTitle("");
    setStatus("SENT");
    setIssueDate(todayStr);
    setTaxRate("11");
    setNotes("");
    setItems([{ id: `item-${Date.now()}`, description: "", quantity: "1", unitPrice: "" }]);
    setError(null);

    const loadClients = async () => {
      setLoadingClients(true);
      try {
        const res = await fetch("/api/clients");
        if (!res.ok) throw new Error("Could not load clients");
        const data = (await res.json()) as ClientsResponse;
        if (cancelled) return;
        setClients(data.clients);

        const preferred =
          (defaultClientId && data.clients.find((c) => c.id === defaultClientId)) ||
          data.clients[0];

        if (preferred) {
          setClientId(preferred.id);
          applyPreset(preferred.metrics.recommendedPreset, todayStr);
        } else {
          setClientId("");
          applyPreset("dp30", todayStr);
        }
      } catch {
        if (!cancelled) setError("Failed to load client list.");
      } finally {
        if (!cancelled) setLoadingClients(false);
      }
    };

    void loadClients();
    return () => {
      cancelled = true;
    };
  }, [open, defaultClientId, applyPreset]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId) ?? null,
    [clients, clientId]
  );

  const handleClientChange = (nextClientId: string) => {
    setClientId(nextClientId);
    const nextClient = clients.find((c) => c.id === nextClientId);
    if (nextClient) {
      applyPreset(nextClient.metrics.recommendedPreset, issueDate);
    }
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, item) => {
      const qty = Math.max(0, Number(item.quantity) || 0);
      const price = Math.max(0, Math.round(Number(item.unitPrice) || 0));
      return sum + Math.round(qty * price);
    }, 0);
    const rate = Math.min(100, Math.max(0, Number(taxRate) || 0));
    const taxAmount = Math.round(subtotal * (rate / 100));
    const total = subtotal + taxAmount;
    return { subtotal, rate, taxAmount, total };
  }, [items, taxRate]);

  const pctSum = useMemo(
    () =>
      milestones.reduce((sum, m) => sum + Math.round(Number(m.percentage) || 0), 0),
    [milestones]
  );

  // Mirror server zero-drift rounding rule so IDR previews match persisted milestones exactly
  const milestoneAmounts = useMemo(() => {
    let allocated = 0;
    return milestones.map((m, idx) => {
      const pct = Math.max(0, Math.round(Number(m.percentage) || 0));
      const isLast = idx === milestones.length - 1;
      const amt =
        isLast && pctSum === 100
          ? Math.max(0, totals.total - allocated)
          : Math.round(totals.total * (pct / 100));
      allocated += amt;
      return amt;
    });
  }, [milestones, pctSum, totals.total]);

  const addLineItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${prev.length}`,
        description: "",
        quantity: "1",
        unitPrice: "",
      },
    ]);
  };

  const updateLineItem = (
    id: string,
    field: keyof Omit<DraftLineItem, "id">,
    value: string
  ) => {
    setItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const removeLineItem = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const switchScheme = (scheme: "FULL" | "INSTALLMENT") => {
    if (scheme === "FULL") {
      setPaymentScheme("FULL");
      setActivePreset("full");
      return;
    }

    if (paymentScheme !== "INSTALLMENT") {
      const preferredInstallment: DpPresetKey =
        selectedClient && selectedClient.metrics.recommendedPreset !== "full"
          ? selectedClient.metrics.recommendedPreset
          : "dp30";
      applyPreset(preferredInstallment, issueDate);
    }
  };

  const updateMilestone = (
    id: string,
    field: keyof Omit<DraftMilestone, "id">,
    value: string
  ) => {
    setActivePreset(null);
    setMilestones((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: value } : m))
    );
  };

  const addMilestone = () => {
    if (milestones.length >= 4) return;
    setActivePreset(null);
    const lastDate = milestones[milestones.length - 1]?.dueDate || issueDate;
    const base = new Date(`${lastDate}T12:00:00`);
    const nextDate = toInputDate(
      addDays(Number.isNaN(base.getTime()) ? new Date() : base, 14)
    );
    setMilestones((prev) => [
      ...prev,
      {
        id: `ms-custom-${Date.now()}`,
        label: `Milestone ${prev.length + 1}`,
        percentage: "0",
        dueDate: nextDate,
      },
    ]);
  };

  const removeMilestone = (id: string) => {
    if (milestones.length <= 2) return;
    setActivePreset(null);
    setMilestones((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!clientId) {
      setError("Please select a client.");
      return;
    }
    if (!title.trim()) {
      setError("Please enter an invoice title.");
      return;
    }

    const validItems = items.map((it) => ({
      description: it.description.trim(),
      quantity: Number(it.quantity),
      unitPrice: Math.round(Number(it.unitPrice)),
    }));
    if (
      validItems.some(
        (it) =>
          !it.description ||
          !Number.isFinite(it.quantity) ||
          it.quantity <= 0 ||
          !Number.isFinite(it.unitPrice) ||
          it.unitPrice < 0
      )
    ) {
      setError("Fill in description, quantity (> 0), and unit price for every line item.");
      return;
    }
    if (totals.total <= 0) {
      setError("Invoice total must be greater than Rp 0.");
      return;
    }

    if (paymentScheme === "INSTALLMENT") {
      if (pctSum !== 100) {
        setError(`Installment percentages must total 100% (currently ${pctSum}%).`);
        return;
      }
      if (milestones.some((m) => (Math.round(Number(m.percentage) || 0)) <= 0 || !m.dueDate)) {
        setError("Every milestone needs a positive percentage and a due date.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        clientId,
        title: title.trim(),
        status,
        issueDate,
        taxRate: Number(taxRate) || 0,
        paymentScheme,
        notes: notes.trim(),
        items: validItems,
        milestones:
          paymentScheme === "FULL"
            ? [
                {
                  label: "Full Settlement (100%)",
                  percentage: 100,
                  dueDate: fullDueDate,
                },
              ]
            : milestones.map((m) => ({
                label: m.label.trim() || `Milestone (${m.percentage}%)`,
                percentage: Math.round(Number(m.percentage)),
                dueDate: m.dueDate,
              })),
      };

      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Failed to create invoice.");
        return;
      }

      onCreated(data.invoice as InvoiceDTO);
      onClose();
    } catch {
      setError("Network error while creating invoice.");
    } finally {
      setSubmitting(false);
    }
  };

  const isRiskyClient =
    selectedClient?.metrics.grade === "C" || selectedClient?.metrics.grade === "D";

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="New Invoice"
      subtitle="Create a standalone invoice with automated DP policy intelligence"
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Client Selection + Smart DP Banner */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="inv-client-select"
                className="mb-1.5 block text-xs font-medium text-[#5c6068]"
              >
                Client
              </label>
              <select
                id="inv-client-select"
                required
                disabled={loadingClients}
                value={clientId}
                onChange={(e) => handleClientChange(e.target.value)}
                className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] outline-none transition focus:border-[#111214] disabled:opacity-50"
              >
                {loadingClients ? (
                  <option value="">Loading clients...</option>
                ) : clients.length === 0 ? (
                  <option value="">No clients available</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.industry})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="inv-title-input"
                className="mb-1.5 block text-xs font-medium text-[#5c6068]"
              >
                Project / Invoice Title
              </label>
              <input
                id="inv-title-input"
                type="text"
                required
                placeholder="e.g. Q2 Brand Design System & Web Portal"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
              />
            </div>
          </div>

          {/* Empty-state banner when no clients exist yet */}
          {!loadingClients && clients.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d3e1e8] bg-[#f2f6f8] px-4 py-3.5">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#111214] text-white">
                  <UserPlus className="h-4 w-4" />
                </span>
                <p className="text-xs font-medium text-[#111214]">
                  No clients yet. Add your first client before issuing an invoice.
                </p>
              </div>
              <Link
                href="/clients"
                onClick={onClose}
                className="inline-flex shrink-0 items-center rounded-full bg-[#111214] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#23262b]"
              >
                Add First Client →
              </Link>
            </div>
          ) : null}

          {/* Client Payment Speed & Smart DP Recommendation Banner */}
          {selectedClient ? (
            <div
              className={`rounded-2xl border p-4 ${
                isRiskyClient
                  ? "border-[#e6cfc3] bg-[#fbf4f0]"
                  : selectedClient.metrics.grade === "NEW"
                    ? "border-black/[0.07] bg-[#f5f6f8]"
                    : "border-[#d3e1e8] bg-[#f2f6f8]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      isRiskyClient
                        ? "bg-[#8d3528] text-white"
                        : "bg-[#111214] text-white"
                    }`}
                  >
                    {isRiskyClient ? (
                      <ShieldAlert className="h-4 w-4" />
                    ) : selectedClient.metrics.grade === "NEW" ? (
                      <Sparkles className="h-4 w-4" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#5c6068]">
                        Smart DP Recommendation
                      </span>
                      <GradeBadge
                        grade={selectedClient.metrics.grade}
                        avgPayDays={selectedClient.metrics.avgPayDays}
                      />
                    </div>
                    <p className="mt-1 text-sm font-medium text-[#111214]">
                      {selectedClient.metrics.recommendationTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5c6068]">
                      {selectedClient.metrics.recommendationReason}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1">
                  <FiveDotSpeedRating dots={selectedClient.metrics.speedDots} />
                  <span className="text-[11px] text-[#6b707a] tabular-nums">
                    {selectedClient.metrics.score !== null
                      ? `Score ${selectedClient.metrics.score} / 100`
                      : "Unrated client"}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Status, Issue Date, Tax Rate */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#5c6068]">
              Initial Status
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-black/[0.08] bg-[#f5f6f8] p-1">
              {(["SENT", "DRAFT"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className={`rounded-xl py-1.5 text-xs font-medium transition ${
                    status === st
                      ? "bg-[#111214] text-white shadow-sm"
                      : "text-[#5c6068] hover:text-[#111214]"
                  }`}
                >
                  {st === "SENT" ? "Mark Sent" : "Save Draft"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="inv-issue-date"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Issue Date
            </label>
            <input
              id="inv-issue-date"
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2 text-sm text-[#111214] outline-none transition focus:border-[#111214]"
            />
          </div>

          <div>
            <label
              htmlFor="inv-tax-rate"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Tax Rate (PPN %)
            </label>
            <input
              id="inv-tax-rate"
              type="number"
              min={0}
              max={100}
              step={0.5}
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2 text-sm text-[#111214] tabular-nums outline-none transition focus:border-[#111214]"
            />
          </div>
        </div>

        {/* Dynamic Line Items */}
        <div className="rounded-2xl border border-black/[0.07] bg-[#fafbfc] p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5c6068]">
              Line Items
            </span>
            <button
              type="button"
              onClick={addLineItem}
              className="inline-flex items-center gap-1 rounded-full border border-black/[0.1] bg-white px-3 py-1 text-xs font-medium text-[#111214] transition hover:bg-[#111214] hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </button>
          </div>

          <div className="space-y-2.5">
            {items.map((item, idx) => {
              const lineTotal = Math.round(
                (Math.max(0, Number(item.quantity) || 0)) *
                  Math.max(0, Math.round(Number(item.unitPrice) || 0))
              );
              return (
                <div
                  key={item.id}
                  className="grid grid-cols-12 items-center gap-2 rounded-2xl border border-black/[0.06] bg-white p-2.5"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <input
                      type="text"
                      required
                      aria-label={`Line item ${idx + 1} description`}
                      placeholder="Deliverable or service description"
                      value={item.description}
                      onChange={(e) =>
                        updateLineItem(item.id, "description", e.target.value)
                      }
                      className="w-full rounded-xl border border-black/[0.08] px-3 py-2 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none focus:border-[#111214]"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      required
                      aria-label={`Line item ${idx + 1} quantity`}
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) =>
                        updateLineItem(item.id, "quantity", e.target.value)
                      }
                      className="w-full rounded-xl border border-black/[0.08] px-2.5 py-2 text-sm text-[#111214] tabular-nums outline-none focus:border-[#111214]"
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-3">
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      required
                      aria-label={`Line item ${idx + 1} unit price`}
                      placeholder="Unit Price (IDR)"
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateLineItem(item.id, "unitPrice", e.target.value)
                      }
                      className="w-full rounded-xl border border-black/[0.08] px-2.5 py-2 text-sm text-[#111214] tabular-nums outline-none focus:border-[#111214]"
                    />
                  </div>
                  <div className="col-span-3 flex items-center justify-end gap-1.5 sm:col-span-2">
                    <span className="truncate text-xs font-medium text-[#111214] tabular-nums">
                      {formatIDR(lineTotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeLineItem(item.id)}
                      disabled={items.length <= 1}
                      aria-label={`Remove line item ${idx + 1}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#8b909a] transition hover:bg-[#faeeec] hover:text-[#8d3528] disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Financial Summary */}
          <div className="mt-4 flex flex-col items-end gap-1 border-t border-black/[0.06] pt-3 text-xs tabular-nums">
            <div className="flex w-full max-w-[260px] justify-between text-[#5c6068]">
              <span>Subtotal</span>
              <span>{formatIDR(totals.subtotal)}</span>
            </div>
            <div className="flex w-full max-w-[260px] justify-between text-[#5c6068]">
              <span>PPN ({totals.rate}%)</span>
              <span>{formatIDR(totals.taxAmount)}</span>
            </div>
            <div className="mt-1 flex w-full max-w-[260px] justify-between border-t border-black/[0.06] pt-1.5 text-sm font-semibold text-[#111214]">
              <span>Total</span>
              <span>{formatIDR(totals.total)}</span>
            </div>
          </div>
        </div>

        {/* Payment Scheme & Milestones */}
        <div className="rounded-2xl border border-black/[0.07] bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5c6068]">
              Payment Terms & DP Schedule
            </span>
            <div className="inline-flex rounded-full border border-black/[0.08] bg-[#f5f6f8] p-1">
              <button
                type="button"
                onClick={() => switchScheme("FULL")}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                  paymentScheme === "FULL"
                    ? "bg-[#111214] text-white"
                    : "text-[#5c6068] hover:text-[#111214]"
                }`}
              >
                Full Payment (100%)
              </button>
              <button
                type="button"
                onClick={() => switchScheme("INSTALLMENT")}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                  paymentScheme === "INSTALLMENT"
                    ? "bg-[#111214] text-white"
                    : "text-[#5c6068] hover:text-[#111214]"
                }`}
              >
                DP / Installments
              </button>
            </div>
          </div>

          {paymentScheme === "FULL" ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f5f6f8] px-4 py-3">
              <div>
                <div className="text-sm font-medium text-[#111214]">
                  Full Settlement (100%)
                </div>
                <div className="text-xs text-[#6b707a] tabular-nums">
                  Single payment of {formatIDR(totals.total)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="inv-full-due"
                  className="text-xs font-medium text-[#5c6068]"
                >
                  Due Date
                </label>
                <input
                  id="inv-full-due"
                  type="date"
                  required
                  value={fullDueDate}
                  onChange={(e) => setFullDueDate(e.target.value)}
                  className="rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-sm text-[#111214] outline-none focus:border-[#111214]"
                />
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {/* Preset Chips + Live 100% Indicator */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {INSTALLMENT_PRESET_KEYS.map((key) => {
                    const preset = DP_PRESETS[key];
                    const isSelected = activePreset === key;
                    const isRecommended =
                      selectedClient?.metrics.recommendedPreset === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => applyPreset(key, issueDate)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                          isSelected
                            ? "border-[#111214] bg-[#111214] text-white"
                            : "border-black/[0.08] bg-[#f5f6f8] text-[#5c6068] hover:border-black/20 hover:text-[#111214]"
                        }`}
                      >
                        <span>{preset.shortLabel}</span>
                        {isRecommended ? (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                              isSelected
                                ? "bg-white/20 text-white"
                                : "bg-[#111214] text-white"
                            }`}
                          >
                            Recommended
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${
                    pctSum === 100
                      ? "bg-[#edf4ef] text-[#2f573d]"
                      : "bg-[#faeeec] text-[#8d3528]"
                  }`}
                >
                  Total: {pctSum}% {pctSum === 100 ? "✓" : "(must be 100%)"}
                </span>
              </div>

              {/* Editable Milestones */}
              <div className="space-y-2">
                {milestones.map((m, idx) => (
                  <div
                    key={m.id}
                    className="grid grid-cols-12 items-center gap-2 rounded-2xl border border-black/[0.06] bg-[#fafbfc] p-2.5"
                  >
                    <div className="col-span-12 flex items-center gap-2 sm:col-span-5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#111214] text-[11px] font-medium text-white">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        required
                        aria-label={`Milestone ${idx + 1} label`}
                        value={m.label}
                        onChange={(e) =>
                          updateMilestone(m.id, "label", e.target.value)
                        }
                        className="w-full rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-sm text-[#111214] outline-none focus:border-[#111214]"
                      />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <div className="relative">
                        <input
                          type="number"
                          min={1}
                          max={99}
                          step={1}
                          required
                          aria-label={`Milestone ${idx + 1} percentage`}
                          value={m.percentage}
                          onChange={(e) =>
                            updateMilestone(m.id, "percentage", e.target.value)
                          }
                          className="w-full rounded-xl border border-black/[0.08] bg-white py-1.5 pl-2.5 pr-6 text-sm text-[#111214] tabular-nums outline-none focus:border-[#111214]"
                        />
                        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#8b909a]">
                          %
                        </span>
                      </div>
                    </div>
                    <div className="col-span-5 sm:col-span-3">
                      <input
                        type="date"
                        required
                        aria-label={`Milestone ${idx + 1} due date`}
                        value={m.dueDate}
                        onChange={(e) =>
                          updateMilestone(m.id, "dueDate", e.target.value)
                        }
                        className="w-full rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs text-[#111214] outline-none focus:border-[#111214]"
                      />
                    </div>
                    <div className="col-span-3 flex items-center justify-end gap-1 sm:col-span-2">
                      <span className="truncate text-xs font-medium text-[#111214] tabular-nums">
                        {formatIDR(milestoneAmounts[idx] ?? 0)}
                      </span>
                      {milestones.length > 2 ? (
                        <button
                          type="button"
                          onClick={() => removeMilestone(m.id)}
                          aria-label={`Remove milestone ${idx + 1}`}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#8b909a] hover:bg-[#faeeec] hover:text-[#8d3528]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              {milestones.length < 4 ? (
                <button
                  type="button"
                  onClick={addMilestone}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#5c6068] hover:text-[#111214]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add payment stage (up to 4)
                </button>
              ) : null}
            </div>
          )}
        </div>

        {/* Notes */}
        <div>
          <label
            htmlFor="inv-notes-input"
            className="mb-1.5 block text-xs font-medium text-[#5c6068]"
          >
            Invoice Notes{" "}
            <span className="font-normal text-[#8b909a]">(optional)</span>
          </label>
          <textarea
            id="inv-notes-input"
            rows={2}
            placeholder="Payment terms, transfer instructions, or project remarks"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full resize-none rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
          />
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-2xl border border-[#eccac5] bg-[#faeeec] px-4 py-3 text-xs font-medium text-[#8d3528]"
          >
            {error}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 border-t border-black/[0.06] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-black/[0.1] bg-white px-5 py-2.5 text-sm font-medium text-[#5c6068] transition hover:text-[#111214]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              submitting ||
              !clientId ||
              totals.total <= 0 ||
              (paymentScheme === "INSTALLMENT" && pctSum !== 100)
            }
            className="rounded-full bg-[#111214] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#23262b] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting
              ? "Creating..."
              : status === "DRAFT"
                ? "Save Draft Invoice"
                : "Create & Send Invoice"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
