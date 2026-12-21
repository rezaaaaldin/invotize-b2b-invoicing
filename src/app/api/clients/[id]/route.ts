import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getClientDetailData } from "@/lib/data";
import { prisma } from "@/lib/prisma";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const client = await getClientDetailData(user.id, id);
    if (!client) {
      return NextResponse.json({ error: "Client not found." }, { status: 404 });
    }
    return NextResponse.json({ client });
  } catch (err) {
    console.error("GET /api/clients/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load client details." },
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

  const existing = await prisma.client.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const data: Record<string, string> = {};
  if (body.name !== undefined) {
    const val = String(body.name).trim();
    if (!val) {
      return NextResponse.json(
        { error: "Client name cannot be empty." },
        { status: 400 }
      );
    }
    data.name = val;
  }
  if (body.contactName !== undefined) {
    const val = String(body.contactName).trim();
    if (!val) {
      return NextResponse.json(
        { error: "Contact name cannot be empty." },
        { status: 400 }
      );
    }
    data.contactName = val;
  }
  if (body.email !== undefined) {
    const val = String(body.email).trim().toLowerCase();
    if (!EMAIL_RE.test(val)) {
      return NextResponse.json(
        { error: "Please enter a valid contact email." },
        { status: 400 }
      );
    }
    data.email = val;
  }
  if (body.phone !== undefined) data.phone = String(body.phone).trim();
  if (body.industry !== undefined) {
    data.industry = String(body.industry).trim() || "Technology";
  }
  if (body.address !== undefined) data.address = String(body.address).trim();

  try {
    await prisma.client.update({ where: { id: existing.id }, data });
    const client = await getClientDetailData(user.id, existing.id);
    return NextResponse.json({ client });
  } catch (err) {
    console.error("PATCH /api/clients/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update client." },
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
    const existing = await prisma.client.findFirst({
      where: { id, userId: user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Client not found." }, { status: 404 });
    }

    await prisma.client.delete({ where: { id: existing.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/clients/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete client." },
      { status: 500 }
    );
  }
}
