import { DistributorOperationalPage } from '@/components/admin/distributor-operational-page';

export default function DistributorTransactionsPage() {
  return (
    <DistributorOperationalPage
      description="Bounded mapped transaction, location, terminal, and merchant-reference reads."
      navigationKey="activity"
      permission="distributor.transactions.read"
      surfaces={['transactions', 'merchants']}
      title="Activity"
    />
  );
}
