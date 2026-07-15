import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/v2/admin/admin-frame";
import { FeaturesEditor } from "@/components/v2/distributor/features-editor";
import { distributorAdminNav } from "@/lib/v2/admin-navigation";
import { getDistributorBySlug, getPrototypeStateForDistributor } from "@/lib/v2/service";

export default async function DistributorFeaturesPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const prototypeState = getPrototypeStateForDistributor(distributor.id);
  if (!prototypeState) notFound();

  return (
    <AdminFrame
      scope={distributor.name}
      role="distributor_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Admin"
      title="App Marketplace"
      description="Choose the apps that appear in this distributor's supporter experience."
    >
      <FeaturesEditor distributor={distributor} slug={distributor.slug} initialState={prototypeState} />
    </AdminFrame>
  );
}
