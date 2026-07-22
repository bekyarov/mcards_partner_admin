import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getNetwork } from "@/lib/network-builder/service";
import { OrganizationSettingsForm } from "@/components/admin/organization-settings-form";
import { AUTH_ENABLED } from "@/lib/auth/config";
import { requirePortalWorkspace } from "@/lib/auth/workspaces";
import { db } from "@/lib/db";
import { loadOrganizationSettings } from "@/modules/organizations";

export default async function GroupSettingsPage() {
  if (AUTH_ENABLED) {
    const { session, selectedWorkspace } = await requirePortalWorkspace("partner");
    if (!selectedWorkspace) return null;
    const model = await loadOrganizationSettings(db, {
      userId: session.user.id,
      organizationId: selectedWorkspace.organizationId,
      organizationType: "partner",
      requestId: crypto.randomUUID(),
    });
    return (
      <AdminFrame
        scope={model.name}
        role="partner_admin"
        navItems={partnerAdminNav()}
        title="Organization settings"
        description="Manage the Partner identity and operational defaults used by production workflows."
      >
        <AdminSection>
          <OrganizationSettingsForm model={model} />
        </AdminSection>
      </AdminFrame>
    );
  }

  const network = getNetwork();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Settings"
      title="Network settings"
      description="Manage the partner profile, slug, branding, and operational defaults."
    >
      <AdminSection>
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <div><p className="text-sm text-zinc-500">Name</p><p className="mt-1 font-medium">{network.name}</p></div>
          <div><p className="text-sm text-zinc-500">Slug</p><p className="mt-1 font-medium">/{network.slug}</p></div>
          <div><p className="text-sm text-zinc-500">Primary</p><p className="mt-1 font-medium">{network.brand.primary}</p></div>
          <div><p className="text-sm text-zinc-500">Accent</p><p className="mt-1 font-medium">{network.brand.accent}</p></div>
        </div>
      </AdminSection>
    </AdminFrame>
  );
}
