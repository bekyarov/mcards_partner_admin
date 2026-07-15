import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/v2/admin/admin-frame";
import { CardDesigner } from "@/components/v2/distributor/card-designer";
import { distributorAdminNav } from "@/lib/v2/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/v2/distributor-profiles";
import { getDistributorBySlug, getPrototypeStateForDistributor } from "@/lib/v2/service";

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
      role="distributor_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin"
      title={`${profile.cardLabel} design and terms`}
      description={`Edit ${profile.cardLabel.toLowerCase()} visuals, label, preview number, and program terms from one focused workspace.`}
    >
      <CardDesigner slug={distributor.slug} initialState={prototypeState} />
    </AdminFrame>
  );
}
