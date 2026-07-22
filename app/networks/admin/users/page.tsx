import { AdminFrame } from "@/components/admin/admin-frame";
import { OrganizationUserManagement } from "@/components/admin/organization-user-management";
import { OrganizationUserManagementLive } from "@/components/admin/organization-user-management-live";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getNetwork } from "@/lib/network-builder/service";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import { loadOrganizationUserManagement } from "@/modules/identity-access/application/user-management";

export default async function GroupUsersPage() {
  if (AUTH_ENABLED) {
    const { session, selectedWorkspace } = await requirePortalWorkspace("partner");
    if (!selectedWorkspace) return null;
    const model = await loadOrganizationUserManagement(db, {
      userId: session.user.id,
      organizationId: selectedWorkspace.organizationId,
      organizationType: "partner",
      requestId: crypto.randomUUID(),
    });

    return (
      <AdminFrame
        scope={selectedWorkspace.name}
        role="partner_admin"
        navItems={partnerAdminNav()}
        eyebrow="User Management"
        title="Portal users"
        description="Manage direct Partner memberships, role-based access, and invitations for this organization."
      >
        <OrganizationUserManagementLive model={model} />
      </AdminFrame>
    );
  }

  const network = getNetwork();
  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="User Management"
      title="Portal users"
      description="Manage direct partner memberships, role-based access, and invitations for this organization."
    >
      <OrganizationUserManagement scope="partner" organizationName={network.name} />
    </AdminFrame>
  );
}
