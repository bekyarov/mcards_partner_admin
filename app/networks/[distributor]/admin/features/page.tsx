import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { FeaturesEditor } from "@/components/distributor/features-editor";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorBySlug, getPrototypeStateForDistributor } from "@/lib/network-builder/service";

export default async function DistributorFeaturesPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const prototypeState = getPrototypeStateForDistributor(distributor.id);
  if (!prototypeState) notFound();

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin"
      title="App Marketplace"
      description="Choose the apps that appear in this distributor's supporter experience."
    >
      <FeaturesEditor distributor={distributor} slug={distributor.slug} initialState={prototypeState} />
    </AdminFrame>
  );
}
