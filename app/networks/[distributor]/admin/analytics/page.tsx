import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/admin-frame';
import { DistributorAnalyticsConsole } from '@/components/admin/distributor-analytics-console';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';

export default async function DistributorAnalyticsPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor } = await params;
  const { selectedWorkspace } = await requirePortalWorkspace(
    'distributor',
    distributor
  );
  if (
    !selectedWorkspace ||
    selectedWorkspace.organizationId !== distributor ||
    !selectedWorkspace.permissionKeys.includes('distributor.analytics.read')
  ) {
    notFound();
  }
  return (
    <AdminFrame
      description="Declared metrics, bounded coverage, synchronization health, reconciliation, and expiring exports."
      navItems={distributorAdminNav(distributor)}
      preferProvidedTitle
      role="network_admin"
      scope={selectedWorkspace.name}
      title="Analytics"
    >
      <DistributorAnalyticsConsole
        canExport={selectedWorkspace.permissionKeys.includes(
          'distributor.analytics.export'
        )}
        organizationId={distributor}
      />
    </AdminFrame>
  );
}
