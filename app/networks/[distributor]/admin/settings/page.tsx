import { notFound } from 'next/navigation';
import { AdminFrame, AdminSection } from '@/components/admin/admin-frame';
import { DistributorTransferHistory } from '@/components/admin/distributor-transfer-history';
import { OrganizationSettingsForm } from '@/components/admin/organization-settings-form';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';
import {
  loadDistributorTransferHistory,
  loadOrganizationSettings,
} from '@/modules/organizations';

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
  const [model, transferHistory] = await Promise.all([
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
  ]);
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
        <DistributorTransferHistory model={transferHistory} />
      </AdminSection>
    </AdminFrame>
  );
}
