import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import {
  AdminContentLoading,
  DistributorAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { ConfigurationLifecycleManager } from '@/components/distributor/configuration-lifecycle-manager';
import { MensaProviderControls } from '@/components/distributor/mensa-provider-controls';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorConfigurationDefaults } from '@/lib/network-builder/configuration-defaults';
import { loadDistributorFeatureBundle } from '@/modules/integrations-mcards';
import { loadOrganizationSettings } from '@/modules/organizations';
import { loadConfigurationWorkspace } from '@/modules/program-config';

export default function DistributorFeaturesPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  return (
    <DistributorAdminPageFrame
      description="Publish approved app composition, then reconcile entitled features to the mapped mCards bundle."
      title="App marketplace"
    >
      <Suspense
        fallback={<AdminContentLoading label="Loading app marketplace…" variant="form" />}
      >
        <DistributorFeaturesContent params={params} />
      </Suspense>
    </DistributorAdminPageFrame>
  );
}

async function DistributorFeaturesContent({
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
  const [settings, configuration] = await Promise.all([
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
  ]);
  const permissions = new Set(selectedWorkspace.permissionKeys);
  let features: Awaited<ReturnType<typeof loadDistributorFeatureBundle>> | null =
    null;
  let featureError: string | null = null;
  if (permissions.has('distributor.configuration.read')) {
    try {
      features = await loadDistributorFeatureBundle(db, {
        userId: session.user.id,
        distributorOrganizationId: organizationId,
        requestId: crypto.randomUUID(),
      });
    } catch (error) {
      featureError =
        error instanceof Error && error.name === 'MCardsProviderError'
          ? 'Provider feature availability is temporarily unavailable. No local fallback is shown.'
          : 'Feature controls are unavailable until app composition, entitlement, provider links, and mapping are ready.';
    }
  }
  return (
    <>
      <ConfigurationLifecycleManager
        canPublish={permissions.has('distributor.configuration.publish')}
        canWrite={permissions.has('distributor.configuration.write')}
        defaults={distributorConfigurationDefaults(settings)}
        initialKind="app_composition"
        kinds={['app_composition']}
        model={configuration}
      />
      <MensaProviderControls
        canPublish={permissions.has('distributor.configuration.publish')}
        canWrite={permissions.has('distributor.configuration.write')}
        featureError={featureError}
        features={features}
        mode="features"
        organizationId={organizationId}
      />
    </>
  );
}
