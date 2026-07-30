import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdminFrame } from '@/components/admin/admin-frame';
import {
  LyraReadConsole,
  type LyraReadSurface,
} from '@/components/admin/lyra-read-console';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';
import type { PermissionKey } from '@/modules/identity-access/domain/catalog';

export async function DistributorOperationalPage({
  organizationId,
  title,
  description,
  permission,
  surfaces,
  controlPermission,
  controls,
}: {
  organizationId: string;
  title: string;
  description: string;
  permission: PermissionKey;
  surfaces: readonly LyraReadSurface[];
  controlPermission?: PermissionKey;
  controls?: ReactNode;
}) {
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
    <AdminFrame
      description={description}
      navItems={distributorAdminNav(organizationId)}
      preferProvidedTitle
      role="network_admin"
      scope={selectedWorkspace.name}
      title={title}
    >
      {selectedWorkspace.permissionKeys.includes(permission) ? (
        <div className="space-y-6">
          <LyraReadConsole organizationId={organizationId} surfaces={surfaces} />
          {controls && controlPermission
            && selectedWorkspace.permissionKeys.includes(controlPermission)
            ? controls
            : null}
          {controls && controlPermission
            && !selectedWorkspace.permissionKeys.includes(controlPermission)
            ? (
                <section className="rounded-lg border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
                  Profile and card-status mutations are available only to
                  platform operators or support staff with an active,
                  approved elevation. Cardholder self-service remains disabled
                  under D12.
                </section>
              )
            : null}
        </div>
      ) : (
        <section className="rounded-lg border bg-white p-6 text-sm shadow-sm">
          Your local role does not grant <code>{permission}</code>. Provider
          credentials cannot expand local access.
        </section>
      )}
    </AdminFrame>
  );
}
