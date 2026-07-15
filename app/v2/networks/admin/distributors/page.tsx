import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame } from "@/components/v2/admin/admin-frame";
import { DistributorPipeline } from "@/components/v2/admin/distributor-pipeline";
import { groupAdminNav } from "@/lib/v2/admin-navigation";
import { v2Routes } from "@/lib/v2/routes";
import { getApplications, getDistributors, getNetwork } from "@/lib/v2/service";

export default function DistributorsPage() {
  const network = getNetwork();
  const applications = getApplications();
  const distributors = getDistributors();

  return (
    <AdminFrame
      scope={network.name}
      role="group_admin"
      navItems={groupAdminNav()}
      eyebrow="Partner Admin"
      title="Distributor pipeline"
      description="Track every distributor from application intake through review, provisioning, invitation, launch, and live operation."
      actions={(
        <Button asChild>
          <Link href={v2Routes.newDistributor}>
            <Plus className="size-4" />
            New distributor
          </Link>
        </Button>
      )}
    >
      <DistributorPipeline applications={applications} distributors={distributors} />
    </AdminFrame>
  );
}
