import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/admin-frame';
import { PartnerPortfolioConsole } from '@/components/admin/partner-portfolio-console';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';

export default async function PartnerAnalyticsPage() {
  const { selectedWorkspace } = await requirePortalWorkspace('partner');
  if (
    !selectedWorkspace ||
    !selectedWorkspace.permissionKeys.includes('partner.analytics.read')
  ) {
    notFound();
  }
  return (
    <AdminFrame
      description="Transfer-aware bounded portfolio metrics from locally normalized mCards activity."
      navItems={partnerAdminNav()}
      preferProvidedTitle
      role="partner_admin"
      scope={selectedWorkspace.name}
      title="Analytics"
    >
      <PartnerPortfolioConsole
        canExport={selectedWorkspace.permissionKeys.includes(
          'partner.analytics.export'
        )}
        organizationId={selectedWorkspace.organizationId}
      />
    </AdminFrame>
  );
}
