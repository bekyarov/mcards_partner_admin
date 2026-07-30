'use client';

import { useWorkspace } from '@/components/auth/workspace-provider';
import { SiteBuilderConsole } from '@/components/sites/site-builder-console';

export default function PartnerLandingBuilderPage() {
  const selectedWorkspace = useWorkspace()?.selectedWorkspace;
  if (!selectedWorkspace || selectedWorkspace.type !== 'partner') return null;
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
