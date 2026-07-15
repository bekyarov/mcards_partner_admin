import { notFound } from "next/navigation";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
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
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Description</th><th className="px-4 py-3">Amount</th></tr></thead>
            <tbody className="divide-y">{transactions.map((txn) => <tr key={txn.id}><td className="px-4 py-3">{txn.createdAt}</td><td className="px-4 py-3">{txn.description}</td><td className="px-4 py-3 font-medium">{txn.currency} {txn.amount.toFixed(2)}</td></tr>)}</tbody>
          </table>
        </AdminSection>
    </AdminFrame>
  );
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}
