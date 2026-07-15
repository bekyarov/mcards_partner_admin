import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { OneTimeCampaigns } from "@/components/distributor/one-time-campaigns";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { getDistributorBySlug } from "@/lib/network-builder/service";

export default async function PromotionCampaignsPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const profile = getDistributorVerticalProfile(distributor.type);

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(slug)}
      title="One-time campaigns"
      description={`Create and review email, SMS, and push campaigns for ${profile.memberPlural}.`}
    >
      <OneTimeCampaigns />
    </AdminFrame>
  );
}
