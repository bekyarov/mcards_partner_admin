import { redirect } from "next/navigation";
import { WorkspaceProvider } from "@/components/auth/workspace-provider";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";

export default async function NetworkAdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ distributor: string }>;
}) {
  if (!AUTH_ENABLED) return children;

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
      {children}
    </WorkspaceProvider>
  );
}
