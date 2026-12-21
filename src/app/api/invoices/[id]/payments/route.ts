import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  computeClientMetrics,
  formatIDR,
  resolveInvoiceStatus,
  startOfDay,
} from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import type { InvoiceDTO, PaymentRecordDTO } from "@/types/invotize";

const VALID_METHODS = ["BANK_TRANSFER", "VIRTUAL_ACCOUNT", "QRIS"] as const;
type RouteContext = { params: Promise<{ id: string }> };

class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

function parseDateInput(value: unknown): Date | null {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const raw =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T12:00:00`
      : value;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function POST(req: NextRequest, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const amount = Math.round(Number(body.amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json(
      { error: "Payment amount must be greater than 0." },
      { status: 400 }
    );
  }

  const paidAt =
    body.paidAt !== undefined ? parseDateInput(body.paidAt) : new Date();
  if (!paidAt) {
    return NextResponse.json({ error: "Invalid payment date." }, { status: 400 });
  }

  const method =
    typeof body.method === "string" && body.method.trim()
      ? body.method.trim().toUpperCase()
      : "BANK_TRANSFER";
  if (!VALID_METHODS.includes(method as (typeof VALID_METHODS)[number])) {
    return NextResponse.json(
      {
        error:
          "Payment method must be BANK_TRANSFER, VIRTUAL_ACCOUNT, or QRIS.",
      },
      { status: 400 }
    );
  }

  const milestoneId =
    typeof body.milestoneId === "string" && body.milestoneId.trim()
      ? body.milestoneId.trim()
      : null;
  const referenceNo =
    typeof body.referenceNo === "string" ? body.referenceNo.trim() : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";

  try {
    const paymentRecord = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id, userId: user.id },
        include: { milestones: { orderBy: { order: "asc" } } },
      });
      if (!invoice) {
        throw new HttpError(404, "Invoice not found.");
      }
      if (invoice.status === "DRAFT") {
        throw new HttpError(
          400,
          "Cannot record a payment on a draft invoice. Mark it as sent first."
        );
      }

      const total = Math.round(invoice.total);
      const currentPaid = Math.round(invoice.amountPaid);
      const remaining = Math.max(0, total - currentPaid);
      if (remaining <= 0) {
        throw new HttpError(409, "Invoice is already fully paid.");
      }
      if (amount > remaining) {
        throw new HttpError(
          400,
          `Payment exceeds remaining balance (${formatIDR(remaining)}).`
        );
      }

      const unpaidMilestones = invoice.milestones.filter(
        (m) => m.status !== "PAID" && Math.round(m.amountPaid) < Math.round(m.amount)
      );

      let targetMilestone: (typeof invoice.milestones)[number] | null = null;
      if (milestoneId) {
        const found = invoice.milestones.find((m) => m.id === milestoneId);
        if (!found) {
          throw new HttpError(400, "Selected milestone does not belong to this invoice.");
        }
        if (found.status === "PAID" || Math.round(found.amountPaid) >= Math.round(found.amount)) {
          throw new HttpError(400, "Selected milestone is already paid.");
        }
        targetMilestone = found;
      }

      const allocationQueue = targetMilestone
        ? [
            targetMilestone,
            ...unpaidMilestones.filter((m) => m.id !== targetMilestone!.id),
          ]
        : unpaidMilestones;

      let toAllocate = amount;
      let firstAllocatedMilestoneId: string | null = targetMilestone?.id ?? null;
      let settledFirstMilestone: (typeof invoice.milestones)[number] | null = null;
      const updatedMilestoneIds = new Set<string>();

      for (const m of allocationQueue) {
        if (toAllocate <= 0) break;
        const mAmount = Math.round(m.amount);
        const mPaid = Math.round(m.amountPaid);
        const needed = Math.max(0, mAmount - mPaid);
        if (needed <= 0) continue;

        const apply = Math.min(toAllocate, needed);
        const nextPaid = mPaid + apply;
        const covered = nextPaid >= mAmount;

        await tx.paymentMilestone.update({
          where: { id: m.id },
          data: {
            amountPaid: nextPaid,
            status: covered ? "PAID" : m.status,
            paidAt: covered ? (m.paidAt ?? paidAt) : m.paidAt,
          },
        });
        updatedMilestoneIds.add(m.id);

        if (!firstAllocatedMilestoneId) {
          firstAllocatedMilestoneId = m.id;
        }
        if (m.order === 1 && covered) {
          settledFirstMilestone = m;
        }
        toAllocate -= apply;
      }

      const payment = await tx.paymentRecord.create({
        data: {
          invoiceId: invoice.id,
          milestoneId: firstAllocatedMilestoneId,
          amount,
          paidAt,
          method,
          referenceNo,
          notes,
        },
      });

      const newAmountPaid = Math.min(total, currentPaid + amount);
      const isFullyPaid = newAmountPaid >= total;

      if (isFullyPaid) {
        for (const m of invoice.milestones) {
          if (!updatedMilestoneIds.has(m.id) && m.status !== "PAID") {
            await tx.paymentMilestone.update({
              where: { id: m.id },
              data: {
                amountPaid: Math.round(m.amount),
                status: "PAID",
                paidAt: m.paidAt ?? paidAt,
              },
            });
          }
        }
      }

      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          amountPaid: newAmountPaid,
          status: isFullyPaid ? "PAID" : "PARTIALLY_PAID",
          paidAt: isFullyPaid ? paidAt : null,
          sentAt: invoice.sentAt ?? paidAt,
        },
      });

      if (isFullyPaid) {
        await tx.invoiceEvent.create({
          data: {
            invoiceId: invoice.id,
            type: "PAID",
            label: "Invoice fully settled",
            createdAt: paidAt,
          },
        });
      } else if (
        invoice.paymentScheme === "INSTALLMENT" &&
        settledFirstMilestone
      ) {
        await tx.invoiceEvent.create({
          data: {
            invoiceId: invoice.id,
            type: "DP_PAID",
            label: `${settledFirstMilestone.label} received`,
            createdAt: paidAt,
          },
        });
      } else {
        await tx.invoiceEvent.create({
          data: {
            invoiceId: invoice.id,
            type: "PAYMENT_RECORDED",
            label: `Payment of ${formatIDR(amount)} recorded`,
            createdAt: paidAt,
          },
        });
      }

      return payment;
    });

    const full = await prisma.invoice.findUniqueOrThrow({
      where: { id },
      include: {
        items: { orderBy: { order: "asc" } },
        milestones: { orderBy: { order: "asc" } },
        payments: { orderBy: { paidAt: "desc" } },
        events: { orderBy: { createdAt: "asc" } },
        client: {
          include: {
            invoices: {
              select: {
                status: true,
                paymentScheme: true,
                total: true,
                amountPaid: true,
                issueDate: true,
                dueDate: true,
                sentAt: true,
                paidAt: true,
                milestones: {
                  select: {
                    status: true,
                    dueDate: true,
                    amount: true,
                    amountPaid: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const now = new Date();
    const todayStart = startOfDay(now);
    const total = Math.round(full.total);
    const amountPaid = Math.round(full.amountPaid);

    const invoice: InvoiceDTO = {
      id: full.id,
      invoiceNumber: full.invoiceNumber,
      title: full.title,
      status: resolveInvoiceStatus(full, now) as InvoiceDTO["status"],
      storedStatus: full.status,
      paymentScheme: full.paymentScheme as InvoiceDTO["paymentScheme"],
      subtotal: Math.round(full.subtotal),
      taxRate: full.taxRate,
      taxAmount: Math.round(full.taxAmount),
      total,
      amountPaid,
      remainingAmount: Math.max(0, total - amountPaid),
      issueDate: full.issueDate.toISOString(),
      dueDate: full.dueDate.toISOString(),
      sentAt: full.sentAt ? full.sentAt.toISOString() : null,
      viewedAt: full.viewedAt ? full.viewedAt.toISOString() : null,
      paidAt: full.paidAt ? full.paidAt.toISOString() : null,
      notes: full.notes,
      client: {
        id: full.client.id,
        name: full.client.name,
        contactName: full.client.contactName,
        email: full.client.email,
        phone: full.client.phone,
        address: full.client.address,
        industry: full.client.industry,
        metrics: computeClientMetrics(full.client.invoices, now),
      },
      items: full.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: it.quantity,
        unitPrice: Math.round(it.unitPrice),
        total: Math.round(it.total),
        order: it.order,
      })),
      milestones: full.milestones.map((m) => {
        const isPaid = m.status === "PAID" || m.amountPaid >= m.amount;
        const mStatus = isPaid
          ? "PAID"
          : new Date(m.dueDate) < todayStart
            ? "OVERDUE"
            : "PENDING";
        return {
          id: m.id,
          order: m.order,
          label: m.label,
          percentage: m.percentage,
          amount: Math.round(m.amount),
          amountPaid: Math.round(m.amountPaid),
          dueDate: m.dueDate.toISOString(),
          status: mStatus,
          paidAt: m.paidAt ? m.paidAt.toISOString() : null,
        };
      }),
      payments: full.payments.map((p) => ({
        id: p.id,
        milestoneId: p.milestoneId,
        amount: Math.round(p.amount),
        paidAt: p.paidAt.toISOString(),
        method: p.method,
        referenceNo: p.referenceNo,
        notes: p.notes,
      })),
      events: full.events.map((ev) => ({
        id: ev.id,
        type: ev.type,
        label: ev.label,
        createdAt: ev.createdAt.toISOString(),
      })),
    };

    const payment: PaymentRecordDTO = {
      id: paymentRecord.id,
      milestoneId: paymentRecord.milestoneId,
      amount: Math.round(paymentRecord.amount),
      paidAt: paymentRecord.paidAt.toISOString(),
      method: paymentRecord.method,
      referenceNo: paymentRecord.referenceNo,
      notes: paymentRecord.notes,
    };

    return NextResponse.json({ invoice, payment }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/invoices/[id]/payments error:", err);
    return NextResponse.json(
      { error: "Failed to record payment." },
      { status: 500 }
    );
  }
}
