import { DistributorGatedModulePage } from '@/components/admin/gated-admin-module';

export default async function DistributorPromotePage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor } = await params;
  return <DistributorGatedModulePage capability="Audience and promotion operations" organizationId={distributor} phase="Norma N04 and N06–N07" title="Promote" />;
}
