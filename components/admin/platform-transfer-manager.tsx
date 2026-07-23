'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, RotateCcw, ShieldAlert, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type {
  DistributorTransferStatus,
  PlatformTransferManagementModel,
} from '@/modules/organizations';
import { cn } from '@/lib/utils';

type OverrideAction = 'execute' | 'cancel' | 'retry';

export function PlatformTransferManager({
  model,
}: {
  model: PlatformTransferManagementModel;
}) {
  const router = useRouter();
  const [selection, setSelection] = useState<{
    id: string;
    action: OverrideAction;
    distributorName: string;
  } | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reconciliation, setReconciliation] = useState<{
    transferId: string;
    component: string;
    distributorName: string;
  } | null>(null);
  const [evidenceReference, setEvidenceReference] = useState('');

  async function applyOverride() {
    if (!selection) return;
    setSubmitting(true);
    const response = await fetch(`/api/v1/platform/transfers/${selection.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
        'X-Request-ID': crypto.randomUUID(),
      },
      body: JSON.stringify({ action: selection.action, reason }),
    });
    setSubmitting(false);
    if (!response.ok) {
      toast.error('The transfer override could not be applied.');
      return;
    }
    setSelection(null);
    setReason('');
    toast.success(`Transfer ${selection.action} override applied`);
    router.refresh();
  }

  async function resolveReconciliation() {
    if (!reconciliation) return;
    setSubmitting(true);
    const response = await fetch(
      `/api/v1/platform/transfers/${reconciliation.transferId}/reconciliation/${reconciliation.component}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({ reason, evidenceReference }),
      }
    );
    setSubmitting(false);
    if (!response.ok) {
      toast.error('The reconciliation evidence could not be recorded.');
      return;
    }
    setReconciliation(null);
    setReason('');
    setEvidenceReference('');
    toast.success('Transfer reconciliation item resolved');
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-red-700">Platform governance</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Distributor transfer control</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
            Review transfer state, execute audited emergency overrides, or retry a dead-lettered scheduled transfer.
          </p>
        </div>
        <Button asChild variant="outline"><Link href="/workspaces">Back to workspaces</Link></Button>
      </div>

      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
        <div className="divide-y divide-zinc-200">
          {model.transfers.map((transfer) => (
            <div className="grid gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1.3fr)_180px_180px_auto] lg:items-center" key={transfer.id}>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{transfer.distributorName}</p>
                <p className="mt-1 flex items-center gap-1 text-xs text-zinc-500">
                  {transfer.sourcePartnerName}<ArrowRight className="size-3" />{transfer.targetPartnerName}
                </p>
                {transfer.failureCode ? <p className="mt-1 text-xs text-red-600">Failure: {transfer.failureCode}</p> : null}
                {transfer.providerWritesBlocked ? (
                  <p className="mt-1 text-xs font-medium text-red-700">
                    Provider writes blocked pending reconciliation
                  </p>
                ) : null}
              </div>
              <div>
                <StatusPill status={transfer.status} />
                <p className="mt-2 text-xs text-zinc-500">
                  {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(transfer.requestedAt))}
                </p>
              </div>
              <div className="text-xs text-zinc-500">
                <p>Source: {transfer.sourceDecision ?? 'pending'}</p>
                <p className="mt-1">Target: {transfer.targetDecision ?? 'pending'}</p>
              </div>
              <div className="flex justify-end gap-1">
                {model.canOverride && canExecute(transfer.status) ? (
                  <Button onClick={() => setSelection({ id: transfer.id, action: 'execute', distributorName: transfer.distributorName })} size="sm">
                    <ShieldAlert className="size-4" />Execute override
                  </Button>
                ) : null}
                {model.canOverride && transfer.status === 'failed' ? (
                  <Button onClick={() => setSelection({ id: transfer.id, action: 'retry', distributorName: transfer.distributorName })} size="sm" variant="outline">
                    <RotateCcw className="size-4" />Retry
                  </Button>
                ) : null}
                {model.canOverride && canCancel(transfer.status) ? (
                  <Button aria-label="Cancel transfer" onClick={() => setSelection({ id: transfer.id, action: 'cancel', distributorName: transfer.distributorName })} size="icon-sm" title="Cancel transfer" variant="ghost">
                    <X className="size-4" />
                  </Button>
                ) : null}
              </div>
              {transfer.reconciliationItems.length > 0 ? (
                <div className="grid gap-2 border-t border-zinc-100 pt-3 lg:col-span-4 lg:grid-cols-2">
                  {transfer.reconciliationItems.map((item) => (
                    <div className="flex items-center justify-between gap-3 rounded-md bg-zinc-50 px-3 py-2" key={item.component}>
                      <div>
                        <p className="text-xs font-medium capitalize">
                          {item.component.replaceAll('_', ' ')}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {item.status.replaceAll('_', ' ')}
                          {item.blocksProviderWrites ? ' · blocks writes' : ''}
                        </p>
                      </div>
                      {model.canOverride && item.status !== 'resolved' ? (
                        <Button
                          onClick={() =>
                            setReconciliation({
                              transferId: transfer.id,
                              component: item.component,
                              distributorName: transfer.distributorName,
                            })
                          }
                          size="sm"
                          variant="outline"
                        >
                          Record recovery
                        </Button>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
          {model.transfers.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-zinc-500">No transfer records yet.</p>
          ) : null}
        </div>
      </section>

      <Dialog open={selection !== null} onOpenChange={(open) => !open && setSelection(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="capitalize">{selection?.action} transfer override</DialogTitle>
            <DialogDescription>
              This critical platform action is immutable and audited for {selection?.distributorName}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-3">
            <Label htmlFor="override-reason">Required reason</Label>
            <Input id="override-reason" maxLength={2000} onChange={(event) => setReason(event.target.value)} value={reason} />
          </div>
          <DialogFooter>
            <Button onClick={() => setSelection(null)} variant="outline">Cancel</Button>
            <Button disabled={!reason.trim() || submitting} onClick={() => void applyOverride()} variant={selection?.action === 'cancel' ? 'destructive' : 'default'}>
              {submitting ? 'Applying…' : 'Apply override'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={reconciliation !== null}
        onOpenChange={(open) => !open && setReconciliation(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Resolve transfer reconciliation</DialogTitle>
            <DialogDescription>
              Record independently verified recovery evidence for{' '}
              {reconciliation?.component.replaceAll('_', ' ')} on{' '}
              {reconciliation?.distributorName}. This does not perform a
              provider mutation.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-3">
            <div className="grid gap-2">
              <Label htmlFor="reconciliation-evidence">Evidence reference</Label>
              <Input
                id="reconciliation-evidence"
                maxLength={500}
                onChange={(event) => setEvidenceReference(event.target.value)}
                placeholder="Validation run, incident, or approved change ID"
                value={evidenceReference}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="reconciliation-reason">Resolution note</Label>
              <Input
                id="reconciliation-reason"
                maxLength={2000}
                onChange={(event) => setReason(event.target.value)}
                value={reason}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setReconciliation(null)} variant="outline">
              Cancel
            </Button>
            <Button
              disabled={
                !reason.trim() || !evidenceReference.trim() || submitting
              }
              onClick={() => void resolveReconciliation()}
            >
              {submitting ? 'Recording…' : 'Record resolution'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function canExecute(status: DistributorTransferStatus) {
  return ['requested', 'source_approved', 'target_approved', 'scheduled'].includes(status);
}

function canCancel(status: DistributorTransferStatus) {
  return ['requested', 'source_approved', 'target_approved', 'scheduled', 'failed'].includes(status);
}

function StatusPill({ status }: { status: DistributorTransferStatus }) {
  return <span className={cn('inline-flex w-fit rounded-full px-2 py-1 text-xs font-medium capitalize', status === 'completed' && 'bg-emerald-50 text-emerald-700', status === 'failed' && 'bg-red-50 text-red-700', ['requested', 'source_approved', 'target_approved', 'scheduled', 'executing'].includes(status) && 'bg-amber-50 text-amber-700', status === 'cancelled' && 'bg-zinc-100 text-zinc-600')}>{status.replaceAll('_', ' ')}</span>;
}
