import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Activity, Globe2, UsersRound, WalletCards } from 'lucide-react';
import { AdminFrame } from '@/components/admin/admin-frame';
import { VerticalIcon } from '@/components/admin/vertical-icon';
import { Button } from '@/components/ui/button';
import { MetricTile } from '@/components/shared/metric-tile';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { distributorAdminNav } from '@/lib/network-builder/admin-navigation';
import { routes } from '@/lib/network-builder/routes';
import { loadOrganizationSettings } from '@/modules/organizations';

export default async function DistributorAdminPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor: organizationId } = await params;
  const { session, selectedWorkspace } = await requirePortalWorkspace(
    'distributor',
    organizationId
  );
  if (
    !selectedWorkspace ||
    selectedWorkspace.organizationId !== organizationId
  ) {
    notFound();
  }
  const organization = await loadOrganizationSettings(db, {
    userId: session.user.id,
    organizationId,
    organizationType: 'distributor',
    requestId: crypto.randomUUID(),
  });
  return (
    <AdminFrame
      actions={
        selectedWorkspace.permissionKeys.includes('distributor.sites.read') ? (
          <Button asChild>
            <Link href={routes.distributorLandingEditor(organizationId)}>
              <Globe2 className="size-4" />
              Open site builder
            </Link>
          </Button>
        ) : null
      }
      description="Live identity, access, governance, and launch context for this Distributor organization."
      navItems={distributorAdminNav(organizationId)}
      role="network_admin"
      scope={organization.name}
      title="Overview"
    >
      <section className="grid gap-3 md:grid-cols-3">
        <MetricTile
          detail="Durable lifecycle state"
          icon={Activity}
          label="Organization status"
          tone="teal"
          value={organization.status}
        />
        <MetricTile
          detail={
            selectedWorkspace.roleTemplateKeys
              .join(', ')
              .replaceAll('_', ' ') || 'No roles'
          }
          icon={UsersRound}
          label="Active roles"
          tone="blue"
          value={String(selectedWorkspace.roleTemplateKeys.length)}
        />
        <MetricTile
          detail={
            selectedWorkspace.governingPartnerOrganizationId
              ? 'Includes governing Agency access'
              : 'Direct or platform organization access'
          }
          icon={WalletCards}
          label="Access path"
          tone="slate"
          value={selectedWorkspace.accessPaths.join(' + ')}
        />
      </section>
      {selectedWorkspace.experience ? (
        <section className="mt-6 flex gap-4 rounded-lg border bg-white p-6 shadow-sm">
          <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-zinc-950 text-white">
            <VerticalIcon
              className="size-5"
              iconKey={selectedWorkspace.experience.vertical.iconKey}
            />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {selectedWorkspace.experience.vertical.label} experience · v
              {selectedWorkspace.experience.vertical.version}
            </p>
            <h2 className="mt-1 font-semibold text-zinc-950">
              Built around{' '}
              {selectedWorkspace.experience.terminology.memberPlural}
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600">
              {selectedWorkspace.experience.vertical.description}
            </p>
          </div>
        </section>
      ) : null}
      <div className="mt-6 rounded-lg border bg-white p-6 shadow-sm">
        <h2 className="font-semibold">
          Amber administration is production-backed
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
          Identity, team access, governance history, organization settings,
          program configuration, and the public site builder use durable local
          state. Provider mappings and provider-side launch operations remain
          controlled by platform governance.
        </p>
        <div className="mt-5 flex gap-3">
          {selectedWorkspace.permissionKeys.includes(
            'distributor.members.read'
          ) ? (
            <Button asChild>
              <Link href={routes.distributorTeam(organizationId)}>
                Manage team
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href={routes.distributorSettings(organizationId)}>
              Organization settings
            </Link>
          </Button>
        </div>
      </div>
    </AdminFrame>
  );
}
