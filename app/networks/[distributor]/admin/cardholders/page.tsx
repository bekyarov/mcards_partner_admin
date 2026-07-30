import { DistributorOperationalPage } from '@/components/admin/distributor-operational-page';
import { OperationalCardholderControls } from '@/components/admin/operational-cardholder-controls';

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
      navigationKey="cardholders"
      permission="distributor.cardholders.read"
      surfaces={['cardholders']}
      title="Cardholders"
      controlPermission="platform.cardholders.manage"
      controls={<OperationalCardholderControls organizationId={distributor} />}
    />
  );
}
