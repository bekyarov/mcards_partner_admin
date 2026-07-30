import { DistributorOperationalPage } from '@/components/admin/distributor-operational-page';

export default function DistributorCardholdersPage() {
  return (
    <DistributorOperationalPage
      description="Mapped cardholders with locally authorized PII projection, source, and freshness."
      navigationKey="cardholders"
      permission="distributor.cardholders.read"
      surfaces={['cardholders']}
      title="Cardholders"
      controlPermission="platform.cardholders.manage"
    />
  );
}
