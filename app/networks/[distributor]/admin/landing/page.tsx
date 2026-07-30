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
      capabilities={{
        preview: selectedWorkspace.permissionKeys.includes(
          'distributor.sites.preview'
        ),
        publish: selectedWorkspace.permissionKeys.includes(
          'distributor.sites.submit'
        ),
        write: selectedWorkspace.permissionKeys.includes(
          'distributor.sites.write'
        ),
      }}
      organizationId={organizationId}
      organizationName={selectedWorkspace.name}
      siteType="distributor"
      governingAgencyOrganizationId={
        selectedWorkspace.governingPartnerOrganizationId
      }
    />
  );
}
