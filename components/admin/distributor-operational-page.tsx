"use client";

import { AdminFrame } from '@/components/admin/admin-frame';
import { OperationalCardholderControls } from '@/components/admin/operational-cardholder-controls';
import {
  LyraReadConsole,
  type LyraReadSurface,
} from '@/components/admin/lyra-read-console';
import { useWorkspace } from '@/components/auth/workspace-provider';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';
import type { PermissionKey } from '@/modules/identity-access/domain/catalog';
import type { DistributorNavigationKey } from '@/modules/organizations';

export function DistributorOperationalPage({
  title,
  description,
  permission,
  surfaces,
  controlPermission,
  navigationKey,
}: {
  title: string;
  description: string;
  permission: PermissionKey;
  surfaces: readonly LyraReadSurface[];
  controlPermission?: PermissionKey;
  navigationKey?: DistributorNavigationKey;
}) {
  const selectedWorkspace = useWorkspace()?.selectedWorkspace;
  if (!selectedWorkspace || selectedWorkspace.type !== 'distributor') return null;
  const organizationId = selectedWorkspace.organizationId;
  const experience = selectedWorkspace.experience;
  const resolvedTitle =
    (navigationKey
      ? experience?.navigationLabels[navigationKey]
      : undefined) ?? title;
  const resolvedDescription =
    navigationKey === 'cardholders'
      ? `Search ${experience?.terminology.memberPlural.toLowerCase() ?? 'cardholders'}, inspect issue status, and review mapped cards.`
      : navigationKey === 'activity'
        ? `Review ${experience?.terminology.activityPlural.toLowerCase() ?? 'activity'}, inspect recent records, and prepare operational workflows.`
        : navigationKey === 'campaigns'
          ? 'Review provider campaigns, delivery status, and activation activity.'
          : description;
  const surfaceLabelOverrides = {
    cardholders:
      experience?.terminology.memberPlural.replace(/^./, (letter) =>
        letter.toUpperCase()
      ),
    transactions:
      experience?.terminology.activityPlural.replace(/^./, (letter) =>
        letter.toUpperCase()
      ),
  };
  const canUseControls = Boolean(
    controlPermission
      && selectedWorkspace.permissionKeys.includes(controlPermission)
  );
  const isCardholderPage =
    surfaces.length === 1 && surfaces[0] === 'cardholders';
  return (
    <AdminFrame
      description={resolvedDescription}
      navItems={distributorAdminNav(organizationId)}
      preferProvidedTitle
      role="network_admin"
      scope={selectedWorkspace.name}
      title={resolvedTitle}
    >
      {selectedWorkspace.permissionKeys.includes(permission) ? (
        <div className="space-y-6">
          <div
            className={
              isCardholderPage
                ? 'grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]'
                : undefined
            }
          >
            <LyraReadConsole
              labelOverrides={surfaceLabelOverrides}
              organizationId={organizationId}
              organizationName={selectedWorkspace.name}
              surfaces={surfaces}
            />
            {canUseControls ? (
              <OperationalCardholderControls organizationId={organizationId} />
            ) : null}
            {isCardholderPage && controlPermission
              && !canUseControls ? (
                <aside className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm shadow-zinc-200/70">
                  <h2 className="font-semibold text-zinc-950">
                    Provider-managed records
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-zinc-600">
                    Cardholders are synchronized from the confirmed mCards
                    mapping. Profile and card-status changes require an active,
                    approved platform support elevation.
                  </p>
                  <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                    Cardholder self-service remains disabled under D12.
                  </div>
                </aside>
              ) : null}
          </div>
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
