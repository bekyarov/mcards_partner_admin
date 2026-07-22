import { redirect } from "next/navigation";
import { WorkspaceProvider } from "@/components/auth/workspace-provider";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";

export default async function PartnerAdminLayout({ children }: { children: React.ReactNode }) {
  if (!AUTH_ENABLED) return children;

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
      {children}
    </WorkspaceProvider>
  );
}
