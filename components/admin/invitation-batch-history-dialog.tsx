'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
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
import type { InvitationBatchHistoryModel } from '@/modules/identity-access';
import { cn } from '@/lib/utils';
import {
  adminQueryFreshness,
  adminQueryKeys,
  fetchPrivateJson,
  privateQueryOptions,
} from '@/lib/client/admin-query';

export function InvitationBatchHistoryDialog({
  organizationId,
  batchId,
  canRetry,
}: {
  organizationId: string;
  batchId: string;
  canRetry: boolean;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const basePath = `/api/v1/organizations/${organizationId}/invitation-batches/${batchId}`;
  const query = useQuery(
    privateQueryOptions<InvitationBatchHistoryModel>({
      queryKey: adminQueryKeys.invitationBatch(organizationId, batchId),
      url: basePath,
      staleTime: adminQueryFreshness.configuration,
      fallback: 'The batch results could not be loaded.',
      enabled: open,
    })
  );
  const model = query.data ?? null;
  const retryMutation = useMutation({
    mutationFn: async () => {
      const body = await fetchPrivateJson<{ retried?: number }>(
        `${basePath}/retry`,
        {
          method: 'POST',
          headers: {
            'Idempotency-Key': crypto.randomUUID(),
            'X-Request-ID': crypto.randomUUID(),
          },
        },
        'Failed deliveries could not be retried.'
      );
      if (typeof body.retried !== 'number') {
        throw new Error('Failed deliveries could not be retried.');
      }
      return { retried: body.retried };
    },
    onSuccess: async (body) => {
      toast.success(
        body.retried === 1
          ? 'One failed delivery was queued again.'
          : `${body.retried} failed deliveries were queued again.`
      );
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.invitationBatch(organizationId, batchId),
      });
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
    >
      <DialogTrigger asChild>
        <Button aria-label="View invitation batch results" size="icon-sm" variant="ghost">
          <Eye className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-hidden sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Invitation batch results</DialogTitle>
          <DialogDescription>
            Durable row outcomes and asynchronous delivery status. Successful
            invitations are never recreated by retry.
          </DialogDescription>
        </DialogHeader>
        {query.isPending && !model ? (
          <p className="py-12 text-center text-sm text-zinc-500" role="status">
            Loading batch results…
          </p>
        ) : query.error && !model ? (
          <p className="py-12 text-center text-sm text-red-700">
            {query.error.message}
          </p>
        ) : model ? (
          <div className="min-h-0 space-y-4 overflow-y-auto pr-1">
            <div className="grid gap-2 rounded-lg bg-zinc-50 p-3 text-sm sm:grid-cols-4">
              <BatchFact label="Status" value={model.batch.status.replaceAll('_', ' ')} />
              <BatchFact
                label="Created by"
                value={model.batch.requestedByName ?? model.batch.requestedByEmail}
              />
              <BatchFact label="Rows" value={String(model.batch.totalRows)} />
              <BatchFact
                label="Completed"
                value={
                  model.batch.completedAt
                    ? new Intl.DateTimeFormat(undefined, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(model.batch.completedAt))
                    : 'Not completed'
                }
              />
            </div>
            <div className="overflow-x-auto rounded-lg border border-zinc-200">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-zinc-50 text-xs text-zinc-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Recipient</th>
                    <th className="px-3 py-2 font-medium">Access</th>
                    <th className="px-3 py-2 font-medium">Decision</th>
                    <th className="px-3 py-2 font-medium">Result</th>
                    <th className="px-3 py-2 font-medium">Delivery</th>
                    <th className="px-3 py-2 font-medium">Diagnostic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {model.rows.map((row) => (
                    <tr key={row.id}>
                      <td className="px-3 py-3">
                        <p className="font-medium">{row.email}</p>
                        <p className="mt-1 text-xs text-zinc-500">Row {row.rowNumber}</p>
                      </td>
                      <td className="px-3 py-3">
                        <p>{row.roleName ?? 'No role'}</p>
                        <p className="mt-1 text-xs text-zinc-500">
                          {row.accessScopeType?.replaceAll('_', ' ') ?? 'No scope'}
                          {row.distributorNames.length
                            ? ` · ${row.distributorNames.join(', ')}`
                            : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3 capitalize">
                        {row.decision ?? row.preflightStatus.replaceAll('_', ' ')}
                      </td>
                      <td className="px-3 py-3">
                        <StatusLabel status={row.resultStatus} />
                      </td>
                      <td className="px-3 py-3">
                        <StatusLabel status={row.deliveryStatus} />
                        <p className="mt-1 text-xs text-zinc-500">
                          {row.deliveryAttemptCount} attempt{row.deliveryAttemptCount === 1 ? '' : 's'}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs text-zinc-600">
                        {row.deliveryErrorCode ?? row.errorCode ?? '—'}
                        {row.retryable ? (
                          <span className="mt-1 block font-medium text-amber-700">Retry available</span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="py-12 text-center text-sm text-zinc-500">
            Batch results are unavailable.
          </p>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button asChild variant="outline">
            <a href={`${basePath}/results.csv`}>
              <Download className="size-4" />Download results CSV
            </a>
          </Button>
          {canRetry && model?.retryableCount ? (
            <Button
              disabled={retryMutation.isPending}
              onClick={() => retryMutation.mutate()}
            >
              <RotateCcw className="size-4" />
              {retryMutation.isPending
                ? 'Queuing…'
                : `Retry ${model.retryableCount} failed ${model.retryableCount === 1 ? 'delivery' : 'deliveries'}`}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function BatchFact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 font-medium capitalize">{value}</p>
    </div>
  );
}

function StatusLabel({ status }: { status: string }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-1 text-xs font-medium capitalize',
        ['created', 'resent', 'succeeded'].includes(status) &&
          'bg-emerald-50 text-emerald-700',
        ['failed'].includes(status) && 'bg-red-50 text-red-700',
        ['pending', 'processing'].includes(status) && 'bg-amber-50 text-amber-700',
        ['skipped', 'cancelled', 'not_queued'].includes(status) &&
          'bg-zinc-100 text-zinc-600'
      )}
    >
      {status.replaceAll('_', ' ')}
    </span>
  );
}
