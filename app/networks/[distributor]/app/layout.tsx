import { redirect } from "next/navigation";
import { AUTH_ENABLED } from "@/lib/auth/config";

export default async function CardholderAppLayout({ children }: { children: React.ReactNode }) {
  if (!AUTH_ENABLED) return children;

  const { getSession } = await import("@/lib/auth/get-session");
  const session = await getSession();
  if (!session) redirect("/");

  return children;
}
