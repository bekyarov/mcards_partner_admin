import { AdminFrame, AdminSection } from '@/components/admin/admin-frame';
import { OrganizationSettingsForm } from '@/components/admin/organization-settings-form';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';
import { loadOrganizationSettings } from '@/modules/organizations';

export default async function GroupSettingsPage() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const model = await loadOrganizationSettings(db, {
    userId: session.user.id,
    organizationId: selectedWorkspace.organizationId,
    organizationType: 'partner',
    requestId: crypto.randomUUID(),
  });
  return (
    <AdminFrame
      description="Manage the Agency identity and operational defaults used by production workflows."
      navItems={partnerAdminNav()}
      role="partner_admin"
      scope={model.name}
      title="Organization settings"
    >
      <AdminSection>
        <OrganizationSettingsForm model={model} />
      </AdminSection>
    </AdminFrame>
  );
}
