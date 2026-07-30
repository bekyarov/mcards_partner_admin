import { notFound } from 'next/navigation';
import { AdminFrame, AdminSection } from '@/components/admin/admin-frame';
import { DistributorTransferHistory } from '@/components/admin/distributor-transfer-history';
import { OrganizationSettingsForm } from '@/components/admin/organization-settings-form';
import { VerticalAssignmentForm } from '@/components/admin/vertical-assignment-form';
import { ConfigurationLifecycleManager } from '@/components/distributor/configuration-lifecycle-manager';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';
import { distributorConfigurationDefaults } from '@/lib/network-builder/configuration-defaults';
import {
  loadDistributorTransferHistory,
  listAvailableVerticals,
  loadOrganizationSettings,
} from '@/modules/organizations';
import {
  loadConfigurationWorkspace,
} from '@/modules/program-config';

export default async function DistributorSettingsPage({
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
  const [model, transferHistory, configuration, verticals] = await Promise.all([
    loadOrganizationSettings(db, {
      userId: session.user.id,
      organizationId,
      organizationType: 'distributor',
      requestId: crypto.randomUUID(),
    }),
    loadDistributorTransferHistory(db, {
      userId: session.user.id,
      distributorOrganizationId: organizationId,
      requestId: crypto.randomUUID(),
    }),
    loadConfigurationWorkspace(db, {
      userId: session.user.id,
      distributorOrganizationId: organizationId,
      requestId: crypto.randomUUID(),
    }),
    listAvailableVerticals(db, {
      userId: session.user.id,
      selectedOrganizationId: organizationId,
      selectedOrganizationType: 'distributor',
      requestId: crypto.randomUUID(),
    }),
  ]);
  const permissionKeys = new Set(selectedWorkspace.permissionKeys);
  const defaults = distributorConfigurationDefaults(
    model,
    selectedWorkspace.experience
  );
  return (
    <AdminFrame
      description="Manage locally authoritative Distributor identity and operational defaults."
      navItems={distributorAdminNav(organizationId)}
      role="network_admin"
      scope={model.name}
      title="Settings"
    >
      <AdminSection>
        <OrganizationSettingsForm model={model} />
      </AdminSection>
      <AdminSection>
        <VerticalAssignmentForm model={model} verticals={verticals} />
      </AdminSection>
      <ConfigurationLifecycleManager
        canPublish={permissionKeys.has('distributor.configuration.publish')}
        canWrite={permissionKeys.has('distributor.configuration.write')}
        defaults={defaults}
        model={configuration}
      />
      <AdminSection>
        <DistributorTransferHistory model={transferHistory} />
      </AdminSection>
    </AdminFrame>
  );
}
