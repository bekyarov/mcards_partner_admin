import { DistributorGatedModulePage } from '@/components/admin/gated-admin-module';

export default async function PromoteCampaignsPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor } = await params;
  return <DistributorGatedModulePage capability="Audience campaign operations" organizationId={distributor} phase="Norma N06–N07" title="Promote campaigns" />;
}
