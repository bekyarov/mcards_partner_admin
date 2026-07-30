import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import {
  AdminContentLoading,
  DistributorAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { CardDesigner } from '@/components/distributor/card-designer';
import { MensaProviderControls } from '@/components/distributor/mensa-provider-controls';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorConfigurationDefaults } from '@/lib/network-builder/configuration-defaults';
import {
  loadConfigurationAssets,
} from '@/modules/integrations-mcards';
import { loadOrganizationSettings } from '@/modules/organizations';
import { loadConfigurationWorkspace } from '@/modules/program-config';

export default function DistributorCardPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  return (
    <DistributorAdminPageFrame
      description="Edit card visuals, label, preview details, and provider styling from one focused workspace."
      title="Card"
    >
      <Suspense
        fallback={<AdminContentLoading label="Loading card configuration…" variant="workspace" />}
      >
        <DistributorCardContent params={params} />
      </Suspense>
    </DistributorAdminPageFrame>
  );
}

async function DistributorCardContent({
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
    !selectedWorkspace
    || selectedWorkspace.organizationId !== organizationId
  ) {
    notFound();
  }
  const permissions = new Set(selectedWorkspace.permissionKeys);
  const [settings, configuration, assets] = await Promise.all([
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
    loadConfigurationAssets(db, {
      userId: session.user.id,
      distributorOrganizationId: organizationId,
      requestId: crypto.randomUUID(),
    }),
  ]);
  const defaults = distributorConfigurationDefaults(settings);
  const cardConfiguration = configuration.configurations.find(
    ({ kind }) => kind === 'card_product'
  )!;
  return (
    <div className="space-y-6">
        <CardDesigner
          canPublish={permissions.has('distributor.configuration.publish')}
          canWrite={permissions.has('distributor.configuration.write')}
          configuration={cardConfiguration}
          defaultDocument={defaults.card_product}
          key={cardConfiguration.draft?.revision ?? 0}
          organizationId={organizationId}
        />
        <MensaProviderControls
          assetPurposes={['splash_screen']}
          assets={assets.assets.filter(
            ({ purpose }) => purpose === 'splash_screen'
          )}
          canPublish={permissions.has('distributor.configuration.publish')}
          canWrite={permissions.has('distributor.configuration.write')}
          mode="styling"
          organizationId={organizationId}
          showStylingAction={false}
        />
    </div>
  );
}
