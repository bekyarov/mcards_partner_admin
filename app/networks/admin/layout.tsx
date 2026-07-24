import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-frame";
import { WorkspaceProvider } from "@/components/auth/workspace-provider";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";

export default async function PartnerAdminLayout({ children }: { children: React.ReactNode }) {
  const { session, selectedWorkspace, workspaces } =
    await requirePortalWorkspace("partner");
  if (!selectedWorkspace) {
    redirect("/?portal=partner&error=This+account+does+not+have+Partner+access.");
  }

  return (
    <WorkspaceProvider
      value={{
        user: {
          id: session.user.id,
          name: session.user.name ?? null,
          email: session.user.email,
        },
        selectedWorkspace,
        workspaces,
      }}
    >
      <AdminShell
        navItems={partnerAdminNav()}
        role="partner_admin"
        scope={selectedWorkspace.name}
      >
        {children}
      </AdminShell>
    </WorkspaceProvider>
  );
}
