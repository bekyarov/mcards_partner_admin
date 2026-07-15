import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { AutomatedJourneysLibrary } from "@/components/distributor/promote-hub";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorBySlug } from "@/lib/network-builder/service";

export default async function DistributorJourneysPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();

  return (
    <AdminFrame scope={distributor.name} role="network_admin" navItems={distributorAdminNav(slug)} title="Automated journeys" description="Browse and activate premade journeys for every stage of the cardholder lifecycle.">
      <AutomatedJourneysLibrary />
    </AdminFrame>
  );
}
