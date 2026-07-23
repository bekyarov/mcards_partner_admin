'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Boxes, RefreshCw, Webhook } from 'lucide-react';
import { Button } from '@/components/ui/button';

type DiagnosticModel = {
  source: 'mCards';
  scope: 'approved_agency_marketer_mapping';
  marketer: { id: string; name: string | null; status: string | null };
  distributors: Array<{
    distributor_uuid: string;
    distributor_name?: string | null;
  }>;
  programs: Array<{
    distributor_card_uuid: string;
    distributor_uuid: string;
    name?: string | null;
  }>;
  features: Array<{
    feature_uuid: string;
    title?: string | null;
    status?: string | null;
  }>;
  coverage: {
    page: number;
    perPage: number;
    complete: false;
    explanation: string;
  };
  evidence: Array<{
    operationKey: string;
    lastSuccessAt?: string;
    providerRequestId?: string | null;
  }>;
};

function errorMessage(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return 'Provider diagnostics failed';
  const value = payload as {
    error?: string | { code?: string; message?: string };
  };
  if (typeof value.error === 'string') return value.error;
  return value.error?.message ?? value.error?.code ?? 'Provider diagnostics failed';
}

export function AgencyDistributionConsole({
  organizationId,
}: {
  organizationId: string;
}) {
  const [model, setModel] = useState<DiagnosticModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/provider-distribution`,
        {
          cache: 'no-store',
          headers: { 'X-Request-ID': crypto.randomUUID() },
        }
      );
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(payload));
      setModel(payload as DiagnosticModel);
    } catch (cause) {
      setModel(null);
      setError(
        cause instanceof Error ? cause.message : 'Provider diagnostics failed'
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (loading && !model) {
    return (
      <section className="rounded-lg border bg-white p-6 text-sm text-zinc-500 shadow-sm">
        Loading the locally governed provider distribution chain…
      </section>
    );
  }
  if (error) {
    return (
      <section className="rounded-lg border border-amber-200 bg-amber-50 p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-5 text-amber-700" />
          <div className="min-w-0">
            <h2 className="font-semibold text-amber-950">
              Distribution diagnostics unavailable
            </h2>
            <p className="mt-1 text-sm text-amber-800">{error}</p>
            <p className="mt-2 text-xs text-amber-700">
              No empty or zero state is inferred. Ask a platform operator to
              review the connection-scoped Agency ↔ Marketer mapping.
            </p>
            <Button className="mt-4" onClick={() => void refresh()} size="sm">
              <RefreshCw className="size-4" />
              Retry
            </Button>
          </div>
        </div>
      </section>
    );
  }
  if (!model) return null;

  const lastSuccess = model.evidence
    .map(({ lastSuccessAt }) => lastSuccessAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
  return (
    <div className="grid gap-6">
      <section className="grid gap-3 md:grid-cols-3">
        <Summary
          detail="Locally governed and mapped"
          label="Distributors"
          value={model.distributors.length}
        />
        <Summary
          detail="Mapped provider programs"
          label="Card programs"
          value={model.programs.length}
        />
        <Summary
          detail="Bounded Marketer page"
          label="Features"
          value={model.features.length}
        />
      </section>
      <section className="rounded-lg border bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Boxes className="size-5 text-teal-700" />
              <h2 className="font-semibold">Provider distribution chain</h2>
            </div>
            <p className="mt-1 text-sm text-zinc-600">
              {model.marketer.name ?? model.marketer.id} ·{' '}
              {model.marketer.status ?? 'status not supplied'}
            </p>
          </div>
          <Button
            disabled={loading}
            onClick={() => void refresh()}
            size="sm"
            variant="outline"
          >
            <RefreshCw className="size-4" />
            Refresh
          </Button>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <DiagnosticList
            empty="No locally governed mapped Distributors were returned."
            items={model.distributors.map((item) => ({
              id: item.distributor_uuid,
              title: item.distributor_name ?? item.distributor_uuid,
            }))}
            title="Distributors"
          />
          <DiagnosticList
            empty="No locally mapped card programs were returned."
            items={model.features.map((item) => ({
              id: item.feature_uuid,
              title: item.title ?? item.feature_uuid,
              detail: item.status ?? undefined,
            }))}
            title="Features"
          />
        </div>
      </section>
      <section className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
        <div className="flex gap-3">
          <Webhook className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">Coverage is bounded, not complete</p>
            <p className="mt-1 text-blue-800">{model.coverage.explanation}</p>
            <p className="mt-1 text-xs text-blue-700">
              Source {model.source} · page {model.coverage.page} · last
              successful provider response{' '}
              {lastSuccess ? new Date(lastSuccess).toLocaleString() : 'unknown'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function Summary({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <div className="rounded-lg border bg-white p-5 shadow-sm">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{detail}</p>
    </div>
  );
}

function DiagnosticList({
  title,
  items,
  empty,
}: {
  title: string;
  items: Array<{ id: string; title: string; detail?: string }>;
  empty: string;
}) {
  return (
    <div className="rounded-lg border">
      <h3 className="border-b px-4 py-3 text-sm font-semibold">{title}</h3>
      <div className="divide-y">
        {items.map((item) => (
          <div className="px-4 py-3" key={item.id}>
            <p className="truncate text-sm font-medium">{item.title}</p>
            <p className="truncate text-xs text-zinc-500">
              {item.detail ? `${item.detail} · ` : ''}
              {item.id}
            </p>
          </div>
        ))}
        {!items.length ? (
          <p className="p-4 text-sm text-zinc-500">{empty}</p>
        ) : null}
      </div>
    </div>
  );
}
