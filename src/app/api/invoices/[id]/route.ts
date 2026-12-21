import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  computeClientMetrics,
  resolveInvoiceStatus,
  startOfDay,
} from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import type { InvoiceDTO } from "@/types/invotize";

type RouteContext = { params: Promise<{ id: string }> };

async function loadInvoiceDTO(
  id: string,
  userId: string
): Promise<InvoiceDTO | null> {
  const inv = await prisma.invoice.findFirst({
    where: { id, userId },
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
                select: { status: true, dueDate: true, amount: true, amountPaid: true },
              },
            },
          },
        },
      },
    },
  });
  if (!inv) return null;

  const now = new Date();
  const todayStart = startOfDay(now);
  const total = Math.round(inv.total);
  const amountPaid = Math.round(inv.amountPaid);

  return {
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    title: inv.title,
    status: resolveInvoiceStatus(inv, now) as InvoiceDTO["status"],
    storedStatus: inv.status,
    paymentScheme: inv.paymentScheme as InvoiceDTO["paymentScheme"],
    subtotal: Math.round(inv.subtotal),
    taxRate: inv.taxRate,
    taxAmount: Math.round(inv.taxAmount),
    total,
    amountPaid,
    remainingAmount: Math.max(0, total - amountPaid),
    issueDate: inv.issueDate.toISOString(),
    dueDate: inv.dueDate.toISOString(),
    sentAt: inv.sentAt ? inv.sentAt.toISOString() : null,
    viewedAt: inv.viewedAt ? inv.viewedAt.toISOString() : null,
    paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
    notes: inv.notes,
    client: {
      id: inv.client.id,
      name: inv.client.name,
      contactName: inv.client.contactName,
      email: inv.client.email,
      phone: inv.client.phone,
      address: inv.client.address,
      industry: inv.client.industry,
      metrics: computeClientMetrics(inv.client.invoices, now),
    },
    items: inv.items.map((it) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPrice: Math.round(it.unitPrice),
      total: Math.round(it.total),
      order: it.order,
    })),
    milestones: inv.milestones.map((m) => {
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
    payments: inv.payments.map((p) => ({
      id: p.id,
      milestoneId: p.milestoneId,
      amount: Math.round(p.amount),
      paidAt: p.paidAt.toISOString(),
      method: p.method,
      referenceNo: p.referenceNo,
      notes: p.notes,
    })),
    events: inv.events.map((ev) => ({
      id: ev.id,
      type: ev.type,
      label: ev.label,
      createdAt: ev.createdAt.toISOString(),
    })),
  };
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const invoice = await loadInvoiceDTO(id, user.id);
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }
    return NextResponse.json({ invoice });
  } catch (err) {
    console.error("GET /api/invoices/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load invoice." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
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

  const action =
    typeof body.action === "string" ? body.action.toUpperCase() : undefined;
  if (
    action !== undefined &&
    action !== "MARK_SENT" &&
    action !== "MARK_VIEWED"
  ) {
    return NextResponse.json({ error: "Invalid invoice action." }, { status: 400 });
  }

  try {
    const existing = await prisma.invoice.findFirst({
      where: { id, userId: user.id },
      select: { id: true, status: true, sentAt: true, viewedAt: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }

    const now = new Date();
    const updateData: Record<string, unknown> = {};
    const eventsToCreate: Array<{
      invoiceId: string;
      type: string;
      label: string;
      createdAt: Date;
    }> = [];

    if (body.notes !== undefined) {
      updateData.notes = String(body.notes).trim();
    }

    if (action === "MARK_SENT") {
      if (!existing.sentAt) {
        updateData.sentAt = now;
        eventsToCreate.push({
          invoiceId: existing.id,
          type: "SENT",
          label: "Sent to client",
          createdAt: now,
        });
      }
      if (existing.status === "DRAFT") {
        updateData.status = "SENT";
      }
    } else if (action === "MARK_VIEWED") {
      if (!existing.sentAt) {
        updateData.sentAt = now;
        eventsToCreate.push({
          invoiceId: existing.id,
          type: "SENT",
          label: "Sent to client",
          createdAt: now,
        });
      }
      if (!existing.viewedAt) {
        updateData.viewedAt = now;
        eventsToCreate.push({
          invoiceId: existing.id,
          type: "VIEWED",
          label: "Viewed by client",
          createdAt: now,
        });
      }
      if (existing.status === "DRAFT" || existing.status === "SENT") {
        updateData.status = "VIEWED";
      }
    }

    await prisma.$transaction(async (tx) => {
      if (Object.keys(updateData).length > 0) {
        await tx.invoice.update({
          where: { id: existing.id },
          data: updateData,
        });
      }
      if (eventsToCreate.length > 0) {
        await tx.invoiceEvent.createMany({ data: eventsToCreate });
      }
    });

    const invoice = await loadInvoiceDTO(existing.id, user.id);
    return NextResponse.json({ invoice });
  } catch (err) {
    console.error("PATCH /api/invoices/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update invoice." },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const existing = await prisma.invoice.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }

    await prisma.invoice.delete({ where: { id: existing.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/invoices/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete invoice." },
      { status: 500 }
    );
  }
}
