"use client";

import { useEffect, useState } from "react";
import { Check, CreditCard, Landmark, QrCode } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { formatShortDate, StatusPill, toInputDate } from "@/components/ui/Badges";
import { formatIDR } from "@/lib/finance";
import type { InvoiceDTO } from "@/types/invotize";

interface RecordPaymentModalProps {
  open: boolean;
  onClose: () => void;
  invoice: InvoiceDTO | null;
  initialMilestoneId?: string | null;
  onSuccess: (updatedInvoice: InvoiceDTO) => void;
}

const PAYMENT_METHODS = [
  {
    value: "BANK_TRANSFER",
    label: "Bank Transfer",
    icon: Landmark,
  },
  {
    value: "VIRTUAL_ACCOUNT",
    label: "Virtual Account",
    icon: CreditCard,
  },
  {
    value: "QRIS",
    label: "QRIS",
    icon: QrCode,
  },
] as const;

type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

export function RecordPaymentModal({
  open,
  onClose,
  invoice,
  initialMilestoneId = null,
  onSuccess,
}: RecordPaymentModalProps) {
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>("");
  const [amountInput, setAmountInput] = useState<string>("");
  const [paidAt, setPaidAt] = useState<string>(() => toInputDate(new Date()));
  const [method, setMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [referenceNo, setReferenceNo] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unpaidMilestones = invoice
    ? invoice.milestones.filter(
        (m) => m.status !== "PAID" && m.amountPaid < m.amount
      )
    : [];

  useEffect(() => {
    if (!open || !invoice) return;

    const unpaid = invoice.milestones.filter(
      (m) => m.status !== "PAID" && m.amountPaid < m.amount
    );
    const requested = initialMilestoneId
      ? unpaid.find((m) => m.id === initialMilestoneId)
      : null;
    const defaultTarget = requested ?? unpaid[0] ?? null;

    if (defaultTarget) {
      const dueForStage = Math.max(0, defaultTarget.amount - defaultTarget.amountPaid);
      setSelectedMilestoneId(defaultTarget.id);
      setAmountInput(String(dueForStage));
    } else {
      setSelectedMilestoneId("");
      setAmountInput(String(invoice.remainingAmount));
    }

    setPaidAt(toInputDate(new Date()));
    setMethod("BANK_TRANSFER");
    setReferenceNo("");
    setNotes("");
    setError(null);
  }, [open, invoice, initialMilestoneId]);

  const parsedAmount = Math.round(Number(amountInput) || 0);
  const remainingBalance = invoice?.remainingAmount ?? 0;
  const remainingAfter = Math.max(0, remainingBalance - parsedAmount);
  const willFullySettle =
    invoice !== null &&
    parsedAmount > 0 &&
    parsedAmount === remainingBalance;

  const handleSelectMilestone = (milestoneId: string) => {
    if (!invoice) return;
    setSelectedMilestoneId(milestoneId);
    setError(null);

    if (!milestoneId) {
      setAmountInput(String(invoice.remainingAmount));
      return;
    }

    const found = unpaidMilestones.find((m) => m.id === milestoneId);
    if (found) {
      setAmountInput(String(Math.max(0, found.amount - found.amountPaid)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice) return;

    if (invoice.status === "DRAFT") {
      setError("Mark this draft invoice as sent before recording a payment.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter a valid payment amount greater than Rp 0.");
      return;
    }
    if (parsedAmount > remainingBalance) {
      setError(
        `Payment cannot exceed the remaining balance (${formatIDR(remainingBalance)}).`
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parsedAmount,
          paidAt,
          method,
          milestoneId: selectedMilestoneId || null,
          referenceNo: referenceNo.trim(),
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Failed to record payment.");
        return;
      }

      onSuccess(data.invoice as InvoiceDTO);
      onClose();
    } catch {
      setError("Network error while recording payment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Record Payment"
      subtitle={
        invoice
          ? `${invoice.invoiceNumber} · ${invoice.client.name}`
          : "Record incoming settlement"
      }
      maxWidthClass="max-w-xl"
    >
      {invoice ? (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Balance Summary Strip */}
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-black/[0.06] bg-[#f5f6f8] p-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#8b909a]">
                Invoice Total
              </div>
              <div className="mt-1 text-sm font-medium text-[#111214] tabular-nums">
                {formatIDR(invoice.total)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#8b909a]">
                Collected
              </div>
              <div className="mt-1 text-sm font-medium text-[#2f573d] tabular-nums">
                {formatIDR(invoice.amountPaid)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#8b909a]">
                Remaining
              </div>
              <div className="mt-1 text-sm font-semibold text-[#111214] tabular-nums">
                {formatIDR(remainingBalance)}
              </div>
            </div>
          </div>

          {/* Milestone / Allocation Picker */}
          {unpaidMilestones.length > 0 ? (
            <div>
              <span className="mb-2 block text-xs font-medium text-[#5c6068]">
                Apply Payment To
              </span>
              <div className="space-y-2">
                {unpaidMilestones.map((m) => {
                  const stageRemaining = Math.max(0, m.amount - m.amountPaid);
                  const isSelected = selectedMilestoneId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectMilestone(m.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                        isSelected
                          ? "border-[#111214] bg-[#111214] text-white"
                          : "border-black/[0.08] bg-white text-[#111214] hover:border-black/20"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-medium ${
                            isSelected
                              ? "bg-white text-[#111214]"
                              : "bg-[#f3f4f6] text-[#5c6068]"
                          }`}
                        >
                          {isSelected ? <Check className="h-3.5 w-3.5" /> : m.order}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">
                            {m.label}
                          </div>
                          <div
                            className={`text-xs ${
                              isSelected ? "text-white/65" : "text-[#8b909a]"
                            }`}
                          >
                            {m.percentage}% share · Due {formatShortDate(m.dueDate)}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <StatusPill status={m.status} dark={isSelected} />
                        <span className="text-sm font-medium tabular-nums">
                          {formatIDR(stageRemaining)}
                        </span>
                      </div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => handleSelectMilestone("")}
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-2.5 text-left text-xs font-medium transition ${
                    selectedMilestoneId === ""
                      ? "border-[#111214] bg-[#111214] text-white"
                      : "border-dashed border-black/[0.15] bg-[#fafbfc] text-[#5c6068] hover:border-black/30 hover:text-[#111214]"
                  }`}
                >
                  <span>Custom partial / lump-sum amount (auto-allocate sequentially)</span>
                  <span className="tabular-nums opacity-80">
                    Up to {formatIDR(remainingBalance)}
                  </span>
                </button>
              </div>
            </div>
          ) : null}

          {/* Amount Input */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="record-payment-amount"
                className="text-xs font-medium text-[#5c6068]"
              >
                Payment Amount (IDR)
              </label>
              <button
                type="button"
                onClick={() => setAmountInput(String(remainingBalance))}
                className="text-xs font-medium text-[#111214] underline decoration-black/25 underline-offset-2 hover:decoration-[#111214]"
              >
                Fill remaining ({formatIDR(remainingBalance)})
              </button>
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-medium text-[#8b909a]">
                Rp
              </span>
              <input
                id="record-payment-amount"
                type="number"
                min={1}
                max={remainingBalance}
                step={1}
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full rounded-2xl border border-black/[0.1] bg-white py-3 pl-11 pr-4 text-base font-medium text-[#111214] tabular-nums outline-none transition focus:border-[#111214]"
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-[#6b707a] tabular-nums">
              <span>Preview: {formatIDR(parsedAmount)}</span>
              {parsedAmount > remainingBalance ? (
                <span className="font-medium text-[#8d3528]">
                  Exceeds remaining balance
                </span>
              ) : willFullySettle ? (
                <span className="font-medium text-[#2f573d]">
                  Marks invoice as Paid in full
                </span>
              ) : parsedAmount > 0 ? (
                <span>Balance after payment: {formatIDR(remainingAfter)}</span>
              ) : null}
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <span className="mb-2 block text-xs font-medium text-[#5c6068]">
              Payment Method
            </span>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_METHODS.map((pm) => {
                const Icon = pm.icon;
                const active = method === pm.value;
                return (
                  <button
                    key={pm.value}
                    type="button"
                    onClick={() => setMethod(pm.value)}
                    className={`flex items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-medium transition ${
                      active
                        ? "border-[#111214] bg-[#111214] text-white"
                        : "border-black/[0.08] bg-white text-[#5c6068] hover:border-black/20 hover:text-[#111214]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{pm.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Reference Number */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="record-payment-date"
                className="mb-1.5 block text-xs font-medium text-[#5c6068]"
              >
                Payment Date
              </label>
              <input
                id="record-payment-date"
                type="date"
                required
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
                className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] outline-none transition focus:border-[#111214]"
              />
            </div>

            <div>
              <label
                htmlFor="record-payment-ref"
                className="mb-1.5 block text-xs font-medium text-[#5c6068]"
              >
                Reference Number
              </label>
              <input
                id="record-payment-ref"
                type="text"
                placeholder="e.g. TRF-BCA-88412"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                className="w-full rounded-2xl border border-black/[0.1] bg-white px-3.5 py-2.5 text-sm text-[#111214] placeholder:text-[#9aa0ab] outline-none transition focus:border-[#111214]"
              />
            </div>
          </div>

          {/* Optional Notes */}
          <div>
            <label
              htmlFor="record-payment-notes"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Notes <span className="font-normal text-[#8b909a]">(optional)</span>
            </label>
            <textarea
              id="record-payment-notes"
              rows={2}
              placeholder="Transfer sender details or internal reconciliation note"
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
              disabled={submitting || parsedAmount <= 0 || parsedAmount > remainingBalance}
              className="rounded-full bg-[#111214] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#23262b] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitting ? "Recording..." : `Confirm ${formatIDR(parsedAmount)}`}
            </button>
          </div>
        </form>
      ) : null}
    </ModalDialog>
  );
}
