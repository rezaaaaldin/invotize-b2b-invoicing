import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { computeClientMetrics } from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import type { EstimateDTO } from "@/types/invotize";

const VALID_STATUSES = ["DRAFT", "SENT", "ACCEPTED", "DECLINED"] as const;
type RouteContext = { params: Promise<{ id: string }> };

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

  const status =
    typeof body.status === "string" ? body.status.toUpperCase() : "";
  if (!VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number])) {
    return NextResponse.json(
      { error: "Status must be DRAFT, SENT, ACCEPTED, or DECLINED." },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.estimate.findFirst({
      where: { id, userId: user.id },
      select: { id: true, convertedInvoiceId: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Estimate not found." }, { status: 404 });
    }

    if (existing.convertedInvoiceId && status !== "ACCEPTED") {
      return NextResponse.json(
        { error: "Converted estimates are locked in Accepted status." },
        { status: 409 }
      );
    }

    const updated = await prisma.estimate.update({
      where: { id: existing.id },
      data: { status },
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

    const estimate: EstimateDTO = {
      id: updated.id,
      estimateNumber: updated.estimateNumber,
      title: updated.title,
      status: updated.status as EstimateDTO["status"],
      issueDate: updated.issueDate.toISOString(),
      validUntil: updated.validUntil.toISOString(),
      subtotal: Math.round(updated.subtotal),
      taxRate: updated.taxRate,
      taxAmount: Math.round(updated.taxAmount),
      total: Math.round(updated.total),
      notes: updated.notes,
      convertedInvoiceId: updated.convertedInvoiceId,
      convertedInvoiceNumber: updated.convertedInvoice?.invoiceNumber ?? null,
      items: updated.items.map((it) => ({
        id: it.id,
        description: it.description,
        quantity: it.quantity,
        unitPrice: Math.round(it.unitPrice),
        total: Math.round(it.total),
        order: it.order,
      })),
      client: {
        id: updated.client.id,
        name: updated.client.name,
        contactName: updated.client.contactName,
        email: updated.client.email,
        industry: updated.client.industry,
        metrics: computeClientMetrics(updated.client.invoices),
      },
    };

    return NextResponse.json({ estimate });
  } catch (err) {
    console.error("PATCH /api/estimates/[id]/status error:", err);
    return NextResponse.json(
      { error: "Failed to update estimate status." },
      { status: 500 }
    );
  }
}
