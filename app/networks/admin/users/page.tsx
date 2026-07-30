import { Suspense } from 'react';
import {
  AdminContentLoading,
  PartnerAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { OrganizationUserManagementLive } from '@/components/admin/organization-user-management-live';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { loadOrganizationUserManagement } from '@/modules/identity-access/application/user-management';

export default function GroupUsersPage() {
  return (
    <PartnerAdminPageFrame
      description="Manage direct Agency memberships, role-based access, invitations, and access reviews."
      title="Portal users"
    >
      <Suspense fallback={<AdminContentLoading label="Loading portal users…" />}>
        <PartnerUsersContent />
      </Suspense>
    </PartnerAdminPageFrame>
  );
}

async function PartnerUsersContent() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const model = await loadOrganizationUserManagement(db, {
    userId: session.user.id,
    organizationId: selectedWorkspace.organizationId,
    organizationType: 'partner',
    requestId: crypto.randomUUID(),
  });
  return <OrganizationUserManagementLive model={model} />;
}
