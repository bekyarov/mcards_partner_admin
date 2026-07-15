import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import {
  PageBuilderStudio,
  pageBuilderSidebarSlotId,
  pageBuilderTopbarSlotId,
} from "@/components/admin/page-builder-studio";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorBySlug, getNetwork } from "@/lib/network-builder/service";

export default async function DistributorLandingEditorPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const network = getNetwork();

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow="Distributor Landing Page"
      title="Edit public cardholder page"
      description={`Part of ${network.name}. Edit the end-user landing page for ${distributor.name}.`}
      hidePageHeader
      topContent={
        <div className="flex min-h-14 items-center justify-end px-4 lg:px-6">
          <div id={pageBuilderTopbarSlotId} />
        </div>
      }
      rightContent={<div id={pageBuilderSidebarSlotId} className="h-[calc(100vh-3.5rem)] min-h-0" />}
    >
      <PageBuilderStudio siteType="distributor" mode="adminSidebar" previewPath="/networks/admin/landing/live" />
    </AdminFrame>
  );
}
