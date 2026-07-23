import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdminFrame, AdminSection } from '@/components/admin/admin-frame';
import { Button } from '@/components/ui/button';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import { partnerAdminNav } from '@/lib/network-builder/admin-navigation';
import { loadPartnerOrganizationManagement } from '@/modules/organizations';

export default async function DistributorDetailPage({
  params,
}: {
  params: Promise<{ distributor: string }>;
}) {
  const { distributor: distributorId } = await params;
  const { session, selectedWorkspace } =
    await requirePortalWorkspace('partner');
  if (!selectedWorkspace) notFound();
  const model = await loadPartnerOrganizationManagement(db, {
    userId: session.user.id,
    partnerOrganizationId: selectedWorkspace.organizationId,
    requestId: crypto.randomUUID(),
  });
  const distributor = model.distributors.find(({ id }) => id === distributorId);
  if (!distributor) notFound();
  return (
    <AdminFrame
      actions={
        distributor.status === 'active' ? (
          <Button asChild>
            <Link href={`/networks/${distributor.id}/admin`}>
              Open Distributor workspace
            </Link>
          </Button>
        ) : null
      }
      description="Durable local organization and current governance facts."
      navItems={partnerAdminNav()}
      preferProvidedTitle
      role="partner_admin"
      scope={model.partner.name}
      title={distributor.name}
    >
      <AdminSection title="Organization summary">
        <dl className="grid gap-5 p-5 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-zinc-500">Status</dt>
            <dd className="mt-1 font-medium capitalize">{distributor.status}</dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Vertical</dt>
            <dd className="mt-1 font-medium">
              {distributor.vertical || 'Not specified'}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Default currency</dt>
            <dd className="mt-1 font-medium">{distributor.defaultCurrency}</dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Time zone</dt>
            <dd className="mt-1 font-medium">{distributor.timeZone}</dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Governed since</dt>
            <dd className="mt-1 font-medium">
              {new Date(distributor.governedSince).toLocaleString()}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-zinc-500">Governance relationship</dt>
            <dd className="mt-1 break-all font-mono text-xs">
              {distributor.relationshipId}
            </dd>
          </div>
        </dl>
      </AdminSection>
    </AdminFrame>
  );
}
