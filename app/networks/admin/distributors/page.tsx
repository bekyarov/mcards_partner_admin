import Link from 'next/link';
import { Suspense } from 'react';
import { Plus } from 'lucide-react';
import {
  AdminContentLoading,
  PartnerAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { PermissionGate } from '@/components/auth/workspace-provider';
import { DistributorPipeline } from '@/components/admin/distributor-pipeline';
import { GovernanceTransferManagement } from '@/components/admin/governance-transfer-management';
import { Button } from '@/components/ui/button';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { routes } from '@/lib/network-builder/routes';
import {
  loadPartnerOrganizationManagement,
  loadPartnerTransferManagement,
} from '@/modules/organizations';

export default function DistributorsPage() {
  return (
    <PartnerAdminPageFrame
      actions={
        <PermissionGate permission="partner.distributors.provision">
          <Button asChild>
            <Link href={routes.newDistributor}>
              <Plus className="size-4" />
              New distributor
            </Link>
          </Button>
        </PermissionGate>
      }
      description="Track every distributor through provisioning, launch, live operation, and governance."
      title="Distributors"
    >
      <Suspense fallback={<AdminContentLoading label="Loading Distributors…" />}>
        <DistributorsContent />
      </Suspense>
    </PartnerAdminPageFrame>
  );
}

async function DistributorsContent() {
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
    <>
      <DistributorPipeline model={model} />
      <GovernanceTransferManagement
        distributors={model.distributors}
        model={transferModel}
      />
    </>
  );
}
