import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, CreditCard, ExternalLink, Globe2, UsersRound, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame } from "@/components/admin/admin-frame";
import { MetricTile } from "@/components/shared/metric-tile";
import { StatusBadge } from "@/components/shared/status-badge";
import { DistributorLaunchOverview } from "@/components/distributor/distributor-launch-overview";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { routes } from "@/lib/network-builder/routes";
import {
  getCardholdersForDistributor,
  getDistributorBySlug,
  getNetwork,
  getPrototypeStateForDistributor,
  getTransactionsForDistributor,
} from "@/lib/network-builder/service";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import { loadOrganizationSettings } from "@/modules/organizations";

export default async function DistributorAdminPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  if (AUTH_ENABLED) {
    const { session, selectedWorkspace } = await requirePortalWorkspace(
      "distributor",
      slug
    );
    if (!selectedWorkspace || selectedWorkspace.organizationId !== slug) {
      notFound();
    }
    const organization = await loadOrganizationSettings(db, {
      userId: session.user.id,
      organizationId: slug,
      organizationType: "distributor",
      requestId: crypto.randomUUID(),
    });
    return (
      <AdminFrame
        scope={organization.name}
        role="network_admin"
        navItems={distributorAdminNav(slug)}
        title="Overview"
        description="Live identity and access context for this Distributor organization."
      >
        <section className="grid gap-3 md:grid-cols-3">
          <MetricTile label="Organization status" value={organization.status} detail="Durable lifecycle state" icon={Activity} tone="teal" />
          <MetricTile label="Active roles" value={String(selectedWorkspace.roleTemplateKeys.length)} detail={selectedWorkspace.roleTemplateKeys.join(", ").replaceAll("_", " ") || "No roles"} icon={UsersRound} tone="blue" />
          <MetricTile label="Access path" value={selectedWorkspace.accessPaths.join(" + ")} detail={selectedWorkspace.governingPartnerOrganizationId ? "Includes governing Partner access" : "Direct organization membership"} icon={WalletCards} tone="slate" />
        </section>
        <div className="mt-6 rounded-lg border bg-white p-6 shadow-sm">
          <h2 className="font-semibold">Baseline administration is ready</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Team access and organization settings are backed by the production
            tenancy model. Program, card, site, and engagement modules remain
            hidden until their persisted vertical slices are connected.
          </p>
          <div className="mt-5 flex gap-3">
            {selectedWorkspace.permissionKeys.includes("distributor.members.read") ? (
              <Button asChild><Link href={routes.distributorTeam(slug)}>Manage team</Link></Button>
            ) : null}
            <Button asChild variant="outline"><Link href={routes.distributorSettings(slug)}>Organization settings</Link></Button>
          </div>
        </div>
      </AdminFrame>
    );
  }

  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const profile = getDistributorVerticalProfile(distributor.type);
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
        <DistributorLaunchOverview
          distributor={distributor}
          appConfig={prototypeState.appConfig}
          card={prototypeState.card}
          transactions={transactions}
          stats={(
            <>
              <MetricTile label="Cardholders" value={String(cardholders.length)} detail="Active fixture records" icon={UsersRound} tone="teal" />
              <MetricTile label="Transactions" value={String(transactions.length)} detail="Recent activity rows" icon={Activity} tone="blue" />
              <MetricTile label="Features" value={String(enabledFeatures)} detail="Enabled capabilities" icon={WalletCards} tone="amber" />
              <MetricTile label="Card status" value={prototypeState.card.publishedAt ? "Live" : "Draft"} detail={prototypeState.card.name} icon={CreditCard} tone="slate" />
            </>
          )}
          tasks={[
            { title: "Design and publish the card", description: "Review the card artwork, member-facing name, number treatment, and redemption terms.", href: routes.distributorCard(distributor.slug), action: "Review card", complete: Boolean(prototypeState.card.publishedAt), icon: "palette" },
            { title: "Configure the public landing page", description: "Confirm the launch message, calls to action, theme, and the content customers see before signup.", href: routes.distributorLandingEditor(distributor.slug), action: "Edit landing", complete: Boolean(prototypeState.appConfig.publishedAt), icon: "layout" },
            { title: `Prepare ${profile.memberPlural.toLowerCase()}`, description: "Review signup fields and make sure your audience is ready to receive invitations.", href: routes.distributorCardholders(distributor.slug), action: `View ${profile.memberPlural.toLowerCase()}`, complete: cardholders.length > 0, icon: "users" },
            { title: "Set up the first campaign", description: "Create the welcome or launch campaign that introduces the program to your audience.", href: routes.distributorCampaigns(distributor.slug), action: "Create campaign", complete: false, icon: "campaign" },
            { title: "Check app features and wallet", description: "Choose the modules customers can use and verify the wallet assets for launch.", href: routes.distributorFeatures(distributor.slug), action: "Review features", complete: enabledFeatures > 0, icon: "settings" },
          ]}
        />
    </AdminFrame>
  );
}
