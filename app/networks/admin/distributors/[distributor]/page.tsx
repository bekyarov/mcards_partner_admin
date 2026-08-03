import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChevronRight,
  CreditCard,
  ExternalLink,
  Globe2,
  Grid3X3,
  Palette,
  Settings2,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import {
  AdminContentLoading,
  PartnerAdminPageFrame,
} from "@/components/admin/admin-page-frame";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { DistributorDetailTabs } from "@/components/admin/distributor-detail-tabs";
import { AgencyFeatureManager } from "@/components/admin/agency-feature-manager";
import { LyraReadConsole } from "@/components/admin/lyra-read-console";
import {
  DistributorProgramCardPreview,
  DistributorProgramLaunchOverview,
} from "@/components/admin/distributor-program-presentation";
import { StatusBadge } from "@/components/shared/status-badge";
import { DistributorPipelineStageBadge } from "@/components/shared/distributor-pipeline-stage-badge";
import { Button } from "@/components/ui/button";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { distributorConfigurationDefaults } from "@/lib/network-builder/configuration-defaults";
import {
  appPresentation,
  cardPresentation,
  configurationDocument,
  distributorPresentation,
  isConfigurationPublished,
  type ConfigurationWorkspace,
} from "@/lib/network-builder/live-distributor-presentation";
import { routes } from "@/lib/network-builder/routes";
import {
  loadOrganizationSettings,
  loadPartnerOrganizationManagement,
  type GovernedDistributor,
} from "@/modules/organizations";
import {
  loadAgencyFeaturePolicies,
  loadConfigurationWorkspace,
  loadDistributorAppMarketplace,
  type ConfigurationKind,
} from "@/modules/program-config";
import { loadDistributorFeatureBundle } from "@/modules/integrations-mcards";

