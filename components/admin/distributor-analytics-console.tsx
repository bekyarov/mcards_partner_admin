'use client';

import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  adminQueryKeys,
  distributorAnalyticsQueryOptions,
  fetchPrivateJson,
} from '@/lib/client/admin-query';

type AnalyticsModel = {
  source: 'local_provider_projection';
  organization?: {
    name: string;
    timeZone: string;
    defaultCurrency: string;
  };
  window: { from: string; to: string };
  metrics: Array<{
    key: string;
    title: string;
    description: string;
    status: string;
    value: string;
    currency: string | null;
    sourceWatermark: string | null;
    coverageStatement: string;
  }>;
  sync: {
    scopes: Array<{
      id: string;
      status: string;
      watermark: string | null;
      lastSuccessAt: string | null;
      lastFailureAt: string | null;
      lastErrorCode: string | null;
      lagSeconds: number | null;
    }>;
    recentRuns: Array<{
      id: string;
      status: string;
      startedAt: string;
      coverageStatement: string;
      observedCount: number;
    }>;
  };
  reconciliationFindings: Array<{
    id: string;
    kind: string;
    severity: string;
    observedAt: string;
  }>;
  exports: Array<{
    id: string;
    status: string;
    rowCount: number | null;
    truncated: boolean | null;
    expiresAt: string;
  }>;
  coverage: { complete: false; statement: string };
};

export function DistributorAnalyticsConsole({
  organizationId,
  canExport,
}: {
  organizationId: string;
  canExport: boolean;
}) {
  const queryClient = useQueryClient();
  const query = useQuery(
    distributorAnalyticsQueryOptions<AnalyticsModel>(organizationId)
  );
  const model = query.data ?? null;
  const exportMutation = useMutation({
    mutationFn: async () => {
      if (!model) throw new Error('Analytics are not loaded');
      await fetchPrivateJson(
        `/api/v1/distributors/${organizationId}/exports`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({
            from: model.window.from,
            to: model.window.to,
            maxRows: 10_000,
          }),
        },
        'Export failed'
      );
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.distributorAnalytics(organizationId),
      }),
  });
  const error =
    exportMutation.error?.message ??
    query.error?.message ??
    null;

  const degraded = useMemo(
    () =>
      Boolean(
        model?.metrics.some(({ status }) => status !== 'fresh') ||
          model?.sync.scopes.some(
            ({ status, lastErrorCode }) => status !== 'active' || lastErrorCode
          )
      ),
    [model]
  );

  if (query.isPending && !model) {
    return (
      <div className="grid gap-6">
        <AnalyticsToolbar
          canExport={canExport}
          isFetching
          onRefresh={() => void query.refetch()}
        />
        <section className="grid gap-3 md:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((item) => (
            <div className="h-32 animate-pulse rounded-lg border bg-white" key={item} />
          ))}
          <span className="sr-only">Refreshing declared local metrics…</span>
        </section>
      </div>
    );
  }
  if (error && !model) {
    return (
      <div className="grid gap-6">
        <AnalyticsToolbar
          canExport={canExport}
          isFetching={query.isFetching}
          onRefresh={() => void query.refetch()}
        />
        <Failure message={error} retry={() => query.refetch()} />
      </div>
    );
  }
  if (!model) return null;
  return (
    <div className="grid gap-6">
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-lg border bg-white p-5 shadow-sm">
        <div>
          <h2 className="font-semibold">Operational analytics</h2>
          <p className="mt-1 text-sm text-zinc-600">
            {new Date(model.window.from).toLocaleDateString()} –{' '}
            {new Date(model.window.to).toLocaleDateString()} ·{' '}
            {model.organization?.timeZone ?? 'organization time zone'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canExport ? (
            <Button
              disabled={exportMutation.isPending}
              onClick={() => exportMutation.mutate()}
              size="sm"
              variant="outline"
            >
              <Download className="size-4" />
              Request CSV
            </Button>
          ) : null}
          <Button
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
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
        <Failure message={error} retry={() => query.refetch()} compact />
      ) : null}
      <section className="grid gap-3 md:grid-cols-3">
        {model.metrics.map((metric) => (
          <div className="rounded-lg border bg-white p-5 shadow-sm" key={`${metric.key}:${metric.currency}`}>
            <p className="text-sm text-zinc-500">{metric.title}</p>
            <p className="mt-1 text-3xl font-semibold">
              {metric.value}{' '}
              {metric.currency &&
              !['__ALL__', 'UNSPECIFIED'].includes(metric.currency) ? (
                <span className="text-base text-zinc-500">
                  {metric.currency}
                </span>
              ) : null}
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              {metric.status} · watermark{' '}
              {metric.sourceWatermark
                ? new Date(metric.sourceWatermark).toLocaleString()
                : 'not established'}
            </p>
          </div>
        ))}
        {!model.metrics.length ? (
          <div className="rounded-lg border border-dashed bg-white p-5 text-sm text-zinc-500">
            No metric refresh exists yet. This is not interpreted as zero
            activity.
          </div>
        ) : null}
      </section>
      <section
        className={`rounded-lg border p-4 text-sm ${
          degraded
            ? 'border-amber-200 bg-amber-50 text-amber-950'
            : 'border-blue-200 bg-blue-50 text-blue-950'
        }`}
      >
        <p className="font-medium">
          {degraded ? 'Freshness needs attention' : 'Bounded coverage'}
        </p>
        <p className="mt-1">{model.coverage.statement}</p>
      </section>
      <section className="grid gap-4 lg:grid-cols-2">
        <DiagnosticPanel
          empty="No transaction sync scope exists yet."
          items={model.sync.scopes.map((scope) => ({
            id: scope.id,
            title: `${scope.status} · ${scope.lagSeconds ?? 'unknown'}s lag`,
            detail: scope.lastErrorCode
              ? `Failure: ${scope.lastErrorCode}`
              : `Last success: ${scope.lastSuccessAt ? new Date(scope.lastSuccessAt).toLocaleString() : 'never'}`,
          }))}
          title="Synchronization"
        />
        <DiagnosticPanel
          empty="No open reconciliation findings."
          items={model.reconciliationFindings.map((finding) => ({
            id: finding.id,
            title: `${finding.kind} · ${finding.severity}`,
            detail: new Date(finding.observedAt).toLocaleString(),
          }))}
          title="Reconciliation"
        />
      </section>
      {canExport ? (
        <DiagnosticPanel
          empty="No bounded exports requested."
          items={model.exports.map((item) => ({
            id: item.id,
            title: `${item.status}${item.rowCount === null ? '' : ` · ${item.rowCount} rows`}`,
            detail: `Expires ${new Date(item.expiresAt).toLocaleString()}`,
            href:
              item.status === 'ready'
                ? `/api/v1/distributors/${organizationId}/exports/${item.id}?download=1`
                : undefined,
          }))}
          title="Exports"
        />
      ) : null}
    </div>
  );
}

