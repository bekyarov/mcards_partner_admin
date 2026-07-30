import { DistributorOperationalPage } from '@/components/admin/distributor-operational-page';

export default function DistributorCampaignsPage() {
  return (
    <DistributorOperationalPage
      description="Read-only provider campaign activity for mapped programs. Authoring remains gated to Norma."
      navigationKey="campaigns"
      permission="distributor.campaigns.read"
      surfaces={['campaigns']}
      title="Campaigns"
    />
  );
}
