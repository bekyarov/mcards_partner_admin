import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/admin-frame';
import { PartnerPortfolioConsole } from '@/components/admin/partner-portfolio-console';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';

export default async function PartnerTransactionsPage() {
  const { selectedWorkspace } = await requirePortalWorkspace('partner');
  if (
    !selectedWorkspace ||
    !selectedWorkspace.permissionKeys.includes('partner.analytics.read')
  ) {
    notFound();
  }
  return (
    <AdminFrame
      description="Recent transaction activity constrained by current governance and explicit transfer-history policy."
      navItems={partnerAdminNav()}
      preferProvidedTitle
      role="partner_admin"
      scope={selectedWorkspace.name}
      title="Transactions"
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
