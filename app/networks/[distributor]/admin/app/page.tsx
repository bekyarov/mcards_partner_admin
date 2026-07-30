import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import {
  AdminContentLoading,
  DistributorAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { ConfigurationLifecycleManager } from '@/components/distributor/configuration-lifecycle-manager';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorConfigurationDefaults } from '@/lib/network-builder/configuration-defaults';
import { loadOrganizationSettings } from '@/modules/organizations';
import { loadConfigurationWorkspace } from '@/modules/program-config';

export default function DistributorAppPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  return (
    <DistributorAdminPageFrame
      description="Define the approved cardholder-app composition consumed by feature-bundle controls and future published experiences."
      title="App composition"
    >
      <Suspense
        fallback={<AdminContentLoading label="Loading app composition…" variant="form" />}
      >
        <DistributorAppContent params={params} />
      </Suspense>
    </DistributorAdminPageFrame>
  );
}

async function DistributorAppContent({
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
  return (
    <ConfigurationLifecycleManager
        canPublish={permissions.has('distributor.configuration.publish')}
        canWrite={permissions.has('distributor.configuration.write')}
        defaults={distributorConfigurationDefaults(settings)}
        initialKind="app_composition"
        kinds={['app_composition']}
        model={configuration}
    />
  );
}
