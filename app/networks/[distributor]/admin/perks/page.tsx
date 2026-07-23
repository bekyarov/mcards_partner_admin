import { DistributorOperationalPage } from '@/components/admin/distributor-operational-page';

export default async function DistributorPerksPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor } = await params;
  return (
    <DistributorOperationalPage
      description="Mapped currency, balances, restrictions, and read-only round-up state. Configuration writes remain disabled."
      organizationId={distributor}
      permission="distributor.transactions.read"
      surfaces={['currency', 'round-ups']}
      title="Currency & round-ups"
    />
  );
}
