'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, ExternalLink, PauseCircle, Play } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { PartnerOrganizationManagementModel } from '@/modules/organizations';

export function DistributorOrganizationList({
  model,
}: {
  model: PartnerOrganizationManagementModel;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function changeStatus(
    distributorId: string,
    status: 'active' | 'suspended'
  ) {
    setPendingId(distributorId);
    const response = await fetch(
      `/api/v1/organizations/${model.partner.id}/distributors/${distributorId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({ status }),
      }
    );
    setPendingId(null);
    if (!response.ok) {
      toast.error('The Distributor status could not be changed.');
      return;
    }
    toast.success(status === 'active' ? 'Distributor reactivated' : 'Distributor suspended');
    router.refresh();
  }

  return (
    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_140px_120px_auto] gap-3 border-b bg-zinc-50 px-4 py-3 text-xs font-medium uppercase tracking-wide text-zinc-500">
        <span>Organization</span>
        <span className="hidden sm:block">Vertical</span>
        <span>Status</span>
        <span className="text-right">Actions</span>
      </div>
      <div className="divide-y divide-zinc-200">
        {model.distributors.map((distributor) => (
          <div
            className="grid grid-cols-[minmax(0,1fr)_120px_auto] items-center gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_140px_120px_auto]"
            key={distributor.id}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-zinc-950 text-white">
                <Building2 className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{distributor.name}</span>
                <span className="block truncate text-xs text-zinc-500">
                  {distributor.defaultCurrency} · {distributor.timeZone}
                </span>
              </span>
            </div>
            <span className="hidden truncate text-sm text-zinc-600 sm:block">
              {distributor.vertical || 'Not specified'}
            </span>
            <span
              className={
                distributor.status === 'active'
                  ? 'w-fit rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700'
                  : 'w-fit rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700'
              }
            >
              {distributor.status}
            </span>
            <div className="flex justify-end gap-1">
              {distributor.status === 'active' ? (
                <Button asChild size="icon-sm" title="Open workspace" variant="ghost">
                  <Link href={`/networks/${distributor.id}/admin`}>
                    <ExternalLink className="size-4" />
                  </Link>
                </Button>
              ) : null}
              {model.permissions.canSuspend ? (
                <Button
                  aria-label={`${distributor.status === 'active' ? 'Suspend' : 'Reactivate'} ${distributor.name}`}
                  disabled={pendingId !== null}
                  onClick={() =>
                    void changeStatus(
                      distributor.id,
                      distributor.status === 'active' ? 'suspended' : 'active'
                    )
                  }
                  size="icon-sm"
                  title={distributor.status === 'active' ? 'Suspend' : 'Reactivate'}
                  variant="ghost"
                >
                  {distributor.status === 'active' ? (
                    <PauseCircle className="size-4" />
                  ) : (
                    <Play className="size-4" />
                  )}
                </Button>
              ) : null}
            </div>
          </div>
        ))}
        {model.distributors.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500">
            No governed Distributors yet.
          </div>
        ) : null}
      </div>
    </section>
  );
}
