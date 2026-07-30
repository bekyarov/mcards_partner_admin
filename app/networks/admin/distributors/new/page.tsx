import { AdminFrame } from '@/components/admin/admin-frame';
import { CreateDistributorForm } from '@/components/admin/create-distributor-form';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';
import { listAvailableVerticals } from '@/modules/organizations';

export default async function NewDistributorPage() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const verticals = await listAvailableVerticals(db, {
    userId: session.user.id,
    selectedOrganizationId: selectedWorkspace.organizationId,
    selectedOrganizationType: 'partner',
    requestId: crypto.randomUUID(),
  });
  const canProvision = selectedWorkspace.permissionKeys.includes(
    'partner.distributors.provision'
  );
  return (
    <AdminFrame
      description="Create the Distributor, governance relationship, launch record, and initial owner invitation."
      navItems={partnerAdminNav()}
      role="partner_admin"
      scope={selectedWorkspace.name}
      title="New Distributor"
    >
      {canProvision ? (
        <CreateDistributorForm
          partnerOrganizationId={selectedWorkspace.organizationId}
          verticals={verticals}
        />
      ) : (
        <div
          aria-live="polite"
          className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900"
          role="status"
        >
          Your role cannot provision Distributor organizations.
        </div>
      )}
    </AdminFrame>
  );
}
