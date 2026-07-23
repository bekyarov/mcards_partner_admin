'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { PlatformMCardsManagementModel } from '@/modules/integrations-mcards';

type Diagnostics = {
  generatedAt: string;
  scopes: Array<{
    id: string;
    distributorOrganizationId: string;
    status: string;
    resourceExternalId: string;
    watermark: string | null;
    lastSuccessAt: string | null;
    lastFailureAt: string | null;
    lastErrorCode: string | null;
    lagSeconds: number | null;
  }>;
  runs: Array<{
    id: string;
    scopeId: string;
    status: string;
    observedCount: number;
    insertedFactCount: number;
    replayCount: number;
    coverageComplete: boolean;
    coverageStatement: string;
    startedAt: string;
  }>;
};

export function PlatformSyncConsole({
  model,
}: {
  model: PlatformMCardsManagementModel;
}) {
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch('/api/v1/platform/mcards/sync', {
        cache: 'no-store',
        headers: { 'X-Request-ID': crypto.randomUUID() },
      });
      const payload = (await response.json().catch(() => null)) as
        | Diagnostics
        | { error?: { message?: string } }
        | null;
      if (!response.ok) {
        throw new Error(
          payload && 'error' in payload
            ? payload.error?.message ?? 'Sync diagnostics failed'
            : 'Sync diagnostics failed'
        );
      }
      setDiagnostics(payload as Diagnostics);
    } catch (cause) {
      setDiagnostics(null);
      setError(
        cause instanceof Error ? cause.message : 'Sync diagnostics failed'
      );
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  function schedule(distributorOrganizationId: string) {
    startTransition(async () => {
      try {
        const response = await fetch(
          `/api/v1/platform/distributors/${distributorOrganizationId}/sync`,
          {
            method: 'POST',
            headers: { 'X-Request-ID': crypto.randomUUID() },
          }
        );
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
          scheduled?: number;
        } | null;
        if (!response.ok) {
          throw new Error(
            payload?.error?.message ?? 'Transaction sync scheduling failed'
          );
        }
        toast.success(`Scheduled ${payload?.scheduled ?? 0} card sync scope(s)`);
        await refresh();
      } catch (cause) {
        toast.error(
          cause instanceof Error ? cause.message : 'Sync scheduling failed'
        );
      }
    });
  }

  return (
    <section className="mt-8 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-950">
            Synchronization and reconciliation
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Per-card bounded polling, watermarks, replay counts, lag, failure,
            and honest coverage.
          </p>
        </div>
        <Button
          disabled={pending}
          onClick={() => void refresh()}
          size="sm"
          variant="outline"
        >
          <RefreshCw className="size-4" />
          Refresh
        </Button>
      </div>
      {error ? (
        <div className="mt-5 flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">Sync diagnostics unavailable</p>
            <p className="mt-1">{error}</p>
            <p className="mt-1 text-xs">
              The console does not infer healthy or zero activity.
            </p>
          </div>
        </div>
      ) : null}
      <div className="mt-5 divide-y rounded-lg border">
        {model.distributors.map((distributor) => {
          const scopes =
            diagnostics?.scopes.filter(
              ({ distributorOrganizationId }) =>
                distributorOrganizationId === distributor.id
            ) ?? [];
          const failures = scopes.filter(
            ({ lastErrorCode }) => lastErrorCode
          ).length;
          return (
            <div
              className="flex flex-wrap items-center justify-between gap-4 p-4"
              key={distributor.id}
            >
              <div>
                <p className="text-sm font-medium">{distributor.name}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {scopes.length} card scope(s) · {failures} with failure · max
                  lag{' '}
                  {scopes.length
                    ? `${Math.max(...scopes.map(({ lagSeconds }) => lagSeconds ?? 0))}s`
                    : 'not established'}
                </p>
              </div>
              <Button
                disabled={pending || distributor.launchState !== 'live'}
                onClick={() => schedule(distributor.id)}
                size="sm"
                variant="outline"
              >
                Schedule card sync
              </Button>
            </div>
          );
        })}
      </div>
      {diagnostics?.runs.length ? (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-zinc-500">
              <tr>
                <th className="pb-2 font-medium">Run</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">Observed</th>
                <th className="pb-2 font-medium">Facts / replay</th>
                <th className="pb-2 font-medium">Coverage</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {diagnostics.runs.slice(0, 20).map((run) => (
                <tr key={run.id}>
                  <td className="py-2">{new Date(run.startedAt).toLocaleString()}</td>
                  <td className="py-2">{run.status}</td>
                  <td className="py-2">{run.observedCount}</td>
                  <td className="py-2">
                    {run.insertedFactCount} / {run.replayCount}
                  </td>
                  <td className="max-w-sm py-2">
                    {run.coverageComplete ? 'bounded page complete' : run.coverageStatement}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
