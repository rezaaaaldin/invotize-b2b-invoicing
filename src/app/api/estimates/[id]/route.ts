import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  computeClientMetrics,
  computeLineTotals,
  type LineItemInput,
} from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import type { EstimateDTO } from "@/types/invotize";

const VALID_STATUSES = ["DRAFT", "SENT", "ACCEPTED", "DECLINED"] as const;
type RouteContext = { params: Promise<{ id: string }> };

function parseDateInput(value: unknown): Date | null {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const raw =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? `${value.trim()}T12:00:00`
      : value;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function loadEstimateDTO(
  id: string,
  userId: string
): Promise<EstimateDTO | null> {
  const est = await prisma.estimate.findFirst({
    where: { id, userId },
    include: {
      items: { orderBy: { order: "asc" } },
      convertedInvoice: { select: { invoiceNumber: true } },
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
  if (!est) return null;

  return {
    id: est.id,
    estimateNumber: est.estimateNumber,
    title: est.title,
    status: est.status as EstimateDTO["status"],
    issueDate: est.issueDate.toISOString(),
    validUntil: est.validUntil.toISOString(),
    subtotal: Math.round(est.subtotal),
    taxRate: est.taxRate,
    taxAmount: Math.round(est.taxAmount),
    total: Math.round(est.total),
    notes: est.notes,
    convertedInvoiceId: est.convertedInvoiceId,
    convertedInvoiceNumber: est.convertedInvoice?.invoiceNumber ?? null,
    items: est.items.map((it) => ({
      id: it.id,
      description: it.description,
      quantity: it.quantity,
      unitPrice: Math.round(it.unitPrice),
      total: Math.round(it.total),
      order: it.order,
    })),
    client: {
      id: est.client.id,
      name: est.client.name,
      contactName: est.client.contactName,
      email: est.client.email,
      industry: est.client.industry,
      metrics: computeClientMetrics(est.client.invoices),
    },
  };
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const estimate = await loadEstimateDTO(id, user.id);
    if (!estimate) {
      return NextResponse.json({ error: "Estimate not found." }, { status: 404 });
    }
    return NextResponse.json({ estimate });
  } catch (err) {
    console.error("GET /api/estimates/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load estimate." },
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

  const existing = await prisma.estimate.findFirst({
    where: { id, userId: user.id },
    include: { items: { orderBy: { order: "asc" } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Estimate not found." }, { status: 404 });
  }

  if (existing.convertedInvoiceId) {
    const hasLockedEdits =
      body.title !== undefined ||
      body.clientId !== undefined ||
      body.validUntil !== undefined ||
      body.issueDate !== undefined ||
      body.taxRate !== undefined ||
      body.items !== undefined ||
      (body.status !== undefined &&
        String(body.status).toUpperCase() !== "ACCEPTED");

    if (hasLockedEdits) {
      return NextResponse.json(
        { error: "Converted estimates are locked and cannot be modified." },
        { status: 409 }
      );
    }

    try {
      if (body.notes !== undefined) {
        await prisma.estimate.update({
          where: { id: existing.id },
          data: { notes: String(body.notes).trim() },
        });
      }
      const estimate = await loadEstimateDTO(existing.id, user.id);
      return NextResponse.json({ estimate });
    } catch (err) {
      console.error("PATCH /api/estimates/[id] error:", err);
      return NextResponse.json(
        { error: "Failed to update estimate." },
        { status: 500 }
      );
    }
  }

  const data: Record<string, unknown> = {};
  if (body.title !== undefined) {
    const title = String(body.title).trim();
    if (!title) {
      return NextResponse.json(
        { error: "Estimate title cannot be empty." },
        { status: 400 }
      );
    }
    data.title = title;
  }

  if (body.clientId !== undefined) {
    const clientId = String(body.clientId).trim();
    const ownedClient = await prisma.client.findFirst({
      where: { id: clientId, userId: user.id },
      select: { id: true },
    });
    if (!ownedClient) {
      return NextResponse.json({ error: "Client not found." }, { status: 404 });
    }
    data.clientId = ownedClient.id;
  }

  if (body.validUntil !== undefined) {
    const d = parseDateInput(body.validUntil);
    if (!d) {
      return NextResponse.json(
        { error: "Invalid validUntil date." },
        { status: 400 }
      );
    }
    data.validUntil = d;
  }

  if (body.issueDate !== undefined) {
    const d = parseDateInput(body.issueDate);
    if (!d) {
      return NextResponse.json(
        { error: "Invalid issueDate." },
        { status: 400 }
      );
    }
    data.issueDate = d;
  }

  if (body.status !== undefined) {
    const status = String(body.status).toUpperCase();
    if (!VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
      return NextResponse.json(
        { error: "Invalid estimate status." },
        { status: 400 }
      );
    }
    data.status = status;
  }

  if (body.notes !== undefined) {
    data.notes = String(body.notes).trim();
  }

  let newItems: ReturnType<typeof computeLineTotals>["items"] | null = null;
  if (body.items !== undefined || body.taxRate !== undefined) {
    try {
      const rawItems =
        body.items !== undefined
          ? Array.isArray(body.items)
            ? (body.items as LineItemInput[])
            : []
          : existing.items.map((it) => ({
              description: it.description,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
            }));
      const taxRate =
        body.taxRate !== undefined ? Number(body.taxRate) : existing.taxRate;
      const computed = computeLineTotals(rawItems, taxRate);
      data.subtotal = computed.subtotal;
      data.taxRate = computed.taxRate;
      data.taxAmount = computed.taxAmount;
      data.total = computed.total;
      if (body.items !== undefined) {
        newItems = computed.items;
      }
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid line items." },
        { status: 400 }
      );
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (newItems) {
        await tx.estimateItem.deleteMany({ where: { estimateId: existing.id } });
        await tx.estimateItem.createMany({
          data: newItems.map((it) => ({ ...it, estimateId: existing.id })),
        });
      }
      await tx.estimate.update({ where: { id: existing.id }, data });
    });

    const estimate = await loadEstimateDTO(existing.id, user.id);
    return NextResponse.json({ estimate });
  } catch (err) {
    console.error("PATCH /api/estimates/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update estimate." },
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
    const existing = await prisma.estimate.findFirst({
      where: { id, userId: user.id },
      select: { id: true, convertedInvoiceId: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Estimate not found." }, { status: 404 });
    }
    if (existing.convertedInvoiceId) {
      return NextResponse.json(
        { error: "Converted estimates cannot be deleted." },
        { status: 409 }
      );
    }

    await prisma.estimate.delete({ where: { id: existing.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/estimates/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete estimate." },
      { status: 500 }
    );
  }
}
