import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getEstimatesData } from "@/lib/data";
import { EstimatesClient } from "@/components/estimates/EstimatesClient";

export default async function EstimatesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const initialData = await getEstimatesData(user.id);

  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-14 w-64 animate-pulse rounded-2xl bg-white/80" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="inv-card h-32 animate-pulse bg-white/80" />
            ))}
          </div>
        </div>
      }
    >
      <EstimatesClient initialData={initialData} />
    </Suspense>
  );
}
