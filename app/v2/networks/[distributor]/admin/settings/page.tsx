import { notFound } from "next/navigation";
import { AdminFrame, AdminSection } from "@/components/v2/admin/admin-frame";
import { distributorAdminNav } from "@/lib/v2/admin-navigation";
import { getDistributorBySlug } from "@/lib/v2/service";

export default async function DistributorSettingsPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();

  return (
    <AdminFrame
      scope={distributor.name}
      role="distributor_admin"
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
