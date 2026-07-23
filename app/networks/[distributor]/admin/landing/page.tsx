import { DistributorGatedModulePage } from '@/components/admin/gated-admin-module';

export default async function DistributorLandingPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor } = await params;
  return <DistributorGatedModulePage capability="Distributor site editing and publication" organizationId={distributor} phase="Norma N02–N03" title="Site" />;
}
