"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { formatShortDate, StatusPill } from "@/components/ui/Badges";
import { formatIDR } from "@/lib/finance";
import type { InvoiceDTO, UserProfile } from "@/types/invotize";

interface PrintableInvoiceModalProps {
  open: boolean;
  onClose: () => void;
  invoice: InvoiceDTO | null;
  initialProfile?: UserProfile | null;
}

export function PrintableInvoiceModal({
  open,
  onClose,
  invoice,
  initialProfile = null,
}: PrintableInvoiceModalProps) {
  const [profile, setProfile] = useState<UserProfile | null>(initialProfile);

  useEffect(() => {
    if (initialProfile) setProfile(initialProfile);
  }, [initialProfile]);

  useEffect(() => {
    if (!open || profile) return;
    let cancelled = false;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.user) {
          setProfile(data.user as UserProfile);
        }
      })
      .catch(() => {
        // Fallback to default Invotize Studio details if profile lookup fails
      });
    return () => {
      cancelled = true;
    };
  }, [open, profile]);

  const companyName = profile?.companyName || "Invotize Studio";
  const issuerName = profile?.name || "Finance Desk";
  const issuerEmail = profile?.email || "billing@invotize.id";
  const bankName = profile?.bankName || "Bank Central Asia (BCA)";
  const bankAccount = profile?.bankAccount || "5420-8891-44 · PT Invotize Studio";

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Printable Invoice"
      subtitle={
        invoice
          ? `${invoice.invoiceNumber} · Clean document view ready for PDF export`
          : undefined
      }
      maxWidthClass="max-w-3xl"
    >
      {invoice ? (
        <div className="space-y-4">
          {/* Toolbar (hidden during print via globals.css @media print) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-[#f5f6f8] px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs text-[#5c6068]">
              <StatusPill status={invoice.status} />
              <span>
                {invoice.paymentScheme === "INSTALLMENT"
                  ? `${invoice.milestones.length}-stage DP schedule`
                  : "Full settlement"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-full bg-[#111214] px-5 py-2 text-xs font-medium text-white transition hover:bg-[#24272c]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save as PDF
            </button>
          </div>

          {/* Printable Sheet */}
          <div className="printable-invoice-sheet rounded-2xl border border-black/[0.08] bg-white p-6 text-[#111214] sm:p-8">
            {/* Document Header */}
            <div className="flex flex-wrap items-start justify-between gap-6 border-b border-black/[0.08] pb-6">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111214] text-white">
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M5 17L12 5l7 12" />
                      <path d="M8.5 14h7" />
                    </svg>
                  </span>
                  <span className="text-lg font-medium tracking-tight">
                    {companyName}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#5c6068]">
                  Prepared by {issuerName} · {issuerEmail}
                </p>
              </div>

              <div className="text-left sm:text-right">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8b909a]">
                  Commercial Invoice
                </div>
                <div className="mt-1 text-2xl font-light tracking-tight tabular-nums">
                  {invoice.invoiceNumber}
                </div>
                <div className="mt-1.5">
                  <StatusPill status={invoice.status} />
                </div>
              </div>
            </div>

            {/* Bill To & Invoice Metadata */}
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8b909a]">
                  Billed To
                </div>
                <div className="mt-1.5 text-sm font-semibold text-[#111214]">
                  {invoice.client.name}
                </div>
                <div className="mt-0.5 text-xs text-[#5c6068]">
                  Attn: {invoice.client.contactName}
                </div>
                {invoice.client.address ? (
                  <div className="mt-1 text-xs leading-relaxed text-[#5c6068]">
                    {invoice.client.address}
                  </div>
                ) : null}
                <div className="mt-1 text-xs text-[#5c6068]">
                  {invoice.client.email}
                  {invoice.client.phone ? ` · ${invoice.client.phone}` : ""}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-y-3 text-xs sm:text-right">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[#8b909a]">
                    Issue Date
                  </div>
                  <div className="mt-0.5 font-medium text-[#111214]">
                    {formatShortDate(invoice.issueDate)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[#8b909a]">
                    Final Due Date
                  </div>
                  <div className="mt-0.5 font-medium text-[#111214]">
                    {formatShortDate(invoice.dueDate)}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-[11px] uppercase tracking-wider text-[#8b909a]">
                    Project Reference
                  </div>
                  <div className="mt-0.5 font-medium text-[#111214]">
                    {invoice.title}
                  </div>
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div className="mt-7 overflow-hidden rounded-xl border border-black/[0.08]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] bg-[#f5f6f8] text-[11px] font-medium uppercase tracking-wider text-[#5c6068]">
                    <th className="px-4 py-3">Description</th>
                    <th className="px-3 py-3 text-right">Qty</th>
                    <th className="px-3 py-3 text-right">Unit Price</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06]">
                  {invoice.items.map((item, idx) => (
                    <tr key={item.id ?? idx}>
                      <td className="px-4 py-3 font-medium text-[#111214]">
                        {item.description}
                      </td>
                      <td className="px-3 py-3 text-right text-[#5c6068] tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="px-3 py-3 text-right text-[#5c6068] tabular-nums">
                        {formatIDR(item.unitPrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-[#111214] tabular-nums">
                        {formatIDR(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Block */}
            <div className="mt-5 flex justify-end">
              <div className="w-full max-w-[290px] space-y-2 text-xs tabular-nums">
                <div className="flex justify-between text-[#5c6068]">
                  <span>Subtotal</span>
                  <span>{formatIDR(invoice.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#5c6068]">
                  <span>PPN ({invoice.taxRate}%)</span>
                  <span>{formatIDR(invoice.taxAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-black/[0.08] pt-2 text-sm font-semibold text-[#111214]">
                  <span>Invoice Total</span>
                  <span>{formatIDR(invoice.total)}</span>
                </div>
                <div className="flex justify-between text-[#2f573d]">
                  <span>Amount Paid</span>
                  <span>- {formatIDR(invoice.amountPaid)}</span>
                </div>
                <div className="flex justify-between rounded-xl bg-[#f5f6f8] px-3 py-2 text-sm font-semibold text-[#111214]">
                  <span>Balance Due</span>
                  <span>{formatIDR(invoice.remainingAmount)}</span>
                </div>
              </div>
            </div>

            {/* DP / Milestone Schedule Table */}
            {invoice.milestones.length > 0 ? (
              <div className="mt-7">
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#8b909a]">
                  Payment Milestones Schedule
                </div>
                <div className="overflow-hidden rounded-xl border border-black/[0.08]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-black/[0.08] bg-[#f5f6f8] text-[11px] font-medium uppercase tracking-wider text-[#5c6068]">
                        <th className="px-4 py-2.5">Stage</th>
                        <th className="px-3 py-2.5 text-right">Share</th>
                        <th className="px-3 py-2.5">Due Date</th>
                        <th className="px-3 py-2.5 text-right">Amount</th>
                        <th className="px-4 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06]">
                      {invoice.milestones.map((m) => (
                        <tr key={m.id}>
                          <td className="px-4 py-2.5 font-medium text-[#111214]">
                            {m.order}. {m.label}
                          </td>
                          <td className="px-3 py-2.5 text-right text-[#5c6068] tabular-nums">
                            {m.percentage}%
                          </td>
                          <td className="px-3 py-2.5 text-[#5c6068]">
                            {formatShortDate(m.dueDate)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium text-[#111214] tabular-nums">
                            {formatIDR(m.amount)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <StatusPill status={m.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {/* Payment Instructions & Notes */}
            <div className="mt-7 grid grid-cols-1 gap-4 border-t border-black/[0.08] pt-5 text-xs sm:grid-cols-2">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8b909a]">
                  Bank Settlement Details
                </div>
                <div className="mt-1 font-medium text-[#111214]">{bankName}</div>
                <div className="mt-0.5 text-[#5c6068] tabular-nums">{bankAccount}</div>
                <div className="mt-1 text-[11px] text-[#8b909a]">
                  Include {invoice.invoiceNumber} in the transfer reference.
                </div>
              </div>
              {invoice.notes ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8b909a]">
                    Notes & Terms
                  </div>
                  <p className="mt-1 leading-relaxed text-[#5c6068]">{invoice.notes}</p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </ModalDialog>
  );
}
