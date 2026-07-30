'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  adminQueryKeys,
  fetchPrivateJson,
  partnerPortfolioQueryOptions,
} from '@/lib/client/admin-query';

type Portfolio = {
  source: 'local_provider_projection';
  window: { from: string; to: string };
  distributors: Array<{
    distributorOrganizationId: string;
    name: string;
    currentAccess: boolean;
    historyAccess: boolean;
    historyPolicy: string;
    transactionCount: string;
    sourceWatermark: string | null;
    amounts: Array<{ currency: string; value: string }>;
  }>;
  totals: {
    transactionCount: string;
    amounts: Array<{ currency: string; value: string }>;
  };
  recentActivity: Array<{
    distributorOrganizationId: string;
    distributorName: string;
    providerEventId: string;
    occurredAt: string;
    status: string | null;
    amount: string | null;
    currency: string | null;
  }>;
  coverage: { complete: false; statement: string };
};

export function PartnerPortfolioConsole({
  organizationId,
  canExport,
}: {
  organizationId: string;
  canExport: boolean;
}) {
  const queryClient = useQueryClient();
  const query = useQuery(partnerPortfolioQueryOptions<Portfolio>(organizationId));
  const model = query.data ?? null;
  const exportMutation = useMutation({
    mutationFn: async () => {
      if (!model) throw new Error('Portfolio is not loaded');
      const distributorOrganizationIds = model.distributors
        .filter(({ currentAccess }) => currentAccess)
        .map(({ distributorOrganizationId }) => distributorOrganizationId);
      if (!distributorOrganizationIds.length) {
        throw new Error(
          'There is no current governed Distributor scope to export.'
        );
      }
      await fetchPrivateJson(
        `/api/v1/organizations/${organizationId}/exports`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({
            distributorOrganizationIds,
            from: model.window.from,
            to: model.window.to,
            maxRows: 10_000,
          }),
        },
        'Export request failed'
      );
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.partnerPortfolio(organizationId),
      }),
  });
  const error =
    exportMutation.error?.message ??
    query.error?.message ??
    null;

  if (query.isPending && !model) {
    return (
      <div className="grid gap-6">
        <PortfolioLoadingToolbar
          canExport={canExport}
          isFetching
          onRefresh={() => void query.refetch()}
        />
        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((item) => (
            <div className="h-36 animate-pulse rounded-lg border bg-white" key={item} />
          ))}
          <span className="sr-only">Loading transfer-aware portfolio metrics…</span>
        </section>
      </div>
    );
  }
  if (error && !model) {
    return (
      <div className="grid gap-6">
        <PortfolioLoadingToolbar
          canExport={canExport}
          isFetching={query.isFetching}
          onRefresh={() => void query.refetch()}
        />
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 size-4" />
            <div>
              <p className="font-medium">Portfolio projection unavailable</p>
              <p className="mt-1">{error}</p>
              <p className="mt-1 text-xs">
                The failure is not presented as zero activity.
              </p>
            </div>
          </div>
        </section>
      </div>
    );
  }
  if (!model) return null;
  return (
    <div className="grid gap-6">
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-lg border bg-white p-5 shadow-sm">
        <div>
          <p className="text-sm text-zinc-500">Observed transactions</p>
          <p className="mt-1 text-3xl font-semibold">
            {model.totals.transactionCount}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {model.totals.amounts
              .map(({ currency, value }) => `${value} ${currency}`)
              .join(' · ') || 'No provider-supplied monetary units'}
          </p>
        </div>
        <div className="flex gap-2">
          {canExport ? (
            <Button
              disabled={exportMutation.isPending}
              onClick={() => exportMutation.mutate()}
              size="sm"
              variant="outline"
            >
              <Download className="size-4" />
              Request current-scope CSV
            </Button>
          ) : null}
          <Button
            disabled={query.isFetching}
            onClick={() => {
              exportMutation.reset();
              void query.refetch();
            }}
            size="sm"
            variant="outline"
          >
            <RefreshCw
              className={`size-4 ${query.isFetching ? 'animate-spin' : ''}`}
            />
            Refresh
          </Button>
        </div>
      </section>
      {error ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          {error}
        </p>
      ) : null}
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {model.distributors.map((distributor) => (
          <article className="rounded-lg border bg-white p-5 shadow-sm" key={distributor.distributorOrganizationId}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-semibold">{distributor.name}</h2>
              <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase ${distributor.currentAccess ? 'bg-teal-100 text-teal-800' : 'bg-zinc-100 text-zinc-700'}`}>
                {distributor.currentAccess ? 'Current' : 'History only'}
              </span>
            </div>
            <p className="mt-3 text-2xl font-semibold">
              {distributor.transactionCount}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              {distributor.amounts
                .map(({ currency, value }) => `${value} ${currency}`)
                .join(' · ') || 'No monetary observations'}
            </p>
            <p className="mt-3 text-xs text-zinc-500">
              Policy: {distributor.historyPolicy.replaceAll('_', ' ')}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Watermark:{' '}
              {distributor.sourceWatermark
                ? new Date(distributor.sourceWatermark).toLocaleString()
                : 'not established'}
            </p>
          </article>
        ))}
        {!model.distributors.length ? (
          <p className="rounded-lg border border-dashed bg-white p-5 text-sm text-zinc-500">
            No current or policy-retained portfolio scope.
          </p>
        ) : null}
      </section>
      <section className="rounded-lg border bg-white shadow-sm">
        <h2 className="border-b px-4 py-3 text-sm font-semibold">
          Recent attributed activity
        </h2>
        <div className="divide-y">
          {model.recentActivity.map((item) => (
            <div className="flex flex-wrap justify-between gap-3 px-4 py-3" key={`${item.distributorOrganizationId}:${item.providerEventId}`}>
              <div>
                <p className="text-sm font-medium">{item.distributorName}</p>
                <p className="text-xs text-zinc-500">
                  {new Date(item.occurredAt).toLocaleString()} ·{' '}
                  {item.status ?? 'status not supplied'}
                </p>
              </div>
              <p className="text-sm">
                {item.amount ?? '—'} {item.currency ?? ''}
              </p>
            </div>
          ))}
          {!model.recentActivity.length ? (
            <p className="p-4 text-sm text-zinc-500">
              No locally observed activity in this bounded window.
            </p>
          ) : null}
        </div>
      </section>
      <p className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        {model.coverage.statement}
      </p>
    </div>
  );
}

function PortfolioLoadingToolbar({
  canExport,
  isFetching,
  onRefresh,
}: {
  canExport: boolean;
  isFetching: boolean;
  onRefresh: () => void;
}) {
  return (
    <section className="flex flex-wrap items-start justify-between gap-4 rounded-lg border bg-white p-5 shadow-sm">
      <div>
        <p className="text-sm text-zinc-500">Observed transactions</p>
        <p className="mt-1 text-3xl font-semibold text-zinc-300">—</p>
      </div>
      <div className="flex gap-2">
        {canExport ? (
          <Button disabled size="sm" variant="outline">
            <Download className="size-4" />
            Request current-scope CSV
          </Button>
        ) : null}
        <Button disabled={isFetching} onClick={onRefresh} size="sm" variant="outline">
          <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>
    </section>
  );
}
