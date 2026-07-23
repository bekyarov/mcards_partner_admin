import { DistributorGatedModulePage } from '@/components/admin/gated-admin-module';

export default async function PromoteJourneysPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor } = await params;
  return <DistributorGatedModulePage capability="Communication journeys" organizationId={distributor} phase="Norma N07" title="Journeys" />;
}
