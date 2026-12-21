import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getEstimatesData } from "@/lib/data";
import {
  computeClientMetrics,
  computeLineTotals,
  type LineItemInput,
} from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import type { EstimateDTO } from "@/types/invotize";

const VALID_STATUSES = ["DRAFT", "SENT", "ACCEPTED", "DECLINED"] as const;

function parseDateInput(value: unknown): Date | null {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const raw =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T12:00:00`
      : value;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const payload = await getEstimatesData(user.id);
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/estimates error:", err);
    return NextResponse.json(
      { error: "Failed to load estimates." },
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
  const validUntil = parseDateInput(body.validUntil);
  const issueDate =
    body.issueDate !== undefined ? parseDateInput(body.issueDate) : new Date();
  const status =
    typeof body.status === "string" ? body.status.toUpperCase() : "DRAFT";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";

  if (!clientId) {
    return NextResponse.json({ error: "Client is required." }, { status: 400 });
  }
  if (!title) {
    return NextResponse.json(
      { error: "Estimate title is required." },
      { status: 400 }
    );
  }
  if (!validUntil) {
    return NextResponse.json(
      { error: "Valid until date is invalid or missing." },
      { status: 400 }
    );
  }
  if (!issueDate) {
    return NextResponse.json(
      { error: "Issue date is invalid." },
      { status: 400 }
    );
  }
  if (!VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
    return NextResponse.json(
      { error: "Invalid estimate status." },
      { status: 400 }
    );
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

    const existingNums = await prisma.estimate.findMany({
      where: { userId: user.id },
      select: { estimateNumber: true },
    });
    const maxNum = existingNums.reduce((max, row) => {
      const m = /^EST-(\d+)$/.exec(row.estimateNumber);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 100);
    const estimateNumber = `EST-${maxNum + 1}`;

    const created = await prisma.estimate.create({
      data: {
        userId: user.id,
        clientId: client.id,
        estimateNumber,
        title,
        status,
        issueDate,
        validUntil,
        subtotal: computed.subtotal,
        taxRate: computed.taxRate,
        taxAmount: computed.taxAmount,
        total: computed.total,
        notes,
        items: {
          create: computed.items,
        },
      },
      include: { items: { orderBy: { order: "asc" } } },
    });

    const estimate: EstimateDTO = {
      id: created.id,
      estimateNumber: created.estimateNumber,
      title: created.title,
      status: created.status as EstimateDTO["status"],
      issueDate: created.issueDate.toISOString(),
      validUntil: created.validUntil.toISOString(),
      subtotal: Math.round(created.subtotal),
      taxRate: created.taxRate,
      taxAmount: Math.round(created.taxAmount),
      total: Math.round(created.total),
      notes: created.notes,
      convertedInvoiceId: created.convertedInvoiceId,
      convertedInvoiceNumber: null,
      items: created.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: it.quantity,
        unitPrice: Math.round(it.unitPrice),
        total: Math.round(it.total),
        order: it.order,
      })),
      client: {
        id: client.id,
        name: client.name,
        contactName: client.contactName,
        email: client.email,
        industry: client.industry,
        metrics: computeClientMetrics(client.invoices),
      },
    };

    return NextResponse.json({ estimate }, { status: 201 });
  } catch (err) {
    console.error("POST /api/estimates error:", err);
    return NextResponse.json(
      { error: "Failed to create estimate." },
      { status: 500 }
    );
  }
}
