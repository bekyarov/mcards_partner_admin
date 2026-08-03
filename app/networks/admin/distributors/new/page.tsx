import { Suspense } from 'react';
import {
  AdminContentLoading,
  PartnerAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { CreateDistributorForm } from '@/components/admin/create-distributor-form';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { listAvailableVerticals } from '@/modules/organizations';
import { loadFeatureCatalog } from '@/modules/program-config';

export default function NewDistributorPage() {
  return (
    <PartnerAdminPageFrame
      description="Create the Distributor, governance relationship, launch record, and initial owner invitation."
      title="New Distributor"
    >
      <Suspense fallback={<AdminContentLoading label="Preparing form…" variant="form" />}>
        <NewDistributorContent />
      </Suspense>
    </PartnerAdminPageFrame>
  );
}

async function NewDistributorContent() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const [verticals, catalog] = await Promise.all([
    listAvailableVerticals(db, {
      userId: session.user.id,
      selectedOrganizationId: selectedWorkspace.organizationId,
      selectedOrganizationType: 'partner',
      requestId: crypto.randomUUID(),
    }),
    loadFeatureCatalog(db, {
      userId: session.user.id,
      selectedOrganizationId: selectedWorkspace.organizationId,
      purpose: 'agency_provisioning',
      requestId: crypto.randomUUID(),
    }),
  ]);
  const canProvision = selectedWorkspace.permissionKeys.includes(
    'partner.distributors.provision'
  );
  return (
    <>
      {canProvision ? (
        <CreateDistributorForm
          featureCatalog={catalog.items}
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
    </>
  );
}
