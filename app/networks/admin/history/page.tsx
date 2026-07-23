import { AdminFrame } from '@/components/admin/admin-frame';
import { AuditHistory } from '@/components/admin/audit-history';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';
import { loadOrganizationAuditHistory } from '@/modules/governance-audit';

export default async function PartnerAuditPage() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const model = await loadOrganizationAuditHistory(db, {
    userId: session.user.id,
    organizationId: selectedWorkspace.organizationId,
    organizationType: 'partner',
    requestId: crypto.randomUUID(),
  });
  return (
    <AdminFrame
      description="Privileged Agency activity from the append-only local audit trail."
      navItems={partnerAdminNav()}
      role="partner_admin"
      scope={selectedWorkspace.name}
      title="Audit history"
    >
      <AuditHistory model={model} />
    </AdminFrame>
  );
}
