import { notFound } from "next/navigation";
import { AdminFrame, AdminSection } from "@/components/admin/admin-frame";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getAuditEvents, getDistributorBySlug } from "@/lib/network-builder/service";

export default async function DistributorHistoryPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const events = getAuditEvents();

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin"
      title="History"
      description="Review recent configuration and operational events for accountability."
    >
        <AdminSection>
          {events.map((event) => (
            <div key={event.id} className="grid gap-1 border-b p-4 last:border-b-0 md:grid-cols-[180px_minmax(0,1fr)_220px]">
              <p className="text-sm text-zinc-500">{event.createdAt}</p>
              <p className="font-medium">{event.action}</p>
              <p className="text-sm text-zinc-600">{event.actor} · {event.target}</p>
            </div>
          ))}
        </AdminSection>
    </AdminFrame>
  );
}
