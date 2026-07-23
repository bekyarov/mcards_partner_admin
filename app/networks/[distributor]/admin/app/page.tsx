import { DistributorGatedModulePage } from '@/components/admin/gated-admin-module';

export default async function DistributorAppPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor } = await params;
  return <DistributorGatedModulePage capability="Cardholder app composition" organizationId={distributor} phase="Mensa M01 and Norma N08" title="App" />;
}
