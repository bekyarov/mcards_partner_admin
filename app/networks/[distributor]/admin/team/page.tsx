import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { OrganizationUserManagement } from "@/components/admin/organization-user-management";
import { OrganizationUserManagementLive } from "@/components/admin/organization-user-management-live";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorBySlug } from "@/lib/network-builder/service";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import { loadOrganizationUserManagement } from "@/modules/identity-access/application/user-management";

export default async function DistributorTeamPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  if (AUTH_ENABLED) {
    const { session, selectedWorkspace } = await requirePortalWorkspace(
      "distributor",
      slug
    );
    if (!selectedWorkspace || selectedWorkspace.organizationId !== slug) {
      notFound();
    }
    const model = await loadOrganizationUserManagement(db, {
      userId: session.user.id,
      organizationId: selectedWorkspace.organizationId,
      organizationType: "distributor",
      requestId: crypto.randomUUID(),
    });

    return (
      <AdminFrame
        scope={selectedWorkspace.name}
        role="network_admin"
        navItems={distributorAdminNav(slug)}
        eyebrow="Distributor Admin"
        title="Team"
        description="Manage direct Distributor memberships, role-based access, and team invitations."
      >
        <OrganizationUserManagementLive model={model} />
      </AdminFrame>
    );
  }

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
