import { AdminFrame } from "@/components/admin/admin-frame";
import {
  PageBuilderStudio,
  pageBuilderSidebarSlotId,
  pageBuilderTopbarSlotId,
} from "@/components/admin/page-builder-studio";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getNetwork } from "@/lib/network-builder/service";

export default function NetworkLandingEditorPage() {
  const network = getNetwork();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Network Landing Page"
      title="Edit network public page"
      description="Build, preview, and share the B2B sales page distributors use to start a card network."
      hidePageHeader
      topContent={
        <div className="flex min-h-14 items-center justify-end px-4 lg:px-6">
          <div id={pageBuilderTopbarSlotId} />
        </div>
      }
      rightContent={<div id={pageBuilderSidebarSlotId} className="h-[calc(100vh-3.5rem)] min-h-0" />}
    >
      <PageBuilderStudio siteType="partner" mode="adminSidebar" previewPath="/networks/admin/landing/live" />
    </AdminFrame>
  );
}
