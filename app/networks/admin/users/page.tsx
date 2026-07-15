import { AdminFrame } from "@/components/admin/admin-frame";
import { OrganizationUserManagement } from "@/components/admin/organization-user-management";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getNetwork } from "@/lib/network-builder/service";

export default function GroupUsersPage() {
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
