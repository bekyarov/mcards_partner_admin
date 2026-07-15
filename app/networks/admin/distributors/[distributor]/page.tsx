import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronRight,
  CreditCard,
  ExternalLink,
  Globe2,
  Grid3X3,
  Mail,
  Palette,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { DistributorDetailTabs } from "@/components/admin/distributor-detail-tabs";
import { TransactionsManager } from "@/components/admin/transactions-manager";
import { CardholdersManager } from "@/components/distributor/cardholders-manager";
import { DistributorLaunchOverview } from "@/components/distributor/distributor-launch-overview";
import { Button } from "@/components/ui/button";
import { AdminFrame } from "@/components/admin/admin-frame";
import { CardPreview } from "@/components/shared/card-preview";
import { StatusBadge } from "@/components/shared/status-badge";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { routes } from "@/lib/network-builder/routes";
import {
  getAppConfigForDistributor,
  getCardForDistributor,
  getCardholdersForDistributor,
  getDistributorBySlug,
  getFeaturesForDistributor,
  getInvitationForDistributor,
  getNetwork,
  getTransactionsForDistributor,
} from "@/lib/network-builder/service";

export default function DistributorDetailPage({ params }: { params: Promise<{ distributor: string }> }) {
  return <DistributorDetail params={params} />;
}

async function DistributorDetail({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();

  const network = getNetwork();
  const card = getCardForDistributor(distributor.id);
  const appConfig = getAppConfigForDistributor(distributor.id);
  const invitation = getInvitationForDistributor(distributor.id);
  const features = getFeaturesForDistributor();
  const cardholders = getCardholdersForDistributor(distributor.id);
  const transactions = getTransactionsForDistributor(distributor.id);
  const profile = getDistributorVerticalProfile(distributor.type);

  if (!card || !appConfig) notFound();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Distributor oversight"
      title={distributor.name}
      preferProvidedTitle
      breadcrumbs={<nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-zinc-500"><Link className="hover:text-zinc-950" href={routes.distributors}>Distributors</Link><ChevronRight className="size-3.5" /><span className="text-zinc-700">{distributor.name}</span></nav>}
      description={`/${distributor.slug} · ${distributor.type}. Inspect setup, invitation status, entitlements, and public surfaces.`}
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
          <Button asChild>
            <Link href={routes.distributorAdmin(distributor.slug)}>Open distributor admin</Link>
          </Button>
        </>
      )}
    >
      <div className="space-y-6">
        <DistributorLaunchOverview adminHref={routes.distributorAdmin(distributor.slug)} appConfig={appConfig} card={card} distributor={distributor} previewOnly tasks={[
          { title: "Landing", description: "", href: routes.distributorLandingEditor(distributor.slug), action: "", complete: true, icon: "layout" },
          { title: "Campaign", description: "", href: routes.distributorCampaigns(distributor.slug), action: "", complete: false, icon: "campaign" },
        ]} />
      </div>
      <div className="mt-8">
      <DistributorDetailTabs panels={{
        transactions: <TransactionsManager cardholders={cardholders} distributors={[distributor]} transactions={transactions} />,
        cardholders: <CardholdersManager distributor={distributor} initialCardholders={cardholders} memberPlural={profile.memberPlural} memberSingular={profile.memberSingular} />,
        benefits: <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
          <section className="rounded-lg border bg-white p-5">
            <div className="flex items-start justify-between gap-4"><div><h2 className="font-semibold">{card.name}</h2><p className="mt-1 text-sm text-zinc-500">Card terms and member-facing benefits</p></div><StatusBadge status={card.publishedAt ? "active" : "draft"} /></div>
            <dl className="mt-6 grid gap-4"><BenefitDetail label="Expiry and renewal" value={card.terms.expiry} /><BenefitDetail label="Redemption" value={card.terms.redemption} /><BenefitDetail label="Additional terms" value={card.terms.notes} /></dl>
          </section>
          <section className="rounded-lg border bg-white p-5"><h2 className="font-semibold">Included capabilities</h2><p className="mt-1 text-sm text-zinc-500">Benefits available to this distributor’s cardholders.</p><div className="mt-5 grid gap-3">{features.map((feature) => <div className="flex items-start gap-3 rounded-md border p-3" key={feature.key}><ShieldCheck className={`mt-0.5 size-4 shrink-0 ${feature.entitled ? "text-emerald-700" : "text-zinc-300"}`} /><div><p className="text-sm font-medium">{feature.label}</p><p className="mt-1 text-sm leading-5 text-zinc-500">{feature.description}</p></div></div>)}</div></section>
        </div>,
        configuration: <section className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
          <div className="space-y-4">
            <div className="rounded-md border bg-white p-4">
              <h2 className="font-semibold">Card setup</h2>
              <div className="mt-4">
                <CardPreview card={card} />
              </div>
            </div>
            <div className="rounded-md border bg-white p-4">
              <h2 className="font-semibold">Owner invitation</h2>
              <p className="mt-2 text-sm text-zinc-600">{distributor.ownerEmail}</p>
              <div className="mt-4 rounded-md border bg-zinc-50 p-3 text-sm">
                {invitation ? (
                  <p>Status: <span className="font-medium">{invitation.status}</span> · expires {invitation.expiresAt}</p>
                ) : (
                  <p>No invitation has been sent yet.</p>
                )}
              </div>
              <Button className="mt-4 w-full">
                <Mail className="size-4" />
                Send invitation
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-md border bg-white p-4">
              <h2 className="font-semibold">Entitled features</h2>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {features.map((feature) => (
                  <div key={feature.key} className="rounded-md border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{feature.label}</p>
                        <p className="mt-1 text-sm text-zinc-500">{feature.description}</p>
                      </div>
                      <ShieldCheck className={`size-4 ${feature.entitled ? "text-emerald-700" : "text-zinc-300"}`} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-md border bg-white p-4">
              <h2 className="font-semibold">Public app and landing config</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
                Partner Admin can inspect and keep refining distributor-facing surfaces after provisioning.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <InlineSetupLink href={routes.distributorCard(distributor.slug)} icon={CreditCard} label="Card design" />
                <InlineSetupLink href={routes.distributorLandingEditor(distributor.slug)} icon={Palette} label="Website editor" />
                <InlineSetupLink href={routes.distributorFeatures(distributor.slug)} icon={Grid3X3} label="App marketplace" />
                <InlineSetupLink href={routes.distributorApp(distributor.slug)} icon={Globe2} label="App preview" />
              </div>
            </div>
          </div>
        </section>,
      }} />
      </div>
    </AdminFrame>
  );
}

function BenefitDetail({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md bg-zinc-50 p-4"><dt className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{label}</dt><dd className="mt-2 text-sm leading-6 text-zinc-700">{value}</dd></div>;
}

function InlineSetupLink({ href, icon: Icon, label }: { href: string; icon: LucideIcon; label: string }) {
  return (
    <Link className="inline-flex h-10 items-center justify-between gap-3 rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-950 hover:border-zinc-400" href={href}>
      <span className="inline-flex items-center gap-2">
        <Icon className="size-4 text-zinc-500" />
        {label}
      </span>
      <ChevronRight className="size-4 text-zinc-400" />
    </Link>
  );
}
