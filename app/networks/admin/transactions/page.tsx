"use client";

import { PartnerAdminPageFrame } from "@/components/admin/admin-page-frame";
import { AgencyTransactionsConsole } from "@/components/admin/transactions-manager";
import { useWorkspace } from "@/components/auth/workspace-provider";

export default function PartnerTransactionsPage() {
  const workspace = useWorkspace()?.selectedWorkspace;
  if (!workspace || workspace.type !== "partner") return null;
  return (
    <PartnerAdminPageFrame
      description="Search and inspect transaction activity across every distributor in the network."
      title="Transactions"
    >
      <AgencyTransactionsConsole
        organizationId={workspace.organizationId}
      />
    </PartnerAdminPageFrame>
  );
}
