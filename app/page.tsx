import { redirect } from "next/navigation";
import { PortalAuthScreen } from "@/components/auth/portal-auth-screen";
import { safeCallbackUrl } from "@/lib/auth/portals";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { db } from "@/lib/db";
import { listAccessibleWorkspaces } from "@/modules/identity-access/application/accessible-workspaces";
import { organizationAdminPath } from "@/modules/identity-access/application/organization-selection";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string; portal?: string }>;
}) {
  const params = await searchParams;
  const session = AUTH_ENABLED
    ? await import("@/lib/auth/get-session").then(({ getSession }) => getSession())
    : null;
  if (session) {
    const callbackUrl = safeCallbackUrl(params.callbackUrl);
    if (callbackUrl) redirect(callbackUrl);

    const workspaces = await listAccessibleWorkspaces(db, session.user.id);
    const requestedType =
      params.portal === "distributor" ? "distributor" : "partner";
    const requestedWorkspaces = workspaces.filter(
      ({ type }) => type === requestedType
    );

    if (requestedWorkspaces.length === 1) {
      const workspace = requestedWorkspaces[0];
      redirect(organizationAdminPath(workspace.type, workspace.organizationId));
    }

    redirect(`/workspaces?portal=${requestedType}`);
  }

  const portal = params.portal === "distributor" ? "distributor" : "partner";
  return <PortalAuthScreen portal={portal} callbackUrl={params.callbackUrl} initialError={params.error} />;
}
