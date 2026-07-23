import { redirect } from "next/navigation";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { canEnterPortalAudience } from "@/lib/auth/portals";

export default async function CardholderAppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ distributor: string }>;
}) {
  if (!AUTH_ENABLED) return children;

  const { getSession } = await import("@/lib/auth/get-session");
  const session = await getSession();
  if (!session) redirect("/");
  // N05 introduces verified person-to-user bindings. Until then, an admin
  // session is never treated as a cardholder identity.
  if (
    !canEnterPortalAudience({
      audience: "cardholder",
      accessibleOrganizationCount: 0,
      activeCardholderBindingCount: 0,
    })
  ) {
    const { distributor } = await params;
    redirect(`/networks/${encodeURIComponent(distributor)}/sign-up`);
  }

  return children;
}
