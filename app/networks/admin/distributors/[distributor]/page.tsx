import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  ChevronRight,
  CreditCard,
  ExternalLink,
  Globe2,
  Grid3X3,
  Mail,
  Palette,
  Send,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame } from "@/components/admin/admin-frame";
import { CardPreview } from "@/components/shared/card-preview";
import { StatusBadge } from "@/components/shared/status-badge";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { routes } from "@/lib/network-builder/routes";
import {
  getAppConfigForDistributor,
  getCardForDistributor,
  getDistributorBySlug,
  getFeaturesForDistributor,
  getInvitationForDistributor,
  getNetwork,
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

  if (!card || !appConfig) notFound();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Distributor oversight"
      title={distributor.name}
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
        <section className="grid gap-4 md:grid-cols-3">
          <DistributorActionCard
            description="Open the distributor operator workspace and continue setup from their side."
            href={routes.distributorAdmin(distributor.slug)}
            icon={ShieldCheck}
            title="Open distributor admin"
          />
          <DistributorActionCard
            description="Review the generated public distributor website before sharing it."
            href={routes.distributorLanding(distributor.slug)}
            icon={Globe2}
            title="View website"
            external
          />
          <DistributorActionCard
            description="Open the launch checklist, invite handoff, and promotion tasks."
            href={routes.distributorPromote(distributor.slug)}
            icon={Send}
            title="Continue launch setup"
          />
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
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
        </section>
    </AdminFrame>
  );
}

function DistributorActionCard({
  description,
  external = false,
  href,
  icon: Icon,
  title,
}: {
  description: string;
  external?: boolean;
  href: string;
  icon: LucideIcon;
  title: string;
}) {
  return (
    <Link className="group rounded-lg border border-zinc-200 bg-white p-5 shadow-sm shadow-zinc-200/70 transition hover:border-zinc-400" href={href}>
      <div className="flex items-start justify-between gap-4">
        <span className="grid size-10 place-items-center rounded-md bg-zinc-950 text-white">
          <Icon className="size-5" />
        </span>
        {external ? <ExternalLink className="size-4 text-zinc-400 group-hover:text-zinc-950" /> : <ArrowRight className="size-4 text-zinc-400 group-hover:text-zinc-950" />}
      </div>
      <h3 className="mt-4 font-semibold text-zinc-950">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-zinc-500">{description}</p>
    </Link>
  );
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
