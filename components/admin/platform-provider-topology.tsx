'use client';

import { useMemo, useState, useTransition } from 'react';
import { AlertTriangle, Network, RefreshCw, Webhook } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PlatformMCardsManagementModel } from '@/modules/integrations-mcards';

type Model = PlatformMCardsManagementModel;
type Topology = {
  source: 'mCards';
  connection: {
    id: string;
    environment: string;
    healthStatus: string;
  };
  features: Array<{ feature_uuid: string; title?: string | null }>;
  distributors: Array<{
    distributor_uuid: string;
    distributor_name?: string | null;
  }>;
  programs: Array<{
    distributor_card_uuid: string;
    name?: string | null;
  }>;
  marketers: Array<{ marketer_uuid: string; name?: string | null }>;
  webhooks: {
    desiredStateOnly: true;
    signedDeliveryVerified: false;
    items: Array<{
      webhook_uuid: string;
      url?: string | null;
      active?: boolean | null;
    }>;
    supportedEventTypes: string[];
  };
  coverage: { complete: false; explanation: string };
  evidence: Array<{ operationKey: string; lastSuccessAt?: string }>;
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

export function PlatformProviderTopology({ model }: { model: Model }) {
  const activeConnections = useMemo(
    () => model.connections.filter(({ status }) => status === 'active'),
    [model.connections]
  );
  const activeMappings = model.agencyMarketerMappings.filter(
    ({ status }) => status === 'active'
  );
  const [pending, startTransition] = useTransition();
  const [connectionId, setConnectionId] = useState(
    activeConnections[0]?.id ?? ''
  );
  const [topology, setTopology] = useState<Topology | null>(null);
  const [topologyError, setTopologyError] = useState<string | null>(null);
  const [mapping, setMapping] = useState({
    partnerOrganizationId: model.partners[0]?.id ?? '',
    connectionId: activeConnections[0]?.id ?? '',
    marketerExternalId: '',
    reviewNote: '',
    associationConfirmed: false,
  });

  function run(label: string, operation: () => Promise<void>) {
    startTransition(async () => {
      try {
        await operation();
        toast.success(label);
      } catch (cause) {
        toast.error(
          cause instanceof Error ? cause.message : `${label} failed`
        );
      }
    });
  }

  function inspect() {
    setTopologyError(null);
    run('Provider topology refreshed', async () => {
      const response = await fetch(
        `/api/v1/platform/mcards/connections/${connectionId}/topology`,
        {
          cache: 'no-store',
          headers: { 'X-Request-ID': crypto.randomUUID() },
        }
      );
      try {
        setTopology((await responseJson(response)) as Topology);
      } catch (cause) {
        setTopology(null);
        setTopologyError(
          cause instanceof Error ? cause.message : 'Provider topology failed'
        );
        throw cause;
      }
    });
  }

  function createMapping(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run('Agency Marketer mapping created', async () => {
      const response = await fetch(
        `/api/v1/platform/organizations/${mapping.partnerOrganizationId}/mcards-marketer-mappings`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({
            connectionId: mapping.connectionId,
            marketerExternalId: mapping.marketerExternalId,
            associationConfirmed: mapping.associationConfirmed,
            reviewNote: mapping.reviewNote || undefined,
          }),
        }
      );
      await responseJson(response);
      window.location.reload();
    });
  }

  function retireMapping(
    partnerOrganizationId: string,
    mappingId: string
  ) {
    const reason = window.prompt('Retirement reason');
    if (!reason?.trim()) return;
    run('Agency Marketer mapping retired', async () => {
      const response = await fetch(
        `/api/v1/platform/organizations/${partnerOrganizationId}/mcards-marketer-mappings/${mappingId}/retire`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({ reason }),
        }
      );
      await responseJson(response);
      window.location.reload();
    });
  }

  return (
    <div className="mt-8 grid gap-8">
      <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <Network className="mt-0.5 size-5 text-teal-700" />
          <div>
            <h2 className="text-lg font-semibold text-zinc-950">
              Distribution topology
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Bounded Admin, Marketer, and Webhooks reads. This information
              never grants local access.
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-end gap-3">
          <Field label="Active connection">
            <select
              className="h-9 min-w-64 rounded-md border border-zinc-200 bg-white px-3 text-sm"
              onChange={(event) => setConnectionId(event.target.value)}
              value={connectionId}
            >
              {activeConnections.map((connection) => (
                <option key={connection.id} value={connection.id}>
                  {connection.name} ({connection.environment})
                </option>
              ))}
            </select>
          </Field>
          <Button
            disabled={pending || !connectionId}
            onClick={inspect}
            variant="outline"
          >
            <RefreshCw className="size-4" />
            Inspect topology
          </Button>
        </div>
        {topologyError ? (
          <div className="mt-5 flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">Provider topology unavailable</p>
              <p className="mt-1">{topologyError}</p>
              <p className="mt-1 text-xs">
                No zero state is inferred from this failure.
              </p>
            </div>
          </div>
        ) : null}
        {topology ? (
          <div className="mt-6 grid gap-4">
            <div className="grid gap-3 sm:grid-cols-5">
              <Count label="Features" value={topology.features.length} />
              <Count
                label="Distributors"
                value={topology.distributors.length}
              />
              <Count label="Programs" value={topology.programs.length} />
              <Count label="Marketers" value={topology.marketers.length} />
              <Count label="Webhooks" value={topology.webhooks.items.length} />
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
              <div className="flex gap-3">
                <Webhook className="mt-0.5 size-4 shrink-0" />
                <div>
                  <p className="font-medium">
                    Webhook subscriptions are desired-state diagnostics only
                  </p>
                  <p className="mt-1 text-blue-800">
                    Signed delivery has not been verified. Supported events:{' '}
                    {topology.webhooks.supportedEventTypes.join(', ') || 'none reported'}.
                  </p>
                  <p className="mt-1 text-xs text-blue-700">
                    {topology.coverage.explanation}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-zinc-950">
          Agency ↔ Marketer mappings
        </h2>
        <p className="mt-1 text-sm text-zinc-600">
          Explicit, connection-scoped and reviewable. Association confirmation
          is required; provider identity does not create Agency authority.
        </p>
        <div className="mt-5 divide-y rounded-lg border">
          {activeMappings.map((item) => {
            const partner = model.partners.find(
              ({ id }) => id === item.partnerOrganizationId
            );
            const connection = model.connections.find(
              ({ id }) => id === item.connectionId
            );
            return (
              <div
                className="flex flex-wrap items-center justify-between gap-4 p-4"
                key={item.id}
              >
                <div>
                  <p className="text-sm font-medium">
                    {partner?.name ?? item.partnerOrganizationId}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {connection?.name ?? item.connectionId} · version{' '}
                    {item.version} · Marketer {item.marketerExternalId}
                  </p>
                  {item.reviewNote ? (
                    <p className="mt-1 text-xs text-zinc-600">
                      {item.reviewNote}
                    </p>
                  ) : null}
                </div>
                <Button
                  disabled={pending}
                  onClick={() =>
                    retireMapping(item.partnerOrganizationId, item.id)
                  }
                  size="sm"
                  variant="outline"
                >
                  Retire
                </Button>
              </div>
            );
          })}
          {!activeMappings.length ? (
            <p className="p-4 text-sm text-zinc-500">
              No active Agency Marketer mappings.
            </p>
          ) : null}
        </div>
        <form
          className="mt-6 grid gap-4 border-t pt-6 md:grid-cols-2"
          onSubmit={createMapping}
        >
          <Field label="Local Agency">
            <select
              className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm"
              onChange={(event) =>
                setMapping((value) => ({
                  ...value,
                  partnerOrganizationId: event.target.value,
                }))
              }
              required
              value={mapping.partnerOrganizationId}
            >
              <option value="">Select Agency</option>
              {model.partners.map((partner) => (
                <option key={partner.id} value={partner.id}>
                  {partner.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Active connection">
            <select
              className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm"
              onChange={(event) =>
                setMapping((value) => ({
                  ...value,
                  connectionId: event.target.value,
                }))
              }
              required
              value={mapping.connectionId}
            >
              <option value="">Select connection</option>
              {activeConnections.map((connection) => (
                <option key={connection.id} value={connection.id}>
                  {connection.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="mCards Marketer UUID">
            <Input
              onChange={(event) =>
                setMapping((value) => ({
                  ...value,
                  marketerExternalId: event.target.value,
                }))
              }
              required
              value={mapping.marketerExternalId}
            />
          </Field>
          <Field label="Review note">
            <Input
              maxLength={2_000}
              onChange={(event) =>
                setMapping((value) => ({
                  ...value,
                  reviewNote: event.target.value,
                }))
              }
              value={mapping.reviewNote}
            />
          </Field>
          <label className="flex items-center gap-2 rounded-md border p-3 text-sm text-zinc-700 md:col-span-2">
            <input
              checked={mapping.associationConfirmed}
              onChange={(event) =>
                setMapping((value) => ({
                  ...value,
                  associationConfirmed: event.target.checked,
                }))
              }
              required
              type="checkbox"
            />
            I independently verified this provider Marketer belongs to this
            local Agency on the selected connection.
          </label>
          <Button
            className="md:w-fit"
            disabled={pending || !activeConnections.length}
            type="submit"
          >
            Create reviewed mapping
          </Button>
        </form>
      </section>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border bg-zinc-50 p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}
