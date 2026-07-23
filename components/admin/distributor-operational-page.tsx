import { notFound } from 'next/navigation';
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
}: {
  organizationId: string;
  title: string;
  description: string;
  permission: PermissionKey;
  surfaces: readonly LyraReadSurface[];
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
        <LyraReadConsole organizationId={organizationId} surfaces={surfaces} />
      ) : (
        <section className="rounded-lg border bg-white p-6 text-sm shadow-sm">
          Your local role does not grant <code>{permission}</code>. Provider
          credentials cannot expand local access.
        </section>
      )}
    </AdminFrame>
  );
}