export default function DistributorDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ distributor: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <PartnerAdminPageFrame
          description="Inspecting live setup, configuration, and provider activity."
          title="Distributor details"
        >
          <AdminContentLoading
            label="Loading Distributor details…"
            variant="cards"
          />
        </PartnerAdminPageFrame>
      }
    >
      <DistributorDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function DistributorDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ distributor: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { distributor: distributorId } = await params;
  const requestedTab = (await searchParams).tab;
  const activeTab = [
    "transactions",
    "cardholders",
    "benefits",
    "features",
    "configuration",
  ].includes(requestedTab ?? "")
    ? requestedTab as "transactions" | "cardholders" | "benefits" | "features" | "configuration"
    : "transactions";
  const { session, selectedWorkspace } =
    await requirePortalWorkspace("partner");
  if (!selectedWorkspace) notFound();

  const model = await loadPartnerOrganizationManagement(db, {
    userId: session.user.id,
    partnerOrganizationId: selectedWorkspace.organizationId,
    requestId: crypto.randomUUID(),
  });
  const governedDistributor = model.distributors.find(
    ({ id }) => id === distributorId
  );
  if (!governedDistributor) notFound();

  const [organization, configuration] = await Promise.all([
    loadOrganizationSettings(db, {
      userId: session.user.id,
      organizationId: distributorId,
      organizationType: "distributor",
      requestId: crypto.randomUUID(),
    }),
    loadConfigurationWorkspace(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      requestId: crypto.randomUUID(),
    }),
  ]);
  const [featurePolicy, marketplace] = activeTab === "features"
    ? await Promise.all([
        loadAgencyFeaturePolicies(db, {
          userId: session.user.id,
          partnerOrganizationId: selectedWorkspace.organizationId,
          distributorOrganizationId: distributorId,
          requestId: crypto.randomUUID(),
        }),
        loadDistributorAppMarketplace(db, {
          userId: session.user.id,
          distributorOrganizationId: distributorId,
          requestId: crypto.randomUUID(),
        }),
      ])
    : [null, null];
  let providerFeatures: Array<{ assigned: boolean; bundled: boolean; featureKey: string }> = [];
  let mappedCardCount = 0;
  let providerError: string | null = null;
  if (activeTab === "features") try {
    const bundle = await loadDistributorFeatureBundle(db, {
      userId: session.user.id,
      distributorOrganizationId: distributorId,
      requestId: crypto.randomUUID(),
    });
    mappedCardCount = bundle.cardIds.length;
    providerFeatures = bundle.catalog.flatMap((feature) =>
      feature.featureKey
        ? [{ assigned: feature.assigned, bundled: feature.bundled, featureKey: feature.featureKey }]
        : []
    );
  } catch {
    providerError = "mCards state is unavailable until the provider connection, reviewed hierarchy mapping, cards, and feature links are ready.";
  }
  const defaults = distributorConfigurationDefaults(organization);
  const brand = configurationDocument(
    configuration,
    "brand",
    defaults.brand
  );
  const cardProduct = configurationDocument(
    configuration,
    "card_product",
    defaults.card_product
  );
  const appComposition = configurationDocument(
    configuration,
    "app_composition",
    defaults.app_composition
  );
  const distributor = distributorPresentation(
    distributorId,
    organization,
    governedDistributor.verticalKey,
    brand,
    governedDistributor.createdAt
  );
  const cardPublished = isConfigurationPublished(
    configuration,
    "card_product"
  );
  const card = cardPresentation(
    distributorId,
    organization.name,
    cardProduct,
    cardPublished
  );
  const appConfig = appPresentation(
    distributor,
    brand,
    appComposition,
    isConfigurationPublished(configuration, "app_composition")
  );

  return (
    <AdminFrame
      actions={
        <>
          <DistributorPipelineStageBadge
            stage={governedDistributor.pipelineStage}
          />
          <Button asChild variant="outline">
            <Link
              href={routes.distributorLanding(distributorId)}
              rel="noreferrer"
              target="_blank"
            >
              <Globe2 className="size-4" />
              Public landing
              <ExternalLink className="size-4" />
            </Link>
          </Button>
          {governedDistributor.status === "active" ? (
            <Button asChild>
              <Link href={routes.distributorAdmin(distributorId)}>
                Open distributor admin
              </Link>
            </Button>
          ) : null}
        </>
      }
      breadcrumbs={
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-sm text-zinc-500"
        >
          <Link className="hover:text-zinc-950" href={routes.distributors}>
            Distributors
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="text-zinc-700">{governedDistributor.name}</span>
        </nav>
      }
      description={`/${governedDistributor.slug} · ${governedDistributor.vertical}. Inspect setup, configuration, governance, and live provider activity.`}
      navItems={partnerAdminNav()}
      preferProvidedTitle
      role="partner_admin"
      scope={model.partner.name}
      title={governedDistributor.name}
    >
      <DistributorProgramLaunchOverview
        adminHref={routes.distributorAdmin(distributorId)}
        appConfig={appConfig}
        card={card}
        distributor={distributor}
        organizationId={distributorId}
        previewOnly
        tasks={[
          {
            title: "Landing",
            description: "",
            href: routes.distributorLandingEditor(distributorId),
            action: "",
            complete: isConfigurationPublished(configuration, "brand"),
            icon: "layout",
          },
          {
            title: "Campaign",
            description: "",
            href: routes.distributorCampaigns(distributorId),
            action: "",
            complete: false,
            icon: "campaign",
          },
        ]}
      />

      <div className="mt-8">
        <DistributorDetailTabs
          initialTab={activeTab}
          panels={{
            transactions: (
              <LyraReadConsole
                organizationId={distributorId}
                organizationName={governedDistributor.name}
                surfaces={["transactions"]}
              />
            ),
            cardholders: (
              <LyraReadConsole
                labelOverrides={{ cardholders: "Cardholders" }}
                organizationId={distributorId}
                organizationName={governedDistributor.name}
                surfaces={["cardholders"]}
              />
            ),
            benefits: (
              <BenefitsPanel
                card={card}
                configuration={configuration}
                published={cardPublished}
              />
            ),
            features: (
              featurePolicy && marketplace ? (
                <AgencyFeatureManager
                  initialPolicy={featurePolicy}
                  marketplace={marketplace}
                  provider={{
                    error: providerError,
                    features: providerFeatures,
                    mappedCardCount,
                  }}
                />
              ) : (
                <div className="rounded-lg border bg-white p-6 text-sm text-zinc-500">Loading Agency feature policy…</div>
              )
            ),
            configuration: (
              <ConfigurationPanel
                card={card}
                configuration={configuration}
                distributor={governedDistributor}
              />
            ),
          }}
        />
      </div>
    </AdminFrame>
  );
}

