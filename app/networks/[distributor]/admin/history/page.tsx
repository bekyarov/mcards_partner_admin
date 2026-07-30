import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import {
  AdminContentLoading,
  DistributorAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { AuditHistory } from '@/components/admin/audit-history';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { loadOrganizationAuditHistory } from '@/modules/governance-audit';

export default function DistributorAuditPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  return (
    <DistributorAdminPageFrame
      description="Privileged Distributor activity from the append-only local audit trail."
      title="Audit history"
    >
      <Suspense fallback={<AdminContentLoading label="Loading audit history…" />}>
        <DistributorAuditContent params={params} />
      </Suspense>
    </DistributorAdminPageFrame>
  );
}

async function DistributorAuditContent({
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
  const model = await loadOrganizationAuditHistory(db, {
    userId: session.user.id,
    organizationId,
    organizationType: 'distributor',
    requestId: crypto.randomUUID(),
  });
  return <AuditHistory model={model} />;
}
