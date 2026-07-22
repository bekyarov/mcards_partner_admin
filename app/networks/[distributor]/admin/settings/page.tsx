import { notFound } from "next/navigation";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorBySlug } from "@/lib/network-builder/service";
import { OrganizationSettingsForm } from "@/components/admin/organization-settings-form";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import { loadOrganizationSettings } from "@/modules/organizations";

export default async function DistributorSettingsPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  if (AUTH_ENABLED) {
    const { session, selectedWorkspace } = await requirePortalWorkspace(
      "distributor",
      slug
    );
    if (!selectedWorkspace || selectedWorkspace.organizationId !== slug) {
      notFound();
    }
    const model = await loadOrganizationSettings(db, {
      userId: session.user.id,
      organizationId: selectedWorkspace.organizationId,
      organizationType: "distributor",
      requestId: crypto.randomUUID(),
    });
    return (
      <AdminFrame
        scope={model.name}
        role="network_admin"
        navItems={distributorAdminNav(slug)}
        title="Settings"
        description="Manage the Distributor identity and operational defaults."
      >
        <AdminSection>
          <OrganizationSettingsForm model={model} />
        </AdminSection>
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
      title="Settings"
      description="Inspect distributor identity, owner, slug, and program type."
    >
        <AdminSection>
          <div className="grid gap-4 p-5 md:grid-cols-2">
          <div><p className="text-sm text-zinc-500">Name</p><p className="mt-1 font-medium">{distributor.name}</p></div>
          <div><p className="text-sm text-zinc-500">Slug</p><p className="mt-1 font-medium">/{distributor.slug}</p></div>
          <div><p className="text-sm text-zinc-500">Owner</p><p className="mt-1 font-medium">{distributor.ownerEmail}</p></div>
          <div><p className="text-sm text-zinc-500">Type</p><p className="mt-1 font-medium capitalize">{distributor.type}</p></div>
          </div>
        </AdminSection>
    </AdminFrame>
  );
}
