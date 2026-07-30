import { DistributorOperationalPage } from '@/components/admin/distributor-operational-page';

export default async function DistributorCampaignsPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor } = await params;
  return (
    <DistributorOperationalPage
      description="Read-only provider campaign activity for mapped programs. Authoring remains gated to Norma."
      organizationId={distributor}
      navigationKey="campaigns"
      permission="distributor.campaigns.read"
      surfaces={['campaigns']}
      title="Campaigns"
    />
  );
}
