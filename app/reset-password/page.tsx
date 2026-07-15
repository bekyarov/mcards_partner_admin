import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import type { Portal } from "@/lib/auth/portals";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; portal?: string }>;
}) {
  const params = await searchParams;
  const portal: Portal = params.portal === "partner" || params.portal === "network" ? params.portal : "user";

  return <ResetPasswordForm token={params.token} portal={portal} />;
}
