import { notFound } from "next/navigation";
import { AdminFrame } from "@/components/admin/admin-frame";
import { CampaignsManager } from "@/components/distributor/campaigns-manager";
import { distributorAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { getDistributorBySlug } from "@/lib/network-builder/service";

export default async function DistributorCampaignsPage({ params }: { params: Promise<{ distributor: string }> }) {
  const { distributor: slug } = await params;
  const distributor = getDistributorBySlug(slug);
  if (!distributor) notFound();
  const profile = getDistributorVerticalProfile(distributor.type);

  return (
    <AdminFrame
      scope={distributor.name}
      role="network_admin"
      navItems={distributorAdminNav(distributor.slug)}
      eyebrow={profile.engagementSectionLabel}
      title={profile.campaignLabel}
      description={
        profile.type === "church"
          ? "Create and manage fundraising initiatives, campaign goals, and giver-facing giving drives."
          : `Create and manage ${profile.memberSingular} initiatives, goals, and engagement campaigns.`
      }
    >
      <CampaignsManager distributorName={distributor.name} profile={profile} />
    </AdminFrame>
  );
}
