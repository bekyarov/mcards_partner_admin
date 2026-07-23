import { DistributorGatedModulePage } from '@/components/admin/gated-admin-module';

export default async function DistributorFeaturesPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor } = await params;
  return <DistributorGatedModulePage capability="Feature bundle configuration" organizationId={distributor} phase="Mensa M01–M02" title="App marketplace" />;
}
