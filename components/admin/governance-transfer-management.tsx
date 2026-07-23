'use client';

import { useState } from 'react';
import { ArrowRight, Check, ShieldCheck, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type {
  GovernedDistributor,
  PartnerTransferManagementModel,
} from '@/modules/organizations';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function GovernanceTransferManagement({
  distributors,
  model,
}: {
  distributors: GovernedDistributor[];
  model: PartnerTransferManagementModel;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [distributorId, setDistributorId] = useState(distributors[0]?.id ?? '');
  const [targetPartnerId, setTargetPartnerId] = useState(model.targetPartners[0]?.id ?? '');
  const [reason, setReason] = useState('');
  const [sourceHistory, setSourceHistory] = useState(true);
  const [targetHistory, setTargetHistory] = useState(false);
  const [scheduledFor, setScheduledFor] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function requestTransfer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPendingId('new');
    const response = await fetch(`/api/v1/organizations/${model.partnerId}/transfers`, {
      method: 'POST',
      headers: requestHeaders(),
      body: JSON.stringify({
        distributorOrganizationId: distributorId,
        targetPartnerOrganizationId: targetPartnerId,
        reason: reason || null,
        sourceRetainsHistoricalAccess: sourceHistory,
        targetReceivesFullHistory: targetHistory,
        scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : null,
      }),
    });
    setPendingId(null);
    if (!response.ok) {
      toast.error('The transfer request could not be created.');
      return;
    }
    setOpen(false);
    setReason('');
    setScheduledFor('');
    toast.success('Transfer request created');
    router.refresh();
  }

  async function decide(
    transferId: string,
    action: 'approve' | 'reject' | 'cancel'
  ) {
    setPendingId(transferId);
    const response = await fetch(
      `/api/v1/organizations/${model.partnerId}/transfers/${transferId}`,
      {
        method: 'PATCH',
        headers: requestHeaders(),
        body: JSON.stringify({ action }),
      }
    );
    setPendingId(null);
    if (!response.ok) {
      toast.error('The transfer decision could not be saved.');
      return;
    }
    const result = (await response.json()) as { status: string };
    toast.success(
      result.status === 'completed'
        ? 'Distributor governance transferred'
        : action === 'approve'
          ? 'Transfer approved'
          : 'Transfer cancelled'
    );
    router.refresh();
  }

  return (
    <section className="mt-6 rounded-lg border border-zinc-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 className="font-semibold text-zinc-950">Governance transfers</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Two-party approval changes governance without changing the Distributor identity or team.
          </p>
        </div>
        {model.permissions.canRequest && distributors.length > 0 ? (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">Request transfer</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <form onSubmit={requestTransfer}>
                <DialogHeader>
                  <DialogTitle>Request Distributor transfer</DialogTitle>
                  <DialogDescription>
                    The source and target Partner Owners must approve before the atomic governance change.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-5">
                  <div className="grid gap-2">
                    <Label htmlFor="transfer-distributor">Distributor</Label>
                    <select
                      className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm"
                      id="transfer-distributor"
                      onChange={(event) => setDistributorId(event.target.value)}
                      required
                      value={distributorId}
                    >
                      {distributors.map((item) => (
                        <option key={item.id} value={item.id}>{item.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="transfer-target">Target Partner</Label>
                    <select
                      className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm"
                      id="transfer-target"
                      onChange={(event) => setTargetPartnerId(event.target.value)}
                      required
                      value={targetPartnerId}
                    >
                      {model.targetPartners.map((partner) => (
                        <option key={partner.id} value={partner.id}>{partner.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="transfer-reason">Reason</Label>
                    <Input
                      id="transfer-reason"
                      maxLength={2000}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Commercial agreement, portfolio realignment…"
                      value={reason}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="transfer-schedule">Execute at (optional)</Label>
                    <Input
                      id="transfer-schedule"
                      onChange={(event) => setScheduledFor(event.target.value)}
                      type="datetime-local"
                      value={scheduledFor}
                    />
                    <p className="text-xs text-zinc-500">
                      Leave blank to execute immediately after both approvals. Scheduled times must be 5 minutes to 90 days ahead.
                    </p>
                  </div>
                  <PolicyCheckbox
                    checked={sourceHistory}
                    detail="Keeps scoped, read-only historical reporting from the source governance period."
                    label="Source retains historical access"
                    onChange={setSourceHistory}
                  />
                  <PolicyCheckbox
                    checked={targetHistory}
                    detail="Allows the target Partner to receive prior Distributor history under the agreement."
                    label="Target receives full history"
                    onChange={setTargetHistory}
                  />
                </div>
                <DialogFooter>
                  <Button onClick={() => setOpen(false)} type="button" variant="outline">Cancel</Button>
                  <Button
                    disabled={pendingId !== null || !distributorId || !targetPartnerId}
                    type="submit"
                  >
                    {pendingId === 'new' ? 'Requesting…' : 'Request transfer'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>

      <div className="divide-y divide-zinc-200">
        {model.transfers.map((transfer) => {
          const isSource = transfer.sourcePartnerId === model.partnerId;
          const canApproveSource =
            isSource && transfer.status === 'requested' && model.permissions.canApprove;
          const canApproveTarget =
            !isSource && transfer.status === 'source_approved' && model.permissions.canApprove;
          const canCancel =
            model.permissions.canApprove &&
            ['requested', 'source_approved', 'target_approved', 'scheduled'].includes(
              transfer.status
            );
          return (
            <div className="flex flex-wrap items-center gap-4 px-5 py-4" key={transfer.id}>
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-teal-50 text-teal-700">
                <ShieldCheck className="size-4" />
              </span>
              <div className="min-w-56 flex-1">
                <p className="text-sm font-medium text-zinc-950">{transfer.distributorName}</p>
                <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-zinc-500">
                  <span>{transfer.sourcePartnerName}</span>
                  <ArrowRight className="size-3" />
                  <span>{transfer.targetPartnerName}</span>
                </p>
              </div>
              <div className="text-right">
                <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-700">
                  {transfer.status.replaceAll('_', ' ')}
                </span>
                <p className="mt-2 text-xs text-zinc-500">
                  Source {transfer.sourceDecision ?? 'pending'} · Target {transfer.targetDecision ?? 'pending'}
                </p>
                {transfer.scheduledFor ? (
                  <p className="mt-1 text-xs text-zinc-500">
                    Executes {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(transfer.scheduledFor))}
                  </p>
                ) : null}
                {transfer.status === 'completed' ? (
                  <p className={transfer.providerWritesBlocked ? 'mt-1 text-xs font-medium text-red-700' : 'mt-1 text-xs text-emerald-700'}>
                    Reconciliation {transfer.reconciliationStatus.replaceAll('_', ' ')}
                  </p>
                ) : null}
              </div>
              {canApproveSource || canApproveTarget || canCancel ? (
                <div className="flex gap-1">
                  {canApproveSource || canApproveTarget ? (
                    <Button
                      disabled={pendingId !== null}
                      onClick={() => void decide(transfer.id, 'approve')}
                      size="sm"
                    >
                      <Check className="size-4" />Approve
                    </Button>
                  ) : null}
                  {canApproveTarget ? (
                    <Button
                      disabled={pendingId !== null}
                      onClick={() => void decide(transfer.id, 'reject')}
                      size="sm"
                      variant="outline"
                    >
                      <X className="size-4" />Reject
                    </Button>
                  ) : canCancel ? (
                    <Button
                      disabled={pendingId !== null}
                      onClick={() => void decide(transfer.id, 'cancel')}
                      size="sm"
                      variant="ghost"
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
        {model.transfers.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-zinc-500">No transfer history yet.</p>
        ) : null}
      </div>
    </section>
  );
}

function PolicyCheckbox({
  checked,
  detail,
  label,
  onChange,
}: {
  checked: boolean;
  detail: string;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex gap-3 rounded-md border border-zinc-200 p-3">
      <input
        checked={checked}
        className="mt-1 size-4"
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <span>
        <span className="block text-sm font-medium text-zinc-900">{label}</span>
        <span className="mt-1 block text-xs leading-5 text-zinc-500">{detail}</span>
      </span>
    </label>
  );
}

function requestHeaders() {
  return {
    'Content-Type': 'application/json',
    'Idempotency-Key': crypto.randomUUID(),
    'X-Request-ID': crypto.randomUUID(),
  };
}
