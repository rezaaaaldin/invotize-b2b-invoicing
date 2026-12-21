import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getDashboardData } from "@/lib/data";
import { OverviewClient } from "@/components/dashboard/OverviewClient";

export default async function OverviewPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const initialData = await getDashboardData(user, "12m");
  return <OverviewClient initialData={initialData} />;
}
