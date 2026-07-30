'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PlatformMCardsManagementModel } from '@/modules/integrations-mcards';

type DesiredState = {
  webhookUrl: string;
  webhookName: string;
  originatorIdentifier: string;
  status: 'active' | 'inactive';
  eventType: string;
  basicAuthUsername: string;
  basicAuthSecretReference: string;
  hmacSecretReference: string;
};

type Subscription = {
  subscriptionId: string;
  connectionId: string;
  providerWebhookId: string | null;
  status: string;
  revision: number;
  desiredState: DesiredState | null;
  lastReconciledAt: string | null;
};

const blank: DesiredState = {
  webhookUrl: '',
  webhookName: '',
  originatorIdentifier: '',
  status: 'inactive',
  eventType: 'transaction',
  basicAuthUsername: '',
  basicAuthSecretReference: 'env:MCARDS_WEBHOOK_BASIC_AUTH_SECRET',
  hmacSecretReference: 'env:MCARDS_WEBHOOK_HMAC_SECRET',
};

async function json(response: Response) {
  const body = await response.json().catch(() => null);
  if (response.ok) return body;
  const error =
    body && typeof body === 'object' && 'error' in body
      ? (body as { error?: { message?: string; code?: string } }).error
      : null;
  throw new Error(error?.message ?? error?.code ?? 'Webhook request failed');
}

