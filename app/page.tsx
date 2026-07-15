import { redirect } from "next/navigation";
import { PortalAuthScreen } from "@/components/auth/portal-auth-screen";
import { getSession } from "@/lib/auth/get-session";
import { homeForRole, safeCallbackUrl } from "@/lib/auth/portals";
import { AUTH_ENABLED } from "@/lib/auth/config";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string; portal?: string }>;
}) {
  const [session, params] = await Promise.all([AUTH_ENABLED ? getSession() : null, searchParams]);
  if (session) redirect(safeCallbackUrl(params.callbackUrl) ?? homeForRole(session.user.role));

  const portal = params.portal === "distributor" ? "distributor" : "partner";
  return <PortalAuthScreen portal={portal} callbackUrl={params.callbackUrl} initialError={params.error} />;
}
