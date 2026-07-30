"use client";

import { DistributorAdminPageFrame } from "@/components/admin/admin-page-frame";
import { DistributorAnalyticsConsole } from "@/components/admin/distributor-analytics-console";
import { useWorkspace } from "@/components/auth/workspace-provider";

export default function DistributorAnalyticsPage() {
  const workspace = useWorkspace()?.selectedWorkspace;
  if (!workspace || workspace.type !== "distributor") return null;
  return (
    <DistributorAdminPageFrame
      description="Declared metrics, bounded coverage, synchronization health, reconciliation, and expiring exports."
      title="Analytics"
    >
      <DistributorAnalyticsConsole
        canExport={workspace.permissionKeys.includes(
          "distributor.analytics.export"
        )}
        organizationId={workspace.organizationId}
      />
    </DistributorAdminPageFrame>
  );
}
