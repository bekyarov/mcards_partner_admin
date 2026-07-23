import { DistributorWizard } from "@/components/admin/distributor-wizard";
import { AdminFrame } from "@/components/admin/admin-frame";
import { CreateDistributorForm } from "@/components/admin/create-distributor-form";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";

export default async function NewDistributorPage() {
  if (AUTH_ENABLED) {
    const { selectedWorkspace } = await requirePortalWorkspace("partner");
    if (!selectedWorkspace) return null;
    const canProvision = selectedWorkspace.permissionKeys.includes(
      "partner.distributors.provision"
    );
    return (
      <AdminFrame
        description="Create the Distributor, governance relationship, launch record, and initial owner invitation."
        navItems={partnerAdminNav()}
        role="partner_admin"
        scope={selectedWorkspace.name}
        title="New Distributor"
      >
        {canProvision ? (
          <CreateDistributorForm
            partnerOrganizationId={selectedWorkspace.organizationId}
          />
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
            Your role cannot provision Distributor organizations.
          </div>
        )}
      </AdminFrame>
    );
  }
  return <DistributorWizard />;
}
