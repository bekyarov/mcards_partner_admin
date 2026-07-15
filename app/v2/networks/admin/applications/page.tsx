import { ApplicationsManager } from "@/components/v2/admin/applications-manager";
import { AdminFrame } from "@/components/v2/admin/admin-frame";
import { groupAdminNav } from "@/lib/v2/admin-navigation";
import { getApplications, getNetwork } from "@/lib/v2/service";

export default function ApplicationsPage() {
  const network = getNetwork();
  const applications = getApplications();

  return (
    <AdminFrame
      scope={network.name}
      role="group_admin"
      navItems={groupAdminNav()}
      eyebrow="Applications"
      title="B2B inbound queue"
      description="Review assisted-path prospects, move them through triage, and approve the ones ready to become provisioned distributors."
    >
      <ApplicationsManager initialApplications={applications} />
    </AdminFrame>
  );
}
