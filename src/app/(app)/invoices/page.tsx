import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getInvoicesData } from "@/lib/data";
import { InvoicesClient } from "@/components/invoices/InvoicesClient";

export default async function InvoicesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const initialData = await getInvoicesData(user.id);

  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-12 w-60 animate-pulse rounded-2xl bg-white/80" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="inv-card h-32 animate-pulse bg-white/80" />
            ))}
          </div>
        </div>
      }
    >
      <InvoicesClient initialData={initialData} initialProfile={user} />
    </Suspense>
  );
}
