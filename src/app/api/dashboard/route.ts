import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDashboardData } from "@/lib/data";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rangeParam = req.nextUrl.searchParams.get("range");
  const range: "3m" | "12m" = rangeParam === "3m" ? "3m" : "12m";

  try {
    const payload = await getDashboardData(user, range);
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/dashboard error:", err);
    return NextResponse.json(
      { error: "Failed to load dashboard overview." },
      { status: 500 }
    );
  }
}
