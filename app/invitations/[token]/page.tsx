import { notFound } from 'next/navigation';
import { InvitationClaimFlow } from '@/components/admin/invitation-claim-flow';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadInvitationClaim } from '@/modules/identity-access/application/invitations/load-invitation-claim';

export const dynamic = 'force-dynamic';

export default async function InvitationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const session = await getSession();
  const invitation = await loadInvitationClaim(db, {
    token,
    currentUserId: session?.user.id,
  });
  if (!invitation) notFound();

  return (
    <InvitationClaimFlow
      invitation={invitation}
      signedInEmail={session?.user.email ?? null}
      token={token}
    />
  );
}
