import { AdminFrame } from "@/components/admin/admin-frame";
import { TransactionsManager } from "@/components/admin/transactions-manager";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getCardholders, getDistributors, getNetwork, getTransactions } from "@/lib/network-builder/service";

export default function GroupTransactionsPage() {
  const network = getNetwork();
  const distributors = getDistributors();
  const transactions = getTransactions();
  const cardholders = getCardholders();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Transactions"
      title="Network ledger"
      description="Search and inspect transaction activity across every distributor in the network."
    >
      <TransactionsManager transactions={transactions} distributors={distributors} cardholders={cardholders} />
    </AdminFrame>
  );
}
