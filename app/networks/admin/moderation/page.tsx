import { AdminFrame } from "@/components/admin/admin-frame";
import { ModerationManager } from "@/components/admin/moderation-manager";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getDistributors, getNetwork } from "@/lib/network-builder/service";

export default function GroupModerationPage() {
  const network = getNetwork();
  const distributors = getDistributors();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Moderation"
      title="Review queue"
      description="Review distributor-submitted content and configuration changes before they go live across the network."
    >
      <ModerationManager distributors={distributors} />
    </AdminFrame>
  );
}
