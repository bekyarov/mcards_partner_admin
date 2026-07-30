import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
  CheckCircle2,
  Clock3,
  XCircle,
} from "lucide-react";
import {
  AdminContentLoading,
  DistributorAdminPageFrame,
  DistributorPublicLandingAction,
} from "@/components/admin/admin-page-frame";
import {
  DistributorOperationsMetrics,
  DistributorRecentActivity,
} from "@/components/distributor/distributor-dashboard-operations";
import { DistributorProgramLaunchOverview } from "@/components/admin/distributor-program-presentation";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { distributorConfigurationDefaults } from "@/lib/network-builder/configuration-defaults";
import {
  appPresentation,
  cardPresentation,
  configurationDocument,
  distributorPresentation,
  isConfigurationPublished,
} from "@/lib/network-builder/live-distributor-presentation";
import { routes } from "@/lib/network-builder/routes";
import { loadOrganizationSettings } from "@/modules/organizations";
import { loadConfigurationWorkspace } from "@/modules/program-config";
import { loadCurrentSiteThumbnail } from "@/modules/sites";

export default function DistributorAdminPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  return (
    <DistributorAdminPageFrame
      actions={
        <DistributorPublicLandingAction />
      }
      description="Part of mCards Partner Network. Use this workspace to launch, operate, and inspect the distributor card program."
      title="Overview"
    >
      <Suspense
        fallback={<AdminContentLoading label="Loading program overview…" variant="cards" />}
      >
        <DistributorOverviewContent params={params} />
      </Suspense>
    </DistributorAdminPageFrame>
  );
}

async function DistributorOverviewContent({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor: organizationId } = await params;
  const { session, selectedWorkspace } = await requirePortalWorkspace(
    "distributor",
    organizationId
  );
  if (
    !selectedWorkspace ||
    selectedWorkspace.organizationId !== organizationId
  ) {
    notFound();
  }

  const [organization, configuration, sitePublication] = await Promise.all([
    loadOrganizationSettings(db, {
      userId: session.user.id,
      organizationId,
      organizationType: "distributor",
      requestId: crypto.randomUUID(),
    }),
    loadConfigurationWorkspace(db, {
      userId: session.user.id,
      distributorOrganizationId: organizationId,
      requestId: crypto.randomUUID(),
    }),
    loadCurrentSiteThumbnail(db, {
      userId: session.user.id,
      ownerOrganizationId: organizationId,
      siteType: "distributor",
      requestId: crypto.randomUUID(),
    }),
  ]);
  const defaults = distributorConfigurationDefaults(
    organization,
    selectedWorkspace.experience
  );
  const brand = configurationDocument(configuration, "brand", defaults.brand);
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
    organizationId,
    organization,
    selectedWorkspace.experience?.vertical.key,
    brand
  );
  const card = cardPresentation(
    organizationId,
    organization.name,
    cardProduct,
    isConfigurationPublished(configuration, "card_product")
  );
  const appConfig = appPresentation(
    distributor,
    brand,
    appComposition,
    isConfigurationPublished(configuration, "app_composition")
  );
  const enabledFeatureCount = Array.isArray(appComposition.modules)
    ? appComposition.modules.length
    : 0;
  const memberPlural =
    selectedWorkspace.experience?.terminology.memberPlural ?? "cardholders";
  const cardPublished = isConfigurationPublished(configuration, "card_product");
  const landingPublished = Boolean(sitePublication?.publishedVersionId);
  const appPublished = isConfigurationPublished(configuration, "app_composition");

  return (
    <>
      <div className="mb-4 flex justify-end">
        <OrganizationStatusBadge status={organization.status} />
      </div>
      <DistributorProgramLaunchOverview
        appConfig={appConfig}
        card={card}
        distributor={distributor}
        organizationId={organizationId}
        siteThumbnail={
          sitePublication
            ? {
                siteId: sitePublication.siteId,
                publishedVersionId: sitePublication.publishedVersionId,
                status: sitePublication.thumbnail?.status ?? null,
                url: sitePublication.thumbnail?.url ?? null,
              }
            : null
        }
        recentActivity={
          <DistributorRecentActivity
            activityHref={routes.distributorTransactions(organizationId)}
            organizationId={organizationId}
          />
        }
        stats={
          <DistributorOperationsMetrics
            cardName={card.name}
            cardPublished={cardPublished}
            enabledFeatureCount={enabledFeatureCount}
            organizationId={organizationId}
          />
        }
        tasks={[
          {
            title: "Design and publish the card",
            description:
              "Review the card artwork, member-facing name, number treatment, and redemption terms.",
            href: routes.distributorCard(organizationId),
            action: "Review card",
            complete: cardPublished,
            icon: "palette",
          },
          {
            title: "Configure the public landing page",
            description:
              "Confirm the launch message, calls to action, theme, and the content customers see before signup.",
            href: routes.distributorLandingEditor(organizationId),
            action: "Edit landing",
            complete: landingPublished,
            icon: "layout",
          },
          {
            title: `Prepare ${memberPlural.toLowerCase()}`,
            description:
              "Review the mapped audience and make sure the program is ready for cardholder activity.",
            href: routes.distributorCardholders(organizationId),
            action: `View ${memberPlural.toLowerCase()}`,
            complete: true,
            icon: "users",
          },
          {
            title: "Set up the first campaign",
            description:
              "Review provider campaigns that introduce the program to your audience.",
            href: routes.distributorCampaigns(organizationId),
            action: "View campaigns",
            complete: false,
            icon: "campaign",
          },
          {
            title: "Check app features and wallet",
            description:
              "Choose the approved modules customers can use and verify the app composition for launch.",
            href: routes.distributorAppConfig(organizationId),
            action: "Review features",
            complete: appPublished,
            icon: "settings",
          },
        ]}
      />
    </>
  );
}

function OrganizationStatusBadge({ status }: { status: string }) {
  const Icon =
    status === "active"
      ? CheckCircle2
      : status === "suspended" || status === "archived"
        ? XCircle
        : Clock3;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium capitalize",
        status === "active" &&
          "border-emerald-300 bg-emerald-50 text-emerald-800",
        (status === "suspended" || status === "archived") &&
          "border-rose-300 bg-rose-50 text-rose-800",
        status !== "active" &&
          status !== "suspended" &&
          status !== "archived" &&
          "border-amber-300 bg-amber-50 text-amber-800"
      )}
    >
      <Icon className="size-3.5" />
      {status.replaceAll("_", " ")}
    </span>
  );
}
