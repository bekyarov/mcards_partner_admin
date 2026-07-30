"use client";

import { AgencyDistributionConsole } from "@/components/admin/agency-distribution-console";
import { PartnerAdminPageFrame } from "@/components/admin/admin-page-frame";
import { useWorkspace } from "@/components/auth/workspace-provider";

export default function PartnerProviderPage() {
  const workspace = useWorkspace()?.selectedWorkspace;
  if (!workspace || workspace.type !== "partner") return null;
  return (
    <PartnerAdminPageFrame
      description="Read-only mCards feature and distribution topology, restricted to locally governed resources."
      title="Provider distribution"
    >
      <AgencyDistributionConsole
        canRequest={workspace.permissionKeys.includes(
          "partner.integrations.manage"
        )}
        organizationId={workspace.organizationId}
      />
    </PartnerAdminPageFrame>
  );
}
