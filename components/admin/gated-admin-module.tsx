import { LockKeyhole } from 'lucide-react';
import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/admin-frame';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import {
  distributorAdminNav,
  partnerAdminNav,
} from '@/lib/network-builder/admin-navigation';

function Notice({ phase, capability }: { phase: string; capability: string }) {
  return (
    <section
      aria-labelledby="gated-module-title"
      className="rounded-lg border border-zinc-200 bg-white p-6 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-zinc-100">
          <LockKeyhole className="size-5" />
        </span>
        <div>
          <h2 className="font-semibold" id="gated-module-title">
            Capability not enabled
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            {capability} remains unavailable until {phase} supplies its durable
            model, authorization, provider adapter, failure handling, and
            release evidence. No fixture or browser-local data is used as a
            fallback.
          </p>
        </div>
      </div>
    </section>
  );
}

export async function PartnerGatedModulePage({
  title,
  capability,
  phase,
}: {
  title: string;
  capability: string;
  phase: string;
}) {
  const { selectedWorkspace } = await requirePortalWorkspace('partner');
  if (!selectedWorkspace) return null;
  return (
    <AdminFrame
      description={`${capability} is explicitly gated pending its production vertical slice.`}
      navItems={partnerAdminNav()}
      preferProvidedTitle
      role="partner_admin"
      scope={selectedWorkspace.name}
      title={title}
    >
      <Notice capability={capability} phase={phase} />
    </AdminFrame>
  );
}

export async function DistributorGatedModulePage({
  organizationId,
  title,
  capability,
  phase,
}: {
  organizationId: string;
  title: string;
  capability: string;
  phase: string;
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
      description={`${capability} is explicitly gated pending its production vertical slice.`}
      navItems={distributorAdminNav(organizationId)}
      preferProvidedTitle
      role="network_admin"
      scope={selectedWorkspace.name}
      title={title}
    >
      <Notice capability={capability} phase={phase} />
    </AdminFrame>
  );
}
