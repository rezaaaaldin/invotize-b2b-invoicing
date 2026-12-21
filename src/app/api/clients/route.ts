import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getClientsData } from "@/lib/data";
import { computeClientMetrics } from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import type { ClientWithMetrics } from "@/types/invotize";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const payload = await getClientsData(user.id);
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/clients error:", err);
    return NextResponse.json(
      { error: "Failed to load clients." },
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

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const contactName =
    typeof body.contactName === "string" ? body.contactName.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const industry =
    typeof body.industry === "string" && body.industry.trim()
      ? body.industry.trim()
      : "Technology";
  const address = typeof body.address === "string" ? body.address.trim() : "";

  if (!name) {
    return NextResponse.json(
      { error: "Client name is required." },
      { status: 400 }
    );
  }
  if (!contactName) {
    return NextResponse.json(
      { error: "Contact name is required." },
      { status: 400 }
    );
  }
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { error: "Please enter a valid contact email." },
      { status: 400 }
    );
  }

  try {
    const created = await prisma.client.create({
      data: {
        userId: user.id,
        name,
        contactName,
        email,
        phone,
        industry,
        address,
      },
    });

    const client: ClientWithMetrics = {
      id: created.id,
      name: created.name,
      contactName: created.contactName,
      email: created.email,
      phone: created.phone,
      industry: created.industry,
      address: created.address,
      createdAt: created.createdAt.toISOString(),
      metrics: computeClientMetrics([]),
    };

    return NextResponse.json({ client }, { status: 201 });
  } catch (err) {
    console.error("POST /api/clients error:", err);
    return NextResponse.json(
      { error: "Failed to create client." },
      { status: 500 }
    );
  }
}
