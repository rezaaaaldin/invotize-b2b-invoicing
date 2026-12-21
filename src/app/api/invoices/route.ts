import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getInvoicesData } from "@/lib/data";
import {
  addDays,
  buildMilestones,
  computeClientMetrics,
  computeLineTotals,
  resolveInvoiceStatus,
  startOfDay,
  type LineItemInput,
  type MilestoneInput,
} from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import type { InvoiceDTO } from "@/types/invotize";

function parseDateInput(value: unknown): Date | null {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const raw =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T12:00:00`
      : value;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizeDateString(value: Date | string): Date | string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return `${value.trim()}T12:00:00`;
  }
  return value;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const payload = await getInvoicesData(user.id);
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/invoices error:", err);
    return NextResponse.json(
      { error: "Failed to load invoices." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const clientId = typeof body.clientId === "string" ? body.clientId.trim() : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const schemeRaw =
    typeof body.paymentScheme === "string"
      ? body.paymentScheme.toUpperCase()
      : "FULL";
  const statusRaw =
    typeof body.status === "string" ? body.status.toUpperCase() : "SENT";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";

  if (!clientId) {
    return NextResponse.json({ error: "Client is required." }, { status: 400 });
  }
  if (!title) {
    return NextResponse.json(
      { error: "Invoice title is required." },
      { status: 400 }
    );
  }
  if (schemeRaw !== "FULL" && schemeRaw !== "INSTALLMENT") {
    return NextResponse.json(
      { error: "paymentScheme must be FULL or INSTALLMENT." },
      { status: 400 }
    );
  }
  if (statusRaw !== "DRAFT" && statusRaw !== "SENT") {
    return NextResponse.json(
      { error: "Initial invoice status must be DRAFT or SENT." },
      { status: 400 }
    );
  }

  const now = new Date();
  const issueDate =
    body.issueDate !== undefined ? parseDateInput(body.issueDate) : now;
  if (!issueDate) {
    return NextResponse.json(
      { error: "Invalid issueDate." },
      { status: 400 }
    );
  }

  const explicitDueDate =
    body.dueDate !== undefined ? parseDateInput(body.dueDate) : null;
  if (body.dueDate !== undefined && !explicitDueDate) {
    return NextResponse.json({ error: "Invalid dueDate." }, { status: 400 });
  }

  let computed;
  try {
    const rawItems = Array.isArray(body.items)
      ? (body.items as LineItemInput[])
      : [];
    const taxRate = body.taxRate !== undefined ? Number(body.taxRate) : 11;
    computed = computeLineTotals(rawItems, taxRate);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid line items." },
      { status: 400 }
    );
  }

  const paymentScheme: "FULL" | "INSTALLMENT" = schemeRaw;
  const rawMilestones: MilestoneInput[] =
    Array.isArray(body.milestones) && body.milestones.length > 0
      ? body.milestones.map((m: Record<string, unknown>) => ({
          label: typeof m?.label === "string" ? m.label : "",
          percentage: Number(m?.percentage),
          dueDate: normalizeDateString(
            (m?.dueDate as Date | string) ??
              explicitDueDate ??
              addDays(issueDate, 14)
          ),
        }))
      : paymentScheme === "FULL"
        ? [
            {
              label: "Full Settlement (100%)",
              percentage: 100,
              dueDate: explicitDueDate ?? addDays(issueDate, 14),
            },
          ]
        : [];

  let computedMilestones;
  try {
    computedMilestones = buildMilestones(
      computed.total,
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

  const dueDate =
    explicitDueDate ??
    computedMilestones.reduce(
      (latest, m) => (m.dueDate > latest ? m.dueDate : latest),
      computedMilestones[0].dueDate
    );

  try {
    const client = await prisma.client.findFirst({
      where: { id: clientId, userId: user.id },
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
    });
    if (!client) {
      return NextResponse.json({ error: "Client not found." }, { status: 404 });
    }

    const existingNums = await prisma.invoice.findMany({
      where: { userId: user.id },
      select: { invoiceNumber: true },
    });
    const maxNum = existingNums.reduce((max, row) => {
      const m = /^INV-(\d+)$/.exec(row.invoiceNumber);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 200);
    const invoiceNumber = `INV-${maxNum + 1}`;

    const events: Array<{ type: string; label: string; createdAt: Date }> = [
      { type: "CREATED", label: "Invoice created", createdAt: now },
    ];
    if (statusRaw === "SENT") {
      events.push({ type: "SENT", label: "Sent to client", createdAt: now });
    }

    const created = await prisma.invoice.create({
      data: {
        userId: user.id,
        clientId: client.id,
        invoiceNumber,
        title,
        status: statusRaw,
        paymentScheme,
        subtotal: computed.subtotal,
        taxRate: computed.taxRate,
        taxAmount: computed.taxAmount,
        total: computed.total,
        amountPaid: 0,
        issueDate,
        dueDate,
        sentAt: statusRaw === "SENT" ? now : null,
        notes,
        items: { create: computed.items },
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
        events: { create: events },
      },
      include: {
        items: { orderBy: { order: "asc" } },
        milestones: { orderBy: { order: "asc" } },
        payments: { orderBy: { paidAt: "desc" } },
        events: { orderBy: { createdAt: "asc" } },
      },
    });

    const todayStart = startOfDay(now);
    const allClientInvoices = [...client.invoices, created];
    const effectiveStatus = resolveInvoiceStatus(
      created,
      now
    ) as InvoiceDTO["status"];

    const invoice: InvoiceDTO = {
      id: created.id,
      invoiceNumber: created.invoiceNumber,
      title: created.title,
      status: effectiveStatus,
      storedStatus: created.status,
      paymentScheme: created.paymentScheme as InvoiceDTO["paymentScheme"],
      subtotal: Math.round(created.subtotal),
      taxRate: created.taxRate,
      taxAmount: Math.round(created.taxAmount),
      total: Math.round(created.total),
      amountPaid: 0,
      remainingAmount: Math.round(created.total),
      issueDate: created.issueDate.toISOString(),
      dueDate: created.dueDate.toISOString(),
      sentAt: created.sentAt ? created.sentAt.toISOString() : null,
      viewedAt: null,
      paidAt: null,
      notes: created.notes,
      client: {
        id: client.id,
        name: client.name,
        contactName: client.contactName,
        email: client.email,
        phone: client.phone,
        address: client.address,
        industry: client.industry,
        metrics: computeClientMetrics(allClientInvoices, now),
      },
      items: created.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: it.quantity,
        unitPrice: Math.round(it.unitPrice),
        total: Math.round(it.total),
        order: it.order,
      })),
      milestones: created.milestones.map((m) => ({
        id: m.id,
        order: m.order,
        label: m.label,
        percentage: m.percentage,
        amount: Math.round(m.amount),
        amountPaid: 0,
        dueDate: m.dueDate.toISOString(),
        status: new Date(m.dueDate) < todayStart ? "OVERDUE" : "PENDING",
        paidAt: null,
      })),
      payments: [],
      events: created.events.map((ev) => ({
        id: ev.id,
        type: ev.type,
        label: ev.label,
        createdAt: ev.createdAt.toISOString(),
      })),
    };

    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err) {
    console.error("POST /api/invoices error:", err);
    return NextResponse.json(
      { error: "Failed to create invoice." },
      { status: 500 }
    );
  }
}
