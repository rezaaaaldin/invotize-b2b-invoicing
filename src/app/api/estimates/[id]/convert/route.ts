import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  addDays,
  buildMilestones,
  computeClientMetrics,
  resolveInvoiceStatus,
  startOfDay,
  type MilestoneInput,
} from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import type { InvoiceDTO } from "@/types/invotize";

type RouteContext = { params: Promise<{ id: string }> };

class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

function normalizeDateString(value: Date | string): Date | string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return `${value.trim()}T12:00:00`;
  }
  return value;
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

  const schemeRaw =
    typeof body.paymentScheme === "string"
      ? body.paymentScheme.toUpperCase()
      : "";
  if (schemeRaw !== "FULL" && schemeRaw !== "INSTALLMENT") {
    return NextResponse.json(
      { error: "paymentScheme must be FULL or INSTALLMENT." },
      { status: 400 }
    );
  }
  const paymentScheme: "FULL" | "INSTALLMENT" = schemeRaw;

  try {
    const existing = await prisma.estimate.findFirst({
      where: { id, userId: user.id },
      include: { items: { orderBy: { order: "asc" } } },
    });

    if (!existing) {
      return NextResponse.json({ error: "Estimate not found." }, { status: 404 });
    }
    if (existing.convertedInvoiceId) {
      return NextResponse.json(
        { error: "Estimate has already been converted to an invoice." },
        { status: 409 }
      );
    }
    if (existing.status !== "ACCEPTED") {
      return NextResponse.json(
        { error: "Only accepted estimates can be converted to an invoice." },
        { status: 400 }
      );
    }

    const now = new Date();
    const rawMilestones: MilestoneInput[] = Array.isArray(body.milestones)
      ? body.milestones.map((m: Record<string, unknown>) => ({
          label: typeof m?.label === "string" ? m.label : "",
          percentage: Number(m?.percentage),
          dueDate: normalizeDateString(
            (m?.dueDate as Date | string) ?? addDays(now, 14)
          ),
        }))
      : [];

    let computedMilestones;
    try {
      computedMilestones = buildMilestones(
        existing.total,
        paymentScheme,
        rawMilestones
      );
      for (const m of computedMilestones) {
        if (Number.isNaN(m.dueDate.getTime())) {
          throw new Error(`Invalid due date for milestone "${m.label}".`);
        }
      }
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid milestones." },
        { status: 400 }
      );
    }

    const latestDueDate = computedMilestones.reduce(
      (latest, m) => (m.dueDate > latest ? m.dueDate : latest),
      computedMilestones[0].dueDate
    );
    const notes =
      typeof body.notes === "string" ? body.notes.trim() : existing.notes;

    const createdInvoiceId = await prisma.$transaction(async (tx) => {
      const freshEstimate = await tx.estimate.findFirst({
        where: { id: existing.id, userId: user.id },
        select: { id: true, status: true, convertedInvoiceId: true },
      });
      if (!freshEstimate) {
        throw new HttpError(404, "Estimate not found.");
      }
      if (freshEstimate.convertedInvoiceId) {
        throw new HttpError(
          409,
          "Estimate has already been converted to an invoice."
        );
      }
      if (freshEstimate.status !== "ACCEPTED") {
        throw new HttpError(
          400,
          "Only accepted estimates can be converted to an invoice."
        );
      }

      const existingNums = await tx.invoice.findMany({
        where: { userId: user.id },
        select: { invoiceNumber: true },
      });
      const maxNum = existingNums.reduce((max, row) => {
        const m = /^INV-(\d+)$/.exec(row.invoiceNumber);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 200);
      const invoiceNumber = `INV-${maxNum + 1}`;

      const invoice = await tx.invoice.create({
        data: {
          userId: user.id,
          clientId: existing.clientId,
          invoiceNumber,
          title: existing.title,
          status: "SENT",
          paymentScheme,
          subtotal: Math.round(existing.subtotal),
          taxRate: existing.taxRate,
          taxAmount: Math.round(existing.taxAmount),
          total: Math.round(existing.total),
          amountPaid: 0,
          issueDate: now,
          dueDate: latestDueDate,
          sentAt: now,
          notes,
          items: {
            create: existing.items.map((it, idx) => ({
              description: it.description,
              quantity: it.quantity,
              unitPrice: Math.round(it.unitPrice),
              total: Math.round(it.total),
              order: it.order ?? idx,
            })),
          },
          milestones: {
            create: computedMilestones.map((m) => ({
              order: m.order,
              label: m.label,
              percentage: m.percentage,
              amount: m.amount,
              amountPaid: 0,
              dueDate: m.dueDate,
              status: "PENDING",
            })),
          },
          events: {
            create: [
              {
                type: "CREATED",
                label: `Invoice created from ${existing.estimateNumber}`,
                createdAt: now,
              },
              {
                type: "SENT",
                label: "Sent to client",
                createdAt: now,
              },
            ],
          },
        },
        select: { id: true },
      });

      await tx.estimate.update({
        where: { id: existing.id },
        data: { convertedInvoiceId: invoice.id },
      });

      return invoice.id;
    });

    const full = await prisma.invoice.findUniqueOrThrow({
      where: { id: createdInvoiceId },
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

    const todayStart = startOfDay(now);
    const effectiveStatus = resolveInvoiceStatus(full, now) as InvoiceDTO["status"];
    const invoice: InvoiceDTO = {
      id: full.id,
      invoiceNumber: full.invoiceNumber,
      title: full.title,
      status: effectiveStatus,
      storedStatus: full.status,
      paymentScheme: full.paymentScheme as InvoiceDTO["paymentScheme"],
      subtotal: Math.round(full.subtotal),
      taxRate: full.taxRate,
      taxAmount: Math.round(full.taxAmount),
      total: Math.round(full.total),
      amountPaid: Math.round(full.amountPaid),
      remainingAmount: Math.max(
        0,
        Math.round(full.total) - Math.round(full.amountPaid)
      ),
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

    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/estimates/[id]/convert error:", err);
    return NextResponse.json(
      { error: "Failed to convert estimate to invoice." },
      { status: 500 }
    );
  }
}