export function PlatformWebhookControl({
  model,
  canManage,
}: {
  model: PlatformMCardsManagementModel;
  canManage: boolean;
}) {
  const activeConnections = model.connections.filter(
    ({ status }) => status === 'active'
  );
  const [connectionId, setConnectionId] = useState(
    activeConnections[0]?.id ?? ''
  );
  const [desired, setDesired] = useState(blank);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [pending, startTransition] = useTransition();

  const refresh = useCallback(async () => {
    if (!connectionId) return;
    const body = await json(
      await fetch(
        `/api/v1/platform/mcards/webhooks?connectionId=${connectionId}`,
        { cache: 'no-store' }
      )
    ) as { subscriptions: Subscription[] };
    setSubscriptions(body.subscriptions);
  }, [connectionId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh().catch((error) =>
        toast.error(error instanceof Error ? error.message : 'Load failed')
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  function run(label: string, operation: () => Promise<void>) {
    startTransition(async () => {
      try {
        await operation();
        toast.success(label);
        await refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : `${label} failed`);
      }
    });
  }

  function create(event: React.FormEvent) {
    event.preventDefault();
    run('Webhook desired state reconciled', async () => {
      await json(
        await fetch('/api/v1/platform/mcards/webhooks', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': crypto.randomUUID(),
          },
          body: JSON.stringify({
            connectionId,
            action: 'create',
            desiredState: desired,
          }),
        })
      );
      setDesired(blank);
    });
  }

  function update(subscription: Subscription) {
    if (!subscription.desiredState) return;
    const currentDesiredState = subscription.desiredState;
    run('Webhook update reconciled', async () => {
      await json(
        await fetch(
          `/api/v1/platform/mcards/webhooks/${subscription.subscriptionId}`,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'idempotency-key': crypto.randomUUID(),
            },
            body: JSON.stringify({
              connectionId: subscription.connectionId,
              action: 'update',
              expectedRevision: subscription.revision,
              desiredState: {
                ...currentDesiredState,
                status:
                  currentDesiredState.status === 'active'
                    ? 'inactive'
                    : 'active',
              },
            }),
          }
        )
      );
    });
  }

  function remove(subscription: Subscription) {
    if (!window.confirm('Delete this provider webhook subscription?')) return;
    run('Webhook deletion reconciled', async () => {
      await json(
        await fetch(
          `/api/v1/platform/mcards/webhooks/${subscription.subscriptionId}`,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'idempotency-key': crypto.randomUUID(),
            },
            body: JSON.stringify({
              connectionId: subscription.connectionId,
              action: 'delete',
              expectedRevision: subscription.revision,
            }),
          }
        )
      );
    });
  }

  return (
    <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold">Webhook desired state</h2>
          <p className="mt-1 max-w-3xl text-sm text-zinc-600">
            CRUD is reconciled against provider reads. Only secret references
            are persisted; delivery processing remains unreachable under D10.
          </p>
        </div>
        <Button disabled={pending} onClick={() => void refresh()} variant="outline">
          <RefreshCw className="size-4" /> Refresh
        </Button>
      </div>
      <label className="mt-5 block text-sm font-medium">
        Connection
        <select
          className="mt-1 h-10 w-full rounded-md border bg-white px-3"
          value={connectionId}
          onChange={(event) => setConnectionId(event.target.value)}
        >
          {activeConnections.map((connection) => (
            <option key={connection.id} value={connection.id}>
              {connection.name} · {connection.environment}
            </option>
          ))}
        </select>
      </label>
      {canManage ? (
        <form className="mt-5 grid gap-3 md:grid-cols-2" onSubmit={create}>
          <Input placeholder="Webhook name" value={desired.webhookName} onChange={(event) => setDesired({ ...desired, webhookName: event.target.value })} />
          <Input placeholder="Public HTTPS callback URL" value={desired.webhookUrl} onChange={(event) => setDesired({ ...desired, webhookUrl: event.target.value })} />
          <Input placeholder="Originator identifier" value={desired.originatorIdentifier} onChange={(event) => setDesired({ ...desired, originatorIdentifier: event.target.value })} />
          <Input placeholder="Event type" value={desired.eventType} onChange={(event) => setDesired({ ...desired, eventType: event.target.value })} />
          <Input placeholder="Basic Auth username" value={desired.basicAuthUsername} onChange={(event) => setDesired({ ...desired, basicAuthUsername: event.target.value })} />
          <select className="h-10 rounded-md border bg-white px-3 text-sm" value={desired.status} onChange={(event) => setDesired({ ...desired, status: event.target.value as 'active' | 'inactive' })}>
            <option value="inactive">Inactive</option>
            <option value="active">Active</option>
          </select>
          <Input placeholder="Basic Auth secret reference" value={desired.basicAuthSecretReference} onChange={(event) => setDesired({ ...desired, basicAuthSecretReference: event.target.value })} />
          <Input placeholder="HMAC secret reference" value={desired.hmacSecretReference} onChange={(event) => setDesired({ ...desired, hmacSecretReference: event.target.value })} />
          <Button className="md:col-span-2" disabled={pending || !connectionId} type="submit">
            Validate, create, and reconcile
          </Button>
        </form>
      ) : (
        <p className="mt-5 rounded-md bg-zinc-50 p-3 text-sm text-zinc-600">
          Platform integration-management permission is required to mutate
          webhook desired state.
        </p>
      )}
      <div className="mt-6 divide-y rounded-lg border">
        {subscriptions.map((subscription) => (
          <div className="flex flex-wrap items-center justify-between gap-4 p-4" key={subscription.subscriptionId}>
            <div>
              <p className="font-medium">
                {subscription.desiredState?.webhookName ?? 'Deleted webhook'} ·{' '}
                {subscription.desiredState?.eventType ?? '—'}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {subscription.status} · revision {subscription.revision} · provider{' '}
                {subscription.providerWebhookId ?? 'not reconciled'}
              </p>
            </div>
            {canManage && subscription.status !== 'deleted' ? (
              <div className="flex gap-2">
                <Button disabled={pending || !subscription.providerWebhookId} onClick={() => update(subscription)} size="sm" variant="outline">
                  Toggle active
                </Button>
                <Button disabled={pending || !subscription.providerWebhookId} onClick={() => remove(subscription)} size="sm" variant="destructive">
                  Delete
                </Button>
              </div>
            ) : null}
          </div>
        ))}
        {!subscriptions.length ? (
          <p className="p-4 text-sm text-zinc-500">No local webhook desired state.</p>
        ) : null}
      </div>
      <p className="mt-4 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        Subscription registration does not enable inbound processing. No
        delivery route or dispatcher exists until the D10 signature and replay
        contract is approved.
      </p>
    </section>
  );
}
