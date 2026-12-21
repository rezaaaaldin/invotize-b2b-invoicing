import { NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { seedDemoWorkspace } from "../../../../../prisma/seed";

const DEMO_EMAIL = "noor@invotize.id";

export async function POST() {
  try {
    let record = await prisma.user.findUnique({
      where: { email: DEMO_EMAIL },
      select: {
        id: true,
        name: true,
        email: true,
        companyName: true,
        bankName: true,
        bankAccount: true,
      },
    });

    if (!record) {
      const seeded = await seedDemoWorkspace();
      record = {
        id: seeded.id,
        name: seeded.name,
        email: seeded.email,
        companyName: seeded.companyName,
        bankName: seeded.bankName,
        bankAccount: seeded.bankAccount,
      };
    }

    await setSessionCookie({
      userId: record.id,
      email: record.email,
      name: record.name,
    });

    return NextResponse.json({ user: record });
  } catch (err) {
    console.error("POST /api/auth/demo error:", err);
    return NextResponse.json(
      { error: "Failed to sign into demo workspace." },
      { status: 500 }
    );
  }
}
