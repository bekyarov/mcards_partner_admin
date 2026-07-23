import { AdminFrame } from "@/components/admin/admin-frame";
import {
  PaygraphExplorer,
  type PaygraphActivitySummary,
} from "@/components/admin/paygraph-explorer";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import {
  getDistributors,
  getMerchants,
  getNetwork,
  getPaygraphParticipants,
  getTransactions,
} from "@/lib/network-builder/service";

export default function PaygraphPage() {
  const network = getNetwork();
  const distributors = getDistributors();
  const allTransactions = getTransactions();
  const allParticipants = getPaygraphParticipants();
  const allMerchants = getMerchants();
  const deferredDistributorId = "dist-home-depot";
  const activity: PaygraphActivitySummary[] = distributors.map(
    (distributor) => {
      const transactions = allTransactions.filter(
        (transaction) => transaction.distributorId === distributor.id,
      );
      return {
        distributorId: distributor.id,
        transactionCount: transactions.length,
        participantCount: new Set(
          transactions.map((transaction) => transaction.cardholderId),
        ).size,
        merchantCount: new Set(
          transactions.map((transaction) => transaction.merchantId),
        ).size,
        volume: transactions.reduce(
          (sum, transaction) => sum + transaction.amount,
          0,
        ),
        currency: transactions[0]?.currency ?? "USD",
        datasetBaseUrl:
          distributor.id === deferredDistributorId
            ? "/data/paygraph/home-depot-card"
            : undefined,
      };
    },
  );

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      title="Paygraph"
      description="Turn anonymized commerce relationships into partner growth opportunities."
      preferProvidedTitle
    >
      <PaygraphExplorer
        distributors={distributors}
        transactions={allTransactions.filter(
          (transaction) =>
            transaction.distributorId !== deferredDistributorId,
        )}
        participants={allParticipants.filter(
          (participant) =>
            participant.distributorId !== deferredDistributorId,
        )}
        merchants={allMerchants.filter(
          (merchant) => merchant.distributorId !== deferredDistributorId,
        )}
        activity={activity}
      />
    </AdminFrame>
  );
}
