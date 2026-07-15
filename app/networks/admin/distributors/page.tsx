import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminFrame } from "@/components/admin/admin-frame";
import { DistributorPipeline } from "@/components/admin/distributor-pipeline";
import { partnerAdminNav } from "@/lib/network-builder/admin-navigation";
import { routes } from "@/lib/network-builder/routes";
import { getApplications, getDistributors, getNetwork } from "@/lib/network-builder/service";

export default function DistributorsPage() {
  const network = getNetwork();
  const applications = getApplications();
  const distributors = getDistributors();

  return (
    <AdminFrame
      scope={network.name}
      role="partner_admin"
      navItems={partnerAdminNav()}
      eyebrow="Partner Admin"
      title="Distributor pipeline"
      description="Track every distributor from application intake through review, provisioning, invitation, launch, and live operation."
      actions={(
        <Button asChild>
          <Link href={routes.newDistributor}>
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
