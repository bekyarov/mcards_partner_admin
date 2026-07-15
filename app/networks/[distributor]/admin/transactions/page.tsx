import { notFound } from "next/navigation";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { ActivityLedger } from "@/components/distributor/activity-ledger";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { getDistributorBySlug, getTransactionsForDistributor } from "@/lib/network-builder/service";

export default async function DistributorTransactionsPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const profile = getDistributorVerticalProfile(distributor.type);
  const transactions = getTransactionsForDistributor(distributor.id);

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin"
      title={capitalize(profile.transactionPlural)}
      description={`Review ${profile.transactionPlural}, inspect recent activity, and prepare export workflows.`}
    >
        <AdminSection title="Ledger" description={`Filter and export ${profile.transactionPlural}.`}>
          <ActivityLedger distributor={distributor} transactions={transactions} />
        </AdminSection>
    </AdminFrame>
  );
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}
