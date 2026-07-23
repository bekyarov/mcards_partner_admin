import { ArrowRight, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { DistributorTransferHistoryModel } from '@/modules/organizations';

export function DistributorTransferHistory({
  model,
}: {
  model: DistributorTransferHistoryModel;
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm">
      <div className="border-b px-5 py-4">
        <h2 className="font-semibold">Governance history</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Governance changes preserve this Distributor identity, direct team,
          and owned records.
        </p>
      </div>
      <div className="divide-y divide-zinc-200">
        {model.transfers.map((transfer) => (
          <div className="px-5 py-4" key={transfer.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium">
                {transfer.providerWritesBlocked ? (
                  <ShieldAlert className="size-4 text-red-600" />
                ) : (
                  <ShieldCheck className="size-4 text-emerald-600" />
                )}
                {transfer.sourcePartnerName}
                <ArrowRight className="size-3 text-zinc-400" />
                {transfer.targetPartnerName}
              </div>
              <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs capitalize text-zinc-700">
                {transfer.status.replaceAll('_', ' ')}
              </span>
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              Requested{' '}
              {new Intl.DateTimeFormat(undefined, {
                dateStyle: 'medium',
                timeStyle: 'short',
              }).format(new Date(transfer.requestedAt))}
              {transfer.effectiveAt
                ? ` · effective ${new Intl.DateTimeFormat(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(transfer.effectiveAt))}`
                : ''}
              {' · '}reconciliation{' '}
              {transfer.reconciliationStatus.replaceAll('_', ' ')}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {transfer.events.length} immutable lifecycle event
              {transfer.events.length === 1 ? '' : 's'}
            </p>
          </div>
        ))}
        {model.transfers.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-zinc-500">
            No governance transfers have affected this Distributor.
          </p>
        ) : null}
      </div>
    </section>
  );
}
