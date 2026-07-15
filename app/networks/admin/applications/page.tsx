import { ApplicationsManager } from "@/components/admin/applications-manager";
import { AdminFrame } from "@/components/admin/admin-frame";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { getApplications, getNetwork } from "@/lib/network-builder/service";

export default function ApplicationsPage() {
  const network = getNetwork();
  const applications = getApplications();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Applications"
      title="B2B inbound queue"
      description="Review assisted-path prospects, move them through triage, and approve the ones ready to become provisioned distributors."
    >
      <ApplicationsManager initialApplications={applications} />
    </AdminFrame>
  );
}
