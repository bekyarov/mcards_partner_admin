import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/admin-frame';
import { AgencyDistributionConsole } from '@/components/admin/agency-distribution-console';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';

export default async function PartnerProviderPage() {
  const { selectedWorkspace } = await requirePortalWorkspace('partner');
  if (!selectedWorkspace) notFound();
  if (
    !selectedWorkspace.permissionKeys.includes('partner.integrations.read')
  ) {
    notFound();
  }
  return (
    <AdminFrame
      description="Read-only mCards feature and distribution topology, restricted to locally governed resources."
      navItems={partnerAdminNav()}
      preferProvidedTitle
      role="partner_admin"
      scope={selectedWorkspace.name}
      title="Provider distribution"
    >
      <AgencyDistributionConsole
        canRequest={selectedWorkspace.permissionKeys.includes(
          'partner.integrations.manage'
        )}
        organizationId={selectedWorkspace.organizationId}
      />
    </AdminFrame>
  );
}
