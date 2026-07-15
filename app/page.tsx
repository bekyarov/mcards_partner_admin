import { redirect } from "next/navigation";
import { PortalAuthScreen } from "@/components/auth/portal-auth-screen";
import { homeForRole, safeCallbackUrl } from "@/lib/auth/portals";
import { AUTH_ENABLED } from "@/lib/auth/config";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string; portal?: string }>;
}) {
  const params = await searchParams;
  const session = AUTH_ENABLED
    ? await import("@/lib/auth/get-session").then(({ getSession }) => getSession())
    : null;
  if (session) redirect(safeCallbackUrl(params.callbackUrl) ?? homeForRole(session.user.role));

  const portal = params.portal === "distributor" ? "distributor" : "partner";
  return <PortalAuthScreen portal={portal} callbackUrl={params.callbackUrl} initialError={params.error} />;
}
