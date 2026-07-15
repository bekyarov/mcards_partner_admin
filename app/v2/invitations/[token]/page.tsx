import { notFound } from "next/navigation";
import { InvitationClaimFlow } from "@/components/v2/admin/invitation-claim-flow";
import { getCardForDistributor, getDistributors, getInvitationByToken } from "@/lib/v2/service";

export default async function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invitation = getInvitationByToken(token);
  if (!invitation) notFound();
  const distributor = getDistributors().find((item) => item.id === invitation.distributorId);
  if (!distributor) notFound();
  const card = getCardForDistributor(distributor.id);
  if (!card) notFound();

  return <InvitationClaimFlow invitation={invitation} distributor={distributor} card={card} />;
}
