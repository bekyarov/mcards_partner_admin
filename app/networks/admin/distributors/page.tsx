import Link from 'next/link';
import { Plus } from 'lucide-react';
import { AdminFrame } from '@/components/admin/admin-frame';
import { DistributorOrganizationList } from '@/components/admin/distributor-organization-list';
import { GovernanceTransferManagement } from '@/components/admin/governance-transfer-management';
import { Button } from '@/components/ui/button';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';
import { routes } from '@/lib/network-builder/routes';
import {
  loadPartnerOrganizationManagement,
  loadPartnerTransferManagement,
} from '@/modules/organizations';

export default async function DistributorsPage() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const [model, transferModel] = await Promise.all([
    loadPartnerOrganizationManagement(db, {
      userId: session.user.id,
      partnerOrganizationId: selectedWorkspace.organizationId,
      requestId: crypto.randomUUID(),
    }),
    loadPartnerTransferManagement(db, {
      userId: session.user.id,
      partnerOrganizationId: selectedWorkspace.organizationId,
      requestId: crypto.randomUUID(),
    }),
  ]);
  return (
    <AdminFrame
      actions={
        model.permissions.canProvision ? (
          <Button asChild>
            <Link href={routes.newDistributor}>
              <Plus className="size-4" />
              New Distributor
            </Link>
          </Button>
        ) : null
      }
      description="Manage locally governed Distributor organizations and effective-time transfers."
      navItems={partnerAdminNav()}
      role="partner_admin"
      scope={model.partner.name}
      title="Distributors"
    >
      <DistributorOrganizationList model={model} />
      <GovernanceTransferManagement
        distributors={model.distributors}
        model={transferModel}
      />
    </AdminFrame>
  );
}
