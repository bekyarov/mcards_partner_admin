import { redirect } from "next/navigation";
import { canAccessPortal } from "@/lib/auth/portals";
import { AUTH_ENABLED } from "@/lib/auth/config";

export default async function PartnerAdminLayout({ children }: { children: React.ReactNode }) {
  if (!AUTH_ENABLED) return children;

  const { getSession } = await import("@/lib/auth/get-session");
  const session = await getSession();
  if (!session) redirect("/?portal=partner");
  if (!canAccessPortal("partner", session.user.role)) {
    redirect("/?portal=partner&error=This+account+does+not+have+Partner+access.");
  }

  return children;
}
