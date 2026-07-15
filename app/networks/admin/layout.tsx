import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/get-session";
import { canAccessPortal } from "@/lib/auth/portals";

export default async function PartnerAdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/partner-admin");
  if (!canAccessPortal("partner", session.user.role)) {
    redirect("/partner-admin?error=This+account+does+not+have+Partner+Admin+access.");
  }

  return children;
}
