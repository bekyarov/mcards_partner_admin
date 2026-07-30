'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

type GatedIntent = {
  intentId: string;
  intentKind: string;
  partnerOrganizationId: string | null;
  distributorOrganizationId: string;
  aggregateExternalId: string;
  status: string;
  gateCode: string;
  requestNote: string;
  requestedAt: string;
  reviewNote: string | null;
  providerDispatchAvailable: false;
};

async function responseJson(response: Response) {
  const payload: unknown = await response.json().catch(() => null);
  if (response.ok) return payload;
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const error = (payload as {
      error?: string | { message?: string; code?: string };
    }).error;
    throw new Error(
      typeof error === 'string'
        ? error
        : error?.message ?? error?.code ?? 'Request failed'
    );
  }
  throw new Error('Request failed');
}

export function PlatformGatedProviderIntents() {
  const [pending, startTransition] = useTransition();
  const [intents, setIntents] = useState<GatedIntent[]>([]);

  const refresh = useCallback(async () => {
    const response = await fetch('/api/v1/platform/mcards/gated-intents', {
      cache: 'no-store',
      headers: { 'X-Request-ID': crypto.randomUUID() },
    });
    const payload = (await responseJson(response)) as {
      intents: GatedIntent[];
    };
    setIntents(payload.intents);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh().catch((cause) =>
        toast.error(cause instanceof Error ? cause.message : 'Load failed')
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  function run(label: string, operation: () => Promise<void>) {
    startTransition(async () => {
      try {
        await operation();
        toast.success(label);
      } catch (cause) {
        toast.error(cause instanceof Error ? cause.message : `${label} failed`);
      }
    });
  }

  function review(intentId: string, decision: 'approved' | 'rejected') {
    const reviewNote = window.prompt(
      `${decision === 'approved' ? 'Approval' : 'Rejection'} note`
    );
    if (!reviewNote || reviewNote.trim().length < 8) return;
    run(`Intent ${decision}`, async () => {
      const response = await fetch(
        `/api/v1/platform/mcards/gated-intents/${intentId}/review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({ decision, reviewNote }),
        }
      );
      await responseJson(response);
      await refresh();
    });
  }

  return (
    <section className="mt-8 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-950">
            Contract-gated desired state
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-zinc-600">
            Reviewable local intent for Marketer assignments, currency
            restrictions, and round-ups. Approval never bypasses the recorded
            external gate and no provider dispatcher exists.
          </p>
        </div>
        <Button
          disabled={pending}
          onClick={() => run('Gated intents refreshed', refresh)}
          variant="outline"
        >
          <RefreshCw className="size-4" />
          Refresh
        </Button>
      </div>
      <div className="mt-5 divide-y rounded-lg border">
        {intents.map((intent) => (
          <div className="grid gap-3 p-4 md:grid-cols-[1fr_auto]" key={intent.intentId}>
            <div>
              <p className="font-medium">
                {intent.intentKind.replaceAll('_', ' ')} ·{' '}
                {intent.aggregateExternalId}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Distributor {intent.distributorOrganizationId} · requested{' '}
                {new Date(intent.requestedAt).toLocaleString()}
              </p>
              <p className="mt-2 text-sm text-zinc-700">{intent.requestNote}</p>
              {intent.reviewNote ? (
                <p className="mt-1 text-xs text-zinc-500">
                  Review: {intent.reviewNote}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col items-end gap-2">
              <span className="flex items-center gap-1 text-xs text-amber-700">
                {intent.status === 'approved' ? (
                  <CheckCircle2 className="size-4" />
                ) : (
                  <AlertTriangle className="size-4" />
                )}
                {intent.status} · {intent.gateCode}
              </span>
              {['requested', 'blocked'].includes(intent.status) ? (
                <div className="flex gap-2">
                  <Button
                    disabled={pending}
                    onClick={() => review(intent.intentId, 'approved')}
                    size="sm"
                    variant="outline"
                  >
                    Approve locally
                  </Button>
                  <Button
                    disabled={pending}
                    onClick={() => review(intent.intentId, 'rejected')}
                    size="sm"
                    variant="outline"
                  >
                    Reject
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        ))}
        {!intents.length ? (
          <p className="p-4 text-sm text-zinc-500">
            No contract-gated desired state recorded.
          </p>
        ) : null}
      </div>
    </section>
  );
}
