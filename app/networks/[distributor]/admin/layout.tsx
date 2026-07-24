import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-frame";
import { WorkspaceProvider } from "@/components/auth/workspace-provider";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";

export default async function NetworkAdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ distributor: string }>;
}) {
  const { distributor: organizationId } = await params;
  const { session, selectedWorkspace, workspaces } =
    await requirePortalWorkspace("distributor", organizationId);
  if (!selectedWorkspace || selectedWorkspace.organizationId !== organizationId) {
    redirect("/?portal=distributor&error=This+account+does+not+have+Distributor+access.");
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
        navItems={distributorAdminNav(organizationId)}
        role="network_admin"
        scope={selectedWorkspace.name}
      >
        {children}
      </AdminShell>
    </WorkspaceProvider>
  );
}
