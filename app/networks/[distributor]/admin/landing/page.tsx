import { notFound } from 'next/navigation';
import { SiteBuilderConsole } from '@/components/sites/site-builder-console';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';

export default async function DistributorLandingPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor: organizationId } = await params;
  const { selectedWorkspace } = await requirePortalWorkspace(
    'distributor',
    organizationId
  );
  if (
    !selectedWorkspace ||
    selectedWorkspace.organizationId !== organizationId
  ) {
    notFound();
  }
  return (
    <SiteBuilderConsole
      organizationId={organizationId}
      siteType="distributor"
      governingAgencyOrganizationId={
        selectedWorkspace.governingPartnerOrganizationId
      }
    />
  );
}