function BenefitsPanel({
  card,
  configuration,
  published,
}: {
  card: ReturnType<typeof cardPresentation>;
  configuration: ConfigurationWorkspace;
  published: boolean;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,.9fr)]">
      <section className="rounded-lg border bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">{card.name}</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Card terms and member-facing benefits
            </p>
          </div>
          <StatusBadge status={published ? "active" : "draft"} />
        </div>
        <dl className="mt-6 grid gap-4">
          <BenefitDetail label="Expiry and renewal" value={card.terms.expiry} />
          <BenefitDetail label="Redemption" value={card.terms.redemption} />
          <BenefitDetail label="Additional terms" value={card.terms.notes} />
        </dl>
      </section>

      <section className="rounded-lg border bg-white p-5 shadow-sm">
        <h2 className="font-semibold">Configuration capabilities</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Effective entitlements and publication state for this distributor.
        </p>
        <div className="mt-5 grid gap-3">
          {configuration.configurations.map((item) => (
            <div
              className="flex items-start gap-3 rounded-md border p-3"
              key={item.kind}
            >
              <ShieldCheck
                className={`mt-0.5 size-4 shrink-0 ${
                  item.entitlement.status === "entitled"
                    ? "text-emerald-700"
                    : "text-zinc-300"
                }`}
              />
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {configurationLabel(item.kind)}
                </p>
                <p className="mt-1 text-sm leading-5 text-zinc-500">
                  {item.publication
                    ? "Published and available to live consumers."
                    : item.draft
                      ? "Draft configuration is not published."
                      : "No configuration has been created yet."}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ConfigurationPanel({
  card,
  configuration,
  distributor,
}: {
  card: ReturnType<typeof cardPresentation>;
  configuration: ConfigurationWorkspace;
  distributor: GovernedDistributor;
}) {
  return (
    <section className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="rounded-md border bg-white p-4 shadow-sm">
          <h2 className="font-semibold">Card setup</h2>
          <div className="mt-4">
            <DistributorProgramCardPreview
              card={card}
              organizationId={distributor.id}
            />
          </div>
        </div>
        <AdminSection title="Organization summary">
          <dl className="grid gap-4 p-4 text-sm">
            <SummaryDetail label="Vertical" value={distributor.vertical} />
            <SummaryDetail
              label="Default currency"
              value={distributor.defaultCurrency}
            />
            <SummaryDetail label="Time zone" value={distributor.timeZone} />
            <SummaryDetail
              label="Governed since"
              value={new Date(distributor.governedSince).toLocaleString()}
            />
          </dl>
        </AdminSection>
      </div>

      <div className="space-y-4">
        <div className="rounded-md border bg-white p-4 shadow-sm">
          <h2 className="font-semibold">Configuration lifecycle</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {configuration.configurations.map((item) => (
              <div className="rounded-md border p-3" key={item.kind}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      {configurationLabel(item.kind)}
                    </p>
                    <p className="mt-1 text-sm text-zinc-500">
                      {item.publication
                        ? "Published"
                        : item.draft
                          ? "Draft"
                          : "Not configured"}
                      {" · "}
                      {item.entitlement.status.replaceAll("_", " ")}
                    </p>
                  </div>
                  <ShieldCheck
                    className={`size-4 ${
                      item.entitlement.status === "entitled"
                        ? "text-emerald-700"
                        : "text-zinc-300"
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-md border bg-white p-4 shadow-sm">
          <h2 className="font-semibold">Public app and landing config</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Inspect and refine distributor-facing surfaces using the live
            configuration workspaces.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <InlineSetupLink
              href={routes.distributorCard(distributor.id)}
              icon={CreditCard}
              label="Card design"
            />
            <InlineSetupLink
              href={routes.distributorLandingEditor(distributor.id)}
              icon={Palette}
              label="Website editor"
            />
            <InlineSetupLink
              href={routes.distributorFeatures(distributor.id)}
              icon={Grid3X3}
              label="App marketplace"
            />
            <InlineSetupLink
              href={routes.distributorAppConfig(distributor.id)}
              icon={Settings2}
              label="App configuration"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function BenefitDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-zinc-50 p-4">
      <dt className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
        {label}
      </dt>
      <dd className="mt-2 text-sm leading-6 text-zinc-700">{value}</dd>
    </div>
  );
}

function SummaryDetail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-zinc-500">{label}</dt>
      <dd className="mt-1 font-medium">{value}</dd>
    </div>
  );
}

function InlineSetupLink({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <Link
      className="inline-flex h-10 items-center justify-between gap-3 rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-950 hover:border-zinc-400"
      href={href}
    >
      <span className="inline-flex items-center gap-2">
        <Icon className="size-4 text-zinc-500" />
        {label}
      </span>
      <ChevronRight className="size-4 text-zinc-400" />
    </Link>
  );
}

function configurationLabel(kind: ConfigurationKind) {
  return kind
    .split("_")
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}
