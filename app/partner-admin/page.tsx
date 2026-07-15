import { redirect } from "next/navigation";
import { PortalAuthScreen } from "@/components/auth/portal-auth-screen";
import { getSession } from "@/lib/auth/get-session";
import { homeForRole, safeCallbackUrl } from "@/lib/auth/portals";

export default async function PartnerAdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const [session, params] = await Promise.all([getSession(), searchParams]);
  if (session) redirect(safeCallbackUrl(params.callbackUrl) ?? homeForRole(session.user.role));

  return <PortalAuthScreen portal="partner" callbackUrl={params.callbackUrl} initialError={params.error} />;
}
