import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

/**
 * Redirects authenticated users away from /login and /register only when their
 * session cookie maps to an existing database user (prevents stale-cookie redirect loops).
 */
export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (user) {
    redirect("/");
  }
  return <>{children}</>;
}
