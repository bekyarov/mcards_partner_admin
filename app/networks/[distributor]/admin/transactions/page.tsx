import { DistributorOperationalPage } from '@/components/admin/distributor-operational-page';

export default async function DistributorTransactionsPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor } = await params;
  return (
    <DistributorOperationalPage
      description="Bounded mapped transaction, location, terminal, and merchant-reference reads."
      organizationId={distributor}
      navigationKey="activity"
      permission="distributor.transactions.read"
      surfaces={['transactions', 'merchants']}
      title="Activity"
    />
  );
}
