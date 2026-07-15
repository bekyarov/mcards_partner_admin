import { notFound } from "next/navigation";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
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
      description="Invite staff, review roles, and manage distributor portal access."
    >
        <AdminSection title="Staff access">
          <div className="p-5 pt-0">
          <div className="mt-4 grid gap-3">
            <div className="rounded-md border p-3"><p className="font-medium">{distributor.ownerEmail}</p><p className="text-sm text-zinc-500">Distributor admin</p></div>
            <div className="rounded-md border border-dashed p-3 text-sm text-zinc-500">Invite staff placeholder</div>
          </div>
          </div>
        </AdminSection>
    </AdminFrame>
  );
}
