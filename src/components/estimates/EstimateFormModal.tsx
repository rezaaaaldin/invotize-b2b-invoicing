"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Plus, Trash2 } from "lucide-react";
import type { ClientWithMetrics, EstimateDTO } from "@/types/invotize";
import { addDays, formatIDR } from "@/lib/finance";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { GradeBadge, toInputDate } from "@/components/ui/Badges";

interface ItemDraft {
  description: string;
  quantity: number;
  unitPrice: number;
}

export function EstimateFormModal({
  open,
  onClose,
  estimate = null,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  estimate?: EstimateDTO | null;
  onSaved: (estimate: EstimateDTO, wasEdit: boolean) => void;
}) {
  const isEdit = Boolean(estimate);
  const [clients, setClients] = useState<ClientWithMetrics[]>([]);
  const [loadingClients, setLoadingClients] = useState(false);
  const [clientId, setClientId] = useState("");
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "SENT" | "ACCEPTED" | "DECLINED">("DRAFT");
  const [validUntil, setValidUntil] = useState(toInputDate(addDays(new Date(), 14)));
  const [taxRate, setTaxRate] = useState(11);
  const [notes, setNotes] = useState(
    "Valid for 14 days. Down payment schedule confirmed upon acceptance."
  );
  const [items, setItems] = useState<ItemDraft[]>([
    { description: "", quantity: 1, unitPrice: 25_000_000 },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (estimate) {
      setClientId(estimate.client.id);
      setTitle(estimate.title);
      setStatus(estimate.status);
      setValidUntil(toInputDate(estimate.validUntil));
      setTaxRate(estimate.taxRate);
      setNotes(estimate.notes || "");
      setItems(
        estimate.items.length
          ? estimate.items.map((it) => ({
              description: it.description,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
            }))
          : [{ description: "", quantity: 1, unitPrice: 25_000_000 }]
      );
    } else {
      setTitle("");
      setStatus("DRAFT");
      setValidUntil(toInputDate(addDays(new Date(), 14)));
      setTaxRate(11);
      setNotes("Valid for 14 days. Down payment schedule confirmed upon acceptance.");
      setItems([{ description: "", quantity: 1, unitPrice: 25_000_000 }]);
    }

    let cancelled = false;
    setLoadingClients(true);
    fetch("/api/clients", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const list: ClientWithMetrics[] = data.clients || [];
        setClients(list);
        if (!estimate) {
          setClientId(list[0]?.id ?? "");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingClients(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, estimate]);

  const subtotal = items.reduce(
    (s, it) => s + Math.round((Number(it.quantity) || 0) * (Number(it.unitPrice) || 0)),
    0
  );
  const taxAmount = Math.round(subtotal * ((Number(taxRate) || 0) / 100));
  const total = subtotal + taxAmount;
  const selectedClient = clients.find((c) => c.id === clientId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = estimate ? `/api/estimates/${estimate.id}` : "/api/estimates";
      const method = estimate ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          title,
          status,
          validUntil,
          taxRate: Number(taxRate),
          notes,
          items: items.map((it) => ({
            description: it.description,
            quantity: Number(it.quantity),
            unitPrice: Math.round(Number(it.unitPrice)),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not save estimate.");
        return;
      }
      onSaved(json.estimate as EstimateDTO, isEdit);
    } catch {
      setError("Network error while saving estimate.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ${estimate?.estimateNumber}` : "New Estimate"}
      subtitle={
        isEdit
          ? "Update deliverables, tax rate, validity date, or client details."
          : "Create a client quote with automatic PPN calculation in Indonesian Rupiah."
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!loadingClients && clients.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-[#f5f6f8] p-4">
            <div>
              <div className="text-xs font-medium text-[#111214]">
                No clients in your workspace yet
              </div>
              <p className="mt-0.5 text-xs text-[#6b707a]">
                Add your first client before creating an estimate.
              </p>
            </div>
            <Link
              href="/clients"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111214] px-4 py-2 text-xs font-medium text-white hover:bg-[#23252a]"
            >
              Add First Client
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="est-client"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Client
            </label>
            <select
              id="est-client"
              required
              disabled={loadingClients || clients.length === 0}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-3.5 py-2.5 text-sm text-[#111214] outline-none focus:border-[#111214] focus:bg-white disabled:opacity-50"
            >
              {loadingClients ? (
                <option value="">Loading clients...</option>
              ) : clients.length === 0 ? (
                <option value="">No clients available</option>
              ) : (
                clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
            {selectedClient ? (
              <div className="mt-1.5 flex items-center gap-2">
                <GradeBadge
                  grade={selectedClient.metrics.grade}
                  avgPayDays={selectedClient.metrics.avgPayDays}
                />
                <span className="text-[11px] text-[#8b909a]">
                  {selectedClient.metrics.recommendedDpPct > 0
                    ? `Suggested DP ${selectedClient.metrics.recommendedDpPct}%`
                    : "Fast payer"}
                </span>
              </div>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="est-title"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Project title
            </label>
            <input
              id="est-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Mobile App Redesign Phase 1"
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-3.5 py-2.5 text-sm text-[#111214] outline-none focus:border-[#111214] focus:bg-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="est-status"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Column status
            </label>
            <select
              id="est-status"
              value={status}
              onChange={(e) =>
                setStatus(
                  e.target.value as "DRAFT" | "SENT" | "ACCEPTED" | "DECLINED"
                )
              }
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-3.5 py-2.5 text-sm text-[#111214] outline-none focus:border-[#111214]"
            >
              <option value="DRAFT">Draft</option>
              <option value="SENT">Waiting on Client (Sent)</option>
              {isEdit ? <option value="ACCEPTED">Accepted</option> : null}
              {isEdit ? <option value="DECLINED">Declined</option> : null}
            </select>
          </div>
          <div>
            <label
              htmlFor="est-valid"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Valid until
            </label>
            <input
              id="est-valid"
              type="date"
              required
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-3.5 py-2.5 text-sm text-[#111214] outline-none focus:border-[#111214]"
            />
          </div>
          <div>
            <label
              htmlFor="est-tax"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              PPN / Tax (%)
            </label>
            <input
              id="est-tax"
              type="number"
              min={0}
              max={100}
              value={taxRate}
              onChange={(e) => setTaxRate(Number(e.target.value))}
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-3.5 py-2.5 text-sm tabular-nums text-[#111214] outline-none focus:border-[#111214]"
            />
          </div>
        </div>

        {/* Dynamic Line Items */}
        <div className="rounded-2xl border border-black/[0.07] bg-[#f8f9fb] p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-medium text-[#111214]">Line items (IDR)</span>
            <button
              type="button"
              onClick={() =>
                setItems((prev) => [
                  ...prev,
                  { description: "", quantity: 1, unitPrice: 10_000_000 },
                ])
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[#111214] hover:underline"
            >
              <Plus className="h-3.5 w-3.5" /> Add item
            </button>
          </div>
          <div className="space-y-2">
            {items.map((it, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-center gap-2 rounded-xl border border-black/[0.06] bg-white p-2"
              >
                <input
                  type="text"
                  required
                  placeholder="Deliverable description"
                  value={it.description}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, description: e.target.value } : r
                      )
                    )
                  }
                  className="col-span-12 rounded-lg border border-black/[0.08] px-2.5 py-1.5 text-xs outline-none focus:border-[#111214] sm:col-span-6"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={it.quantity}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, quantity: Number(e.target.value) } : r
                      )
                    )
                  }
                  aria-label="Quantity"
                  className="col-span-3 rounded-lg border border-black/[0.08] px-2 py-1.5 text-xs tabular-nums outline-none focus:border-[#111214] sm:col-span-2"
                />
                <input
                  type="number"
                  min={0}
                  step={500000}
                  required
                  value={it.unitPrice}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, unitPrice: Number(e.target.value) } : r
                      )
                    )
                  }
                  aria-label="Unit price in Rupiah"
                  className="col-span-7 rounded-lg border border-black/[0.08] px-2 py-1.5 text-xs tabular-nums outline-none focus:border-[#111214] sm:col-span-3"
                />
                <div className="col-span-2 flex justify-end sm:col-span-1">
                  {items.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove line item"
                      className="rounded-lg p-1 text-[#8b909a] hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-1 border-t border-black/[0.06] pt-3 text-right text-xs tabular-nums">
            <div className="text-[#6b707a]">Subtotal: {formatIDR(subtotal)}</div>
            <div className="text-[#6b707a]">
              PPN ({taxRate}%): {formatIDR(taxAmount)}
            </div>
            <div className="text-sm font-semibold text-[#111214]">
              Total: {formatIDR(total)}
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="est-notes"
            className="mb-1.5 block text-xs font-medium text-[#5c6068]"
          >
            Notes
          </label>
          <textarea
            id="est-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-2xl border border-black/[0.08] bg-[#f8f9fb] px-3.5 py-2 text-xs text-[#111214] outline-none focus:border-[#111214] focus:bg-white"
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-black/[0.08] px-5 py-2.5 text-xs font-medium text-[#5c6068]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !clientId}
            className="rounded-full bg-[#111214] px-6 py-2.5 text-xs font-medium text-white hover:bg-[#23252a] disabled:opacity-50"
          >
            {submitting
              ? "Saving..."
              : isEdit
                ? "Save Changes"
                : "Create Estimate"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
