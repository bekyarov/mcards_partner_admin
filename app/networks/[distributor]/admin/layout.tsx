import { redirect } from "next/navigation";
import { canAccessPortal } from "@/lib/auth/portals";
import { AUTH_ENABLED } from "@/lib/auth/config";

export default async function NetworkAdminLayout({ children }: { children: React.ReactNode }) {
  if (!AUTH_ENABLED) return children;

  const { getSession } = await import("@/lib/auth/get-session");
  const session = await getSession();
  if (!session) redirect("/?portal=distributor");
  if (!canAccessPortal("distributor", session.user.role)) {
    redirect("/?portal=distributor&error=This+account+does+not+have+Distributor+access.");
  }

  return children;
}
