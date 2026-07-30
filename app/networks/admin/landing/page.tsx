import { SiteBuilderConsole } from '@/components/sites/site-builder-console';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';

export default async function PartnerLandingBuilderPage() {
  const { selectedWorkspace } = await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  return (
    <SiteBuilderConsole
      capabilities={{
        preview:
          selectedWorkspace.permissionKeys.includes('partner.sites.preview'),
        publish:
          selectedWorkspace.permissionKeys.includes('partner.sites.publish'),
        write:
          selectedWorkspace.permissionKeys.includes('partner.sites.write'),
      }}
      organizationId={selectedWorkspace.organizationId}
      organizationName={selectedWorkspace.name}
      siteType="agency"
    />
  );
}
