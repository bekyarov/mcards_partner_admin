import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { OrganizationUserManagement } from "@/components/admin/organization-user-management";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorBySlug } from "@/lib/network-builder/service";

export default async function DistributorTeamPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin"
      title="Team"
      description="Manage direct distributor memberships, role-based access, and team invitations."
    >
      <OrganizationUserManagement scope="distributor" organizationName={distributor.name} />
    </AdminFrame>
  );
}
