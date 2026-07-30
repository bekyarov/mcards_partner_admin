import { Suspense } from 'react';
import {
  AdminContentLoading,
  PartnerAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { AuditHistory } from '@/components/admin/audit-history';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { loadOrganizationAuditHistory } from '@/modules/governance-audit';

export default function PartnerAuditPage() {
  return (
    <PartnerAdminPageFrame
      description="Privileged Agency activity from the append-only local audit trail."
      title="Audit history"
    >
      <Suspense fallback={<AdminContentLoading label="Loading audit history…" />}>
        <PartnerAuditContent />
      </Suspense>
    </PartnerAdminPageFrame>
  );
}

async function PartnerAuditContent() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const model = await loadOrganizationAuditHistory(db, {
    userId: session.user.id,
    organizationId: selectedWorkspace.organizationId,
    organizationType: 'partner',
    requestId: crypto.randomUUID(),
  });
  return <AuditHistory model={model} />;
}
