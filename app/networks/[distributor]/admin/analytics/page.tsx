import { notFound } from "next/navigation";
import { Activity, CreditCard, TrendingUp, UsersRound } from "lucide-react";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { MetricTile } from "@/components/shared/metric-tile";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { getCardholdersForDistributor, getDistributorBySlug, getTransactionsForDistributor } from "@/lib/network-builder/service";

export default async function DistributorAnalyticsPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const profile = getDistributorVerticalProfile(distributor.type);
  const cardholders = getCardholdersForDistributor(distributor.id);
  const transactions = getTransactionsForDistributor(distributor.id);
  const volume = transactions.reduce((sum, txn) => sum + txn.amount, 0);

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin"
      title={profile.analyticsLabel}
      description={`Track ${profile.memberSingular} growth, ${profile.transactionSingular} volume, and program health at a glance.`}
    >
        <section className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <MetricTile label={capitalize(profile.memberPlural)} value={String(cardholders.length)} detail={`Current ${profile.memberPlural}`} icon={UsersRound} />
          <MetricTile label={capitalize(profile.transactionPlural)} value={String(transactions.length)} detail="Fixture period" icon={Activity} />
          <MetricTile label="Volume" value={`$${volume.toFixed(0)}`} detail="Fixture total" icon={CreditCard} />
          <MetricTile label="Growth" value="+18%" detail="Prototype trend" icon={TrendingUp} />
        </section>
        <AdminSection title="Breakdowns" className="mt-6">
          <div className="p-5 pt-0">
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {["New sign-ups", "Reward redemptions", "Wallet adds"].map((label, index) => (
              <div key={label} className="rounded-md border p-4">
                <p className="text-sm text-zinc-500">{label}</p>
                <div className="mt-4 h-24 rounded-md bg-gradient-to-t from-teal-100 to-zinc-50" style={{ opacity: 1 - index * 0.15 }} />
              </div>
            ))}
          </div>
          </div>
        </AdminSection>
    </AdminFrame>
  );
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}
