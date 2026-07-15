import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { PromoteHub } from "@/components/distributor/promote-hub";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import {
  getCardholdersForDistributor,
  getDistributorBySlug,
  getTransactionsForDistributor,
} from "@/lib/network-builder/service";

export default async function DistributorPromotePage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();

  const cardholders = getCardholdersForDistributor(distributor.id);
  const transactions = getTransactionsForDistributor(distributor.id);
  const payingCardholders = new Set(transactions.map((transaction) => transaction.cardholderId).filter(Boolean)).size;

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      title="Promote"
      description="Turn your audience into active cardholders with lists, campaigns, and automated journeys."
    >
      <PromoteHub
        distributorName={distributor.name}
        distributorSlug={distributor.slug}
        cardholderCount={cardholders.length}
        payingCardholderCount={payingCardholders || Math.max(1, Math.floor(cardholders.length * 0.58))}
      />
    </AdminFrame>
  );
}
