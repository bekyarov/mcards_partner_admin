import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/v2/admin/admin-frame";
import { AppConfigEditor } from "@/components/v2/distributor/app-config-editor";
import { distributorAdminNav } from "@/lib/v2/admin-navigation";
import { getDistributorBySlug, getPrototypeStateForDistributor } from "@/lib/v2/service";

export default async function DistributorAppConfigPage({ params }: { params: Promise<{ distributor: string }> }) {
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
      title="App and landing configuration"
      description="Manage public page copy, app theme colors, CTA language, and preview the customer-facing experience."
    >
      <AppConfigEditor slug={distributor.slug} distributor={distributor} initialState={prototypeState} />
    </AdminFrame>
  );
}
