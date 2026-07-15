import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, CreditCard, ExternalLink, Globe2, UsersRound, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame } from "@/components/admin/admin-frame";
import { MetricTile } from "@/components/shared/metric-tile";
import { StatusBadge } from "@/components/shared/status-badge";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { routes } from "@/lib/network-builder/routes";
import {
  getCardholdersForDistributor,
  getDistributorBySlug,
  getNetwork,
  getPrototypeStateForDistributor,
  getTransactionsForDistributor,
} from "@/lib/network-builder/service";

export default async function DistributorAdminPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const network = getNetwork();
  const prototypeState = getPrototypeStateForDistributor(distributor.id);
  if (!prototypeState) notFound();
  const cardholders = getCardholdersForDistributor(distributor.id);
  const transactions = getTransactionsForDistributor(distributor.id);
  const enabledFeatures = prototypeState.features.filter((feature) => feature.enabled).length;

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin Portal"
      title={distributor.name}
      description={`Part of ${network.name}. Use this workspace to launch, operate, and inspect the distributor card program.`}
      actions={(
        <>
          <StatusBadge status={distributor.status} />
          <Button asChild variant="outline">
            <Link href={routes.distributorLanding(distributor.slug)}>
              <Globe2 className="size-4" />
              Public landing
              <ExternalLink className="size-4" />
            </Link>
          </Button>
        </>
      )}
    >
        <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <MetricTile label="Cardholders" value={String(cardholders.length)} detail="Active fixture records" icon={UsersRound} tone="teal" />
          <MetricTile label="Transactions" value={String(transactions.length)} detail="Recent activity rows" icon={Activity} tone="blue" />
          <MetricTile label="Features" value={String(enabledFeatures)} detail="Enabled capabilities" icon={WalletCards} tone="amber" />
          <MetricTile label="Card status" value={prototypeState.card.publishedAt ? "Live" : "Draft"} detail={prototypeState.card.name} icon={CreditCard} tone="slate" />
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
            <div className="border-b border-zinc-200 bg-zinc-50/80 px-5 py-4">
              <h2 className="font-semibold">Next actions</h2>
              <p className="mt-1 text-sm text-zinc-500">Common setup and growth tasks.</p>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Link href={routes.distributorCard(distributor.slug)} className="mx-5 rounded-md border border-zinc-200 bg-zinc-50/50 p-4 hover:bg-white hover:shadow-sm md:mx-0 md:ml-5">
                <p className="font-medium">Update card design</p>
                <p className="mt-1 text-sm text-zinc-500">Edit card visuals and terms.</p>
              </Link>
              <Link href={routes.distributorLandingEditor(distributor.slug)} className="mx-5 rounded-md border border-zinc-200 bg-zinc-50/50 p-4 hover:bg-white hover:shadow-sm md:mx-0 md:mr-5">
                <p className="font-medium">Configure landing</p>
                <p className="mt-1 text-sm text-zinc-500">Tune public copy and app theme.</p>
              </Link>
              <Link href={routes.distributorCampaigns(distributor.slug)} className="mx-5 rounded-md border border-zinc-200 bg-zinc-50/50 p-4 hover:bg-white hover:shadow-sm md:mx-0 md:mb-5 md:ml-5">
                <p className="font-medium">Create campaigns</p>
                <p className="mt-1 text-sm text-zinc-500">Target and activate supporters.</p>
              </Link>
              <Link href={routes.distributorPromotionCampaigns(distributor.slug)} className="mx-5 mb-5 rounded-md border border-zinc-200 bg-zinc-50/50 p-4 hover:bg-white hover:shadow-sm md:mx-0 md:mr-5">
                <p className="font-medium">Send a promotion</p>
                <p className="mt-1 text-sm text-zinc-500">Launch email, SMS, and push campaigns.</p>
              </Link>
            </div>
          </div>

          <aside className="rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/70">
            <div className="border-b border-zinc-200 bg-zinc-50/80 px-5 py-4">
              <h2 className="font-semibold">Recent transactions</h2>
              <p className="mt-1 text-sm text-zinc-500">Latest activity from this distributor.</p>
            </div>
            <div className="space-y-3 p-5">
              {transactions.map((transaction) => (
                <div key={transaction.id} className="rounded-md border border-zinc-200 bg-zinc-50/60 p-3 text-sm">
                  <p className="font-medium">{transaction.description}</p>
                  <p className="mt-1 text-zinc-500">{transaction.currency} {transaction.amount.toFixed(2)} · {transaction.createdAt}</p>
                </div>
              ))}
            </div>
          </aside>
        </section>
    </AdminFrame>
  );
}
