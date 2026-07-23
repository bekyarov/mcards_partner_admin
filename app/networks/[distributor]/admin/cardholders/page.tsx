import { DistributorOperationalPage } from '@/components/admin/distributor-operational-page';

export default async function DistributorCardholdersPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor } = await params;
  return (
    <DistributorOperationalPage
      description="Mapped cardholders with locally authorized PII projection, source, and freshness."
      organizationId={distributor}
      permission="distributor.cardholders.read"
      surfaces={['cardholders']}
      title="Cardholders"
    />
  );
}
