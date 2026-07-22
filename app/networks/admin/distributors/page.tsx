import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame } from "@/components/admin/admin-frame";
import { DistributorPipeline } from "@/components/admin/distributor-pipeline";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { routes } from "@/lib/network-builder/routes";
import { getApplications, getDistributors, getNetwork } from "@/lib/network-builder/service";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import {
  loadPartnerOrganizationManagement,
  loadPartnerTransferManagement,
} from "@/modules/organizations";
import { DistributorOrganizationList } from "@/components/admin/distributor-organization-list";
import { GovernanceTransferManagement } from "@/components/admin/governance-transfer-management";

export default async function DistributorsPage() {
  if (AUTH_ENABLED) {
    const { session, selectedWorkspace } = await requirePortalWorkspace("partner");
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
        scope={model.partner.name}
        role="partner_admin"
        navItems={partnerAdminNav()}
        title="Distributors"
        description="Manage the organizations currently governed by this Partner."
        actions={model.permissions.canProvision ? (
          <Button asChild>
            <Link href={routes.newDistributor}><Plus className="size-4" />New Distributor</Link>
          </Button>
        ) : null}
      >
        <DistributorOrganizationList model={model} />
        <GovernanceTransferManagement distributors={model.distributors} model={transferModel} />
      </AdminFrame>
    );
  }

  const network = getNetwork();
  const applications = getApplications();
  const distributors = getDistributors();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Partner Admin"
      title="Distributor pipeline"
      description="Track every distributor from application intake through review, provisioning, invitation, launch, and live operation."
      actions={(
        <Button asChild>
          <Link href={routes.newDistributor}>
            <Plus className="size-4" />
            New distributor
          </Link>
        </Button>
      )}
    >
      <DistributorPipeline applications={applications} distributors={distributors} />
    </AdminFrame>
  );
}
