import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import {
  AdminContentLoading,
  DistributorAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { OrganizationUserManagementLive } from '@/components/admin/organization-user-management-live';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { loadOrganizationUserManagement } from '@/modules/identity-access/application/user-management';

export default function DistributorTeamPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  return (
    <DistributorAdminPageFrame
      description="Manage direct Distributor memberships, scoped roles, invitations, and access reviews."
      title="Team"
    >
      <Suspense fallback={<AdminContentLoading label="Loading team…" />}>
        <DistributorTeamContent params={params} />
      </Suspense>
    </DistributorAdminPageFrame>
  );
}

async function DistributorTeamContent({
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
  return <OrganizationUserManagementLive model={model} />;
}
