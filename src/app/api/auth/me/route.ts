import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser, setSessionCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const user = await getSessionUser();
    return NextResponse.json({ user });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json({ user: null });
  }
}

export async function PATCH(req: NextRequest) {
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

  const name =
    typeof body.name === "string" ? body.name.trim() : user.name;
  const companyName =
    typeof body.companyName === "string"
      ? body.companyName.trim()
      : user.companyName;
  const bankName =
    typeof body.bankName === "string" ? body.bankName.trim() : user.bankName;
  const bankAccount =
    typeof body.bankAccount === "string"
      ? body.bankAccount.trim()
      : user.bankAccount;

  if (!name) {
    return NextResponse.json({ error: "Full name is required." }, { status: 400 });
  }
  if (!companyName) {
    return NextResponse.json(
      { error: "Company name is required." },
      { status: 400 }
    );
  }

  try {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { name, companyName, bankName, bankAccount },
      select: {
        id: true,
        name: true,
        email: true,
        companyName: true,
        bankName: true,
        bankAccount: true,
      },
    });

    await setSessionCookie({
      userId: updated.id,
      email: updated.email,
      name: updated.name,
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    console.error("PATCH /api/auth/me error:", err);
    return NextResponse.json(
      { error: "Failed to update workspace settings." },
      { status: 500 }
    );
  }
}
