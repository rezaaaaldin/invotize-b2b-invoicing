import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getClientDetailData, getClientsData } from "@/lib/data";
import { ClientsClient } from "@/components/clients/ClientsClient";

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ selected?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [initialData, resolvedParams] = await Promise.all([
    getClientsData(user.id),
    searchParams,
  ]);

  const initialSelectedId =
    (resolvedParams.selected &&
      initialData.clients.some((c) => c.id === resolvedParams.selected) &&
      resolvedParams.selected) ||
    initialData.clients[0]?.id ||
    null;

  const initialDetail = initialSelectedId
    ? await getClientDetailData(user.id, initialSelectedId)
    : null;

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
      <ClientsClient initialData={initialData} initialDetail={initialDetail} />
    </Suspense>
  );
}
