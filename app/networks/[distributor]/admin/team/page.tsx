import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/admin-frame';
import { OrganizationUserManagementLive } from '@/components/admin/organization-user-management-live';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';
import { loadOrganizationUserManagement } from '@/modules/identity-access/application/user-management';

export default async function DistributorTeamPage({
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
  const model = await loadOrganizationUserManagement(db, {
    userId: session.user.id,
    organizationId,
    organizationType: 'distributor',
    requestId: crypto.randomUUID(),
  });
  return (
    <AdminFrame
      description="Manage direct Distributor memberships, scoped roles, invitations, and access reviews."
      navItems={distributorAdminNav(organizationId)}
      role="network_admin"
      scope={selectedWorkspace.name}
      title="Team"
    >
      <OrganizationUserManagementLive model={model} />
    </AdminFrame>
  );
}
