import { DistributorOperationalPage } from '@/components/admin/distributor-operational-page';

export default async function DistributorCardPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor } = await params;
  return (
    <DistributorOperationalPage
      description="Read-only mapped programs, issued cards, payment accounts, and gateways. Styling writes remain gated."
      organizationId={distributor}
      permission="distributor.cardholders.read"
      surfaces={['cards']}
      title="Cards & accounts"
    />
  );
}
