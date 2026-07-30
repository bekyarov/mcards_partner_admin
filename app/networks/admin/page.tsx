import Link from 'next/link';
import { Suspense } from 'react';
import { Activity, Building2, Clock, Globe2, Plus } from 'lucide-react';
import { AdminSection } from '@/components/admin/admin-frame';
import {
  AdminContentLoading,
  PartnerAdminPageFrame,
} from '@/components/admin/admin-page-frame';
import { PermissionGate } from '@/components/auth/workspace-provider';
import { Button } from '@/components/ui/button';
import { MetricTile } from '@/components/shared/metric-tile';
import { routes } from '@/lib/network-builder/routes';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { loadPartnerOrganizationManagement } from '@/modules/organizations';

export default function PartnerAdminPage() {
  return (
    <PartnerAdminPageFrame
      actions={
        <div className="flex flex-wrap gap-2">
          <PermissionGate permission="partner.sites.read">
            <Button asChild variant="outline">
              <Link href={routes.networkLandingEditor}>
                <Globe2 className="size-4" />
                Open site builder
              </Link>
            </Button>
          </PermissionGate>
          <PermissionGate permission="partner.distributors.provision">
            <Button asChild>
              <Link href={routes.newDistributor}>
                <Plus className="size-4" />
                New Distributor
              </Link>
            </Button>
          </PermissionGate>
        </div>
      }
      description="Live organization and governance status for this Agency workspace."
      title="Dashboard"
    >
      <Suspense
        fallback={<AdminContentLoading label="Loading Agency metrics…" variant="cards" />}
      >
        <PartnerDashboardContent />
      </Suspense>
    </PartnerAdminPageFrame>
  );
}

async function PartnerDashboardContent() {
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  const model = await loadPartnerOrganizationManagement(db, {
    userId: session.user.id,
    partnerOrganizationId: selectedWorkspace.organizationId,
    requestId: crypto.randomUUID(),
  });
  const active = model.distributors.filter(({ status }) => status === 'active');
  const suspended = model.distributors.filter(
    ({ status }) => status === 'suspended'
  );
  return (
    <>
      <section className="grid gap-3 md:grid-cols-3">
        <MetricTile
          detail="Current governance relationships"
          icon={Building2}
          label="Governed Distributors"
          tone="teal"
          value={String(model.distributors.length)}
        />
        <MetricTile
          detail="Available workspaces"
          icon={Activity}
          label="Active"
          tone="blue"
          value={String(active.length)}
        />
        <MetricTile
          detail="Access and operations paused"
          icon={Clock}
          label="Suspended"
          tone="amber"
          value={String(suspended.length)}
        />
      </section>
      <AdminSection
        className="mt-6"
        description="Current durable organization records. Provider resources never define this list."
        title="Distributor organizations"
      >
        <div className="divide-y">
          {model.distributors.slice(0, 8).map((distributor) => (
            <div
              className="flex items-center justify-between gap-4 px-4 py-3"
              key={distributor.id}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {distributor.name}
                </p>
                <p className="text-xs text-zinc-500">
                  {distributor.vertical || 'Unspecified vertical'} ·{' '}
                  {distributor.defaultCurrency}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-medium capitalize text-zinc-700">
                  {distributor.status}
                </span>
                {distributor.status === 'active' ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href={routes.distributorAdmin(distributor.id)}>
                      Open
                    </Link>
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
          {model.distributors.length === 0 ? (
            <p className="p-8 text-center text-sm text-zinc-500">
              No governed Distributors yet.
            </p>
          ) : null}
        </div>
      </AdminSection>
    </>
  );
}
