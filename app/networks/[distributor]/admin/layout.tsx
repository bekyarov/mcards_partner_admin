import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/get-session";
import { canAccessPortal } from "@/lib/auth/portals";

export default async function NetworkAdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/network-admin");
  if (!canAccessPortal("network", session.user.role)) {
    redirect("/network-admin?error=This+account+does+not+have+Network+Admin+access.");
  }

  return children;
}
