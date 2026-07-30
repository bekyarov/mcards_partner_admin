import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/admin-frame';
import { ConfigurationLifecycleManager } from '@/components/distributor/configuration-lifecycle-manager';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';
import { distributorConfigurationDefaults } from '@/lib/network-builder/configuration-defaults';
import { loadOrganizationSettings } from '@/modules/organizations';
import { loadConfigurationWorkspace } from '@/modules/program-config';

export default async function DistributorAppPage({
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
    <AdminFrame
      description="Define the approved cardholder-app composition consumed by feature-bundle controls and future published experiences."
      navItems={distributorAdminNav(organizationId)}
      preferProvidedTitle
      role="network_admin"
      scope={selectedWorkspace.name}
      title="App composition"
    >
      <ConfigurationLifecycleManager
        canPublish={permissions.has('distributor.configuration.publish')}
        canWrite={permissions.has('distributor.configuration.write')}
        defaults={distributorConfigurationDefaults(settings)}
        initialKind="app_composition"
        kinds={['app_composition']}
        model={configuration}
      />
    </AdminFrame>
  );
}
