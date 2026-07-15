import { AdminFrame, AdminSection } from "@/components/v2/admin/admin-frame";
import { groupAdminNav } from "@/lib/v2/admin-navigation";
import { getDistributors, getNetwork, getTransactionsForDistributor } from "@/lib/v2/service";

export default function GroupTransactionsPage() {
  const network = getNetwork();
  const distributors = getDistributors();
  const rows = distributors.flatMap((distributor) =>
    getTransactionsForDistributor(distributor.id).map((transaction) => ({ ...transaction, distributorName: distributor.name })),
  );

  return (
    <AdminFrame
      scope={network.name}
      role="group_admin"
      navItems={groupAdminNav()}
      eyebrow="Transactions"
      title="Network ledger"
      description="Network-wide transaction visibility across distributors."
    >
      <AdminSection title="Transactions" description="Cross-distributor fixture ledger.">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
            <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Distributor</th><th className="px-4 py-3">Description</th><th className="px-4 py-3">Amount</th></tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-3">{row.createdAt}</td>
                <td className="px-4 py-3">{row.distributorName}</td>
                <td className="px-4 py-3">{row.description}</td>
                <td className="px-4 py-3 font-medium">{row.currency} {row.amount.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminSection>
    </AdminFrame>
  );
}
