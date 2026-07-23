import { AdminFrame } from '@/components/admin/admin-frame';
import { OrganizationUserManagementLive } from '@/components/admin/organization-user-management-live';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';
import { loadOrganizationUserManagement } from '@/modules/identity-access/application/user-management';

export default async function GroupUsersPage() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const model = await loadOrganizationUserManagement(db, {
    userId: session.user.id,
    organizationId: selectedWorkspace.organizationId,
    organizationType: 'partner',
    requestId: crypto.randomUUID(),
  });
  return (
    <AdminFrame
      description="Manage direct Agency memberships, role-based access, invitations, and access reviews."
      navItems={partnerAdminNav()}
      role="partner_admin"
      scope={selectedWorkspace.name}
      title="Portal users"
    >
      <OrganizationUserManagementLive model={model} />
    </AdminFrame>
  );
}
