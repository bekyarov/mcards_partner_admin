import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/admin-frame';
import { AuditHistory } from '@/components/admin/audit-history';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';
import { loadOrganizationAuditHistory } from '@/modules/governance-audit';

export default async function DistributorAuditPage({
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
  return (
    <AdminFrame
      description="Privileged Distributor activity from the append-only local audit trail."
      navItems={distributorAdminNav(organizationId)}
      role="network_admin"
      scope={selectedWorkspace.name}
      title="Audit history"
    >
      <AuditHistory model={model} />
    </AdminFrame>
  );
}
