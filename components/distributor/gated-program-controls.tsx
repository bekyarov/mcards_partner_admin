'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Intent = {
  intentId: string;
  intentKind: string;
  aggregateExternalId: string;
  status: string;
  gateCode: string;
  requestNote: string;
  requestedAt: string;
  providerDispatchAvailable: false;
};

async function json(response: Response) {
  const body = await response.json().catch(() => null);
  if (response.ok) return body;
  const error =
    body && typeof body === 'object' && 'error' in body
      ? (body as { error?: { message?: string; code?: string } }).error
      : null;
  throw new Error(error?.message ?? error?.code ?? 'Request failed');
}

export function GatedProgramControls({
  canWrite,
  organizationId,
  sections = ['currency_restrictions', 'round_up'],
}: {
  canWrite: boolean;
  organizationId: string;
  sections?: readonly ('currency_restrictions' | 'round_up')[];
}) {
  const [pending, startTransition] = useTransition();
  const [intents, setIntents] = useState<Intent[]>([]);
  const [currencyId, setCurrencyId] = useState('');
  const [restrictionType, setRestrictionType] =
    useState('mcc_restriction');
  const [restrictionValue, setRestrictionValue] = useState('');
  const [matchFilter, setMatchFilter] = useState<'allow' | 'disallow'>('allow');
  const [programId, setProgramId] = useState('');
  const [roundUpEnabled, setRoundUpEnabled] = useState(false);

  const refresh = useCallback(async () => {
    const body = await json(
      await fetch(
        `/api/v1/distributors/${organizationId}/configuration/gated-intents`,
        { cache: 'no-store' }
      )
    ) as { intents: Intent[] };
    setIntents(body.intents);
  }, [organizationId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh().catch((error) =>
        toast.error(error instanceof Error ? error.message : 'Load failed')
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  function run(label: string, body: unknown) {
    startTransition(async () => {
      try {
        await json(
          await fetch(
            `/api/v1/distributors/${organizationId}/configuration/gated-intents`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
            }
          )
        );
        toast.success(label);
        await refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : `${label} failed`);
      }
    });
  }

  return (
    <section className="rounded-xl border bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b p-5">
        <div>
          <h2 className="font-semibold">Gated program desired state</h2>
          <p className="mt-1 max-w-3xl text-sm text-zinc-600">
            Record validated currency-restriction and round-up intent without
            exposing a provider mutation. D13 and D14 remain hard dispatch
            gates even after local platform approval.
          </p>
        </div>
        <Button disabled={pending} onClick={() => void refresh()} variant="outline">
          <RefreshCw className="size-4" /> Refresh
        </Button>
      </div>
      {canWrite ? (
        <div className="grid gap-5 border-b p-5 lg:grid-cols-2">
          {sections.includes('currency_restrictions') ? (
            <form
              className="space-y-3 rounded-md border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                run('Currency restriction intent recorded', {
                  intentKind: 'currency_restrictions',
                  requestNote:
                    'Program operator requested a locally reviewed restriction draft.',
                  document: {
                    currencyId,
                    precedenceState: 'unresolved',
                    rules: [{
                      restrictionType,
                      matchFilter,
                      value: restrictionValue,
                    }],
                  },
                });
              }}
            >
              <h3 className="font-medium">Currency restrictions · D13</h3>
              <Input placeholder="Mapped currency UUID" value={currencyId} onChange={(event) => setCurrencyId(event.target.value)} />
              <select className="h-10 w-full rounded-md border bg-white px-3 text-sm" value={restrictionType} onChange={(event) => setRestrictionType(event.target.value)}>
                <option value="mcc_restriction">MCC restriction</option>
                <option value="location_restriction">Location restriction</option>
                <option value="location_group_restriction">Location group</option>
                <option value="merchant_trade_name_restriction">Merchant trade name</option>
                <option value="google_place_id_restriction">Google Place ID</option>
              </select>
              <select className="h-10 w-full rounded-md border bg-white px-3 text-sm" value={matchFilter} onChange={(event) => setMatchFilter(event.target.value as 'allow' | 'disallow')}>
                <option value="allow">Allow only</option>
                <option value="disallow">Disallow</option>
              </select>
              <Input placeholder="Contract value/identifier" value={restrictionValue} onChange={(event) => setRestrictionValue(event.target.value)} />
              <Button disabled={pending || !currencyId || !restrictionValue} type="submit">
                Record restriction intent
              </Button>
            </form>
          ) : null}
          {sections.includes('round_up') ? (
            <form
              className="space-y-3 rounded-md border p-4"
              onSubmit={(event) => {
                event.preventDefault();
                run('Round-up intent recorded', {
                  intentKind: 'round_up',
                  requestNote:
                    'Program operator requested locally reviewable round-up settings.',
                  document: {
                    scope: 'program',
                    distributorCardId: programId,
                    desired: { enabled: roundUpEnabled },
                    accountingPolicyState: 'unresolved',
                  },
                });
              }}
            >
              <h3 className="font-medium">Round-up settings · D14</h3>
              <Input placeholder="Mapped Distributor card UUID" value={programId} onChange={(event) => setProgramId(event.target.value)} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={roundUpEnabled} onChange={(event) => setRoundUpEnabled(event.target.checked)} />
                Desired program round-ups enabled
              </label>
              <Button disabled={pending || !programId} type="submit">
                Record round-up intent
              </Button>
            </form>
          ) : null}
        </div>
      ) : null}
      <div className="divide-y">
        {intents
          .filter(({ intentKind }) =>
            sections.includes(
              intentKind as 'currency_restrictions' | 'round_up'
            )
          )
          .map((intent) => (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4" key={intent.intentId}>
              <div>
                <p className="font-medium">
                  {intent.intentKind.replaceAll('_', ' ')} · {intent.aggregateExternalId}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {new Date(intent.requestedAt).toLocaleString()} · {intent.requestNote}
                </p>
              </div>
              <span className="flex items-center gap-1 text-xs text-amber-700">
                <AlertTriangle className="size-4" />
                {intent.status} · {intent.gateCode} · no dispatcher
              </span>
            </div>
          ))}
      </div>
    </section>
  );
}
