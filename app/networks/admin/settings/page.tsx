import { Suspense } from 'react';
import { AdminSection } from '@/components/admin/admin-frame';
import {
  AdminContentLoading,
  PartnerAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { OrganizationSettingsForm } from '@/components/admin/organization-settings-form';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { loadOrganizationSettings } from '@/modules/organizations';

export default function GroupSettingsPage() {
  return (
    <PartnerAdminPageFrame
      description="Manage the Agency identity and operational defaults used by production workflows."
      title="Organization settings"
    >
      <Suspense fallback={<AdminContentLoading label="Loading settings…" variant="form" />}>
        <PartnerSettingsContent />
      </Suspense>
    </PartnerAdminPageFrame>
  );
}

async function PartnerSettingsContent() {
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
    <AdminSection>
      <OrganizationSettingsForm model={model} />
    </AdminSection>
  );
}