function AnalyticsToolbar({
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
        <h2 className="font-semibold">Operational analytics</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Live metrics load independently from these controls.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {canExport ? (
          <Button disabled size="sm" variant="outline">
            <Download className="size-4" />
            Request CSV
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

function Failure({
  message,
  retry,
  compact = false,
}: {
  message: string;
  retry: () => void | Promise<unknown>;
  compact?: boolean;
}) {
  return (
    <section className={`rounded-lg border border-amber-200 bg-amber-50 ${compact ? 'p-4' : 'p-6'} text-sm text-amber-950`}>
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">Operational projection unavailable</p>
          <p className="mt-1">{message}</p>
          <p className="mt-1 text-xs">
            No activity value is inferred from this failure.
          </p>
          {!compact ? (
            <Button className="mt-3" onClick={() => void retry()} size="sm">
              Retry
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function DiagnosticPanel({
  title,
  items,
  empty,
}: {
  title: string;
  items: Array<{
    id: string;
    title: string;
    detail: string;
    href?: string;
  }>;
  empty: string;
}) {
  return (
    <section className="rounded-lg border bg-white shadow-sm">
      <h2 className="border-b px-4 py-3 text-sm font-semibold">{title}</h2>
      <div className="divide-y">
        {items.map((item) => (
          <div className="flex items-center justify-between gap-3 px-4 py-3" key={item.id}>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{item.title}</p>
              <p className="truncate text-xs text-zinc-500">{item.detail}</p>
            </div>
            {item.href ? (
              <Button asChild size="sm" variant="outline">
                <a href={item.href}>Download</a>
              </Button>
            ) : null}
          </div>
        ))}
        {!items.length ? (
          <p className="p-4 text-sm text-zinc-500">{empty}</p>
        ) : null}
      </div>
    </section>
  );
}
