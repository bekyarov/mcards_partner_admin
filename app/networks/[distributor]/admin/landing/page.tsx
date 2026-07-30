import { notFound } from 'next/navigation';
import { SiteBuilderConsole } from '@/components/sites/site-builder-console';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorConfigurationDefaults } from '@/lib/network-builder/configuration-defaults';
import {
  configurationDocument,
} from '@/lib/network-builder/live-distributor-presentation';
import { loadOrganizationSettings } from '@/modules/organizations';
import {
  loadConfigurationWorkspace,
  type ConfigurationKind,
} from '@/modules/program-config';
import {
  getSiteForOwner,
  listSiteVersions,
  type CompiledProgramPresentation,
} from '@/modules/sites';

export default async function DistributorLandingPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor: organizationId } = await params;
  const { session, selectedWorkspace } = await requirePortalWorkspace(
    'distributor',
    organizationId
  );
  if (
    !selectedWorkspace ||
    selectedWorkspace.organizationId !== organizationId
  ) {
    notFound();
  }
  const [organization, configuration, site] = await Promise.all([
    loadOrganizationSettings(db, {
      userId: session.user.id,
      organizationId,
      organizationType: 'distributor',
      requestId: crypto.randomUUID(),
    }),
    loadConfigurationWorkspace(db, {
      userId: session.user.id,
      distributorOrganizationId: organizationId,
      requestId: crypto.randomUUID(),
    }),
    getSiteForOwner(db, {
      userId: session.user.id,
      ownerOrganizationId: organizationId,
      siteType: 'distributor',
      requestId: crypto.randomUUID(),
    }),
  ]);
  const initialVersions = await listSiteVersions(db, {
    userId: session.user.id,
    ownerOrganizationId: organizationId,
    siteType: 'distributor',
    siteId: site.id,
    requestId: crypto.randomUUID(),
  });
  const defaults = distributorConfigurationDefaults(
    organization,
    selectedWorkspace.experience
  );
  const currentDocument = (kind: ConfigurationKind) =>
    configurationDocument(configuration, kind, defaults[kind]);
  const sourceVersion = (kind: ConfigurationKind) => {
    const model = configuration.configurations.find(
      (candidate) => candidate.kind === kind
    );
    return (
      model?.publication?.versionId ??
      `editor-${kind}-draft-${model?.draft?.revision ?? 0}`
    );
  };
  const programPresentation: CompiledProgramPresentation = {
    brand: {
      sourceVersionId: sourceVersion('brand'),
      document: currentDocument('brand'),
    },
    cardProduct: {
      sourceVersionId: sourceVersion('card_product'),
      document: currentDocument('card_product'),
    },
    appComposition: {
      sourceVersionId: sourceVersion('app_composition'),
      document: currentDocument('app_composition'),
    },
  };
  const permissions = new Set(selectedWorkspace.permissionKeys);

  return (
    <SiteBuilderConsole
      capabilities={{
        preview: permissions.has('distributor.sites.preview'),
        publish: permissions.has('distributor.sites.submit'),
        write: permissions.has('distributor.sites.write'),
      }}
      organizationId={organizationId}
      organizationName={selectedWorkspace.name}
      siteType="distributor"
      governingAgencyOrganizationId={
        selectedWorkspace.governingPartnerOrganizationId
      }
      initialSite={site}
      initialVersions={initialVersions}
      programPresentation={programPresentation}
    />
  );
}
