"use client";

import { PartnerAdminPageFrame } from "@/components/admin/admin-page-frame";
import { PartnerPortfolioConsole } from "@/components/admin/partner-portfolio-console";
import { useWorkspace } from "@/components/auth/workspace-provider";

export default function PartnerAnalyticsPage() {
  const workspace = useWorkspace()?.selectedWorkspace;
  if (!workspace || workspace.type !== "partner") return null;
  return (
    <PartnerAdminPageFrame
      description="Transfer-aware bounded portfolio metrics from locally normalized mCards activity."
      title="Analytics"
    >
      <PartnerPortfolioConsole
        canExport={workspace.permissionKeys.includes("partner.analytics.export")}
        organizationId={workspace.organizationId}
      />
    </PartnerAdminPageFrame>
  );
}
