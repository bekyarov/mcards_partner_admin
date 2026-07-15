import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { CardDesigner } from "@/components/distributor/card-designer";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { getDistributorBySlug, getPrototypeStateForDistributor } from "@/lib/network-builder/service";

export default async function DistributorCardPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const profile = getDistributorVerticalProfile(distributor.type);
  const prototypeState = getPrototypeStateForDistributor(distributor.id);
  if (!prototypeState) notFound();

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin"
      title={`${profile.cardLabel} design and terms`}
      description={`Edit ${profile.cardLabel.toLowerCase()} visuals, label, preview number, and program terms from one focused workspace.`}
    >
      <CardDesigner slug={distributor.slug} initialState={prototypeState} />
    </AdminFrame>
  );
}
