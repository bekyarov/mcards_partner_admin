import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getNetwork } from "@/lib/network-builder/service";

export default function GroupSettingsPage() {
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
