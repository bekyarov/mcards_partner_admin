import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { AppConfigEditor } from "@/components/distributor/app-config-editor";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorBySlug, getPrototypeStateForDistributor } from "@/lib/network-builder/service";

export default async function DistributorAppConfigPage({ params }: { params: Promise<{ distributor: string }> }) {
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
      title="App and landing configuration"
      description="Manage public page copy, app theme colors, CTA language, and preview the customer-facing experience."
    >
      <AppConfigEditor slug={distributor.slug} distributor={distributor} initialState={prototypeState} />
    </AdminFrame>
  );
}
