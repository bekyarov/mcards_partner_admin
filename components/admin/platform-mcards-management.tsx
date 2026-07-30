'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PlatformMCardsManagementModel } from '@/modules/integrations-mcards';

type Props = { model: PlatformMCardsManagementModel };

async function command(url: string, body: unknown, idempotent = false) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Request-ID': crypto.randomUUID(),
      ...(idempotent ? { 'Idempotency-Key': crypto.randomUUID() } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error);
  return response.json();
}

async function patch(url: string, body: unknown) {
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'X-Request-ID': crypto.randomUUID(),
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error);
  return response.json();
}

export function PlatformMCardsManagement({ model }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [connectionForm, setConnectionForm] = useState({
    environment: 'uat' as 'uat' | 'production',
    name: 'mCards UAT',
    apiBaseUrl: 'https://uat-us.mcards.com',
    credentialReference: 'env:MCARDS_HMAC_KEY',
  });
  const activeConnections = model.connections.filter(
    ({ status }) => status === 'active'
  );
  const environmentConnection = model.connections.find(
    ({ environmentManaged }) => environmentManaged
  );
  const [mappingForm, setMappingForm] = useState({
    distributorOrganizationId: model.distributors[0]?.id ?? '',
    connectionId: activeConnections[0]?.id ?? '',
    distributorUuid: '',
    primaryCardUuid: '',
    marketerUuid: '',
    currencyUuids: '',
    currencyProviderUuid: '',
    gatewayUuid: '',
    associationConfirmed: false,
  });
  const [rotationForm, setRotationForm] = useState({
    connectionId:
      model.connections.find(
        ({ status, environmentManaged }) =>
          status !== 'retired' && !environmentManaged
      )?.id ?? '',
    credentialReference: 'env:MCARDS_HMAC_KEY_NEXT',
  });
  const [workForm, setWorkForm] = useState({
    distributorOrganizationId: model.distributors[0]?.id ?? '',
    connectionId: activeConnections[0]?.id ?? '',
    resourceType: 'distributor' as 'distributor' | 'distributor_card' | 'currency',
    requestedLabel: '',
    safeInstructions: '',
  });
  const selectedDistributor = useMemo(
    () =>
      model.distributors.find(
        ({ id }) => id === mappingForm.distributorOrganizationId
      ),
    [mappingForm.distributorOrganizationId, model.distributors]
  );

  function run(label: string, operation: () => Promise<unknown>) {
    startTransition(async () => {
      try {
        await operation();
        toast.success(label);
        router.refresh();
      } catch {
        toast.error(`${label} failed`);
      }
    });
  }

  function submitConnection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run('Connection created', () =>
      command(
        '/api/v1/platform/mcards/connections',
        { ...connectionForm, capabilities: ['distributors.read', 'cards.read', 'currency.read'] },
        true
      )
    );
  }

  function submitMapping(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const currencies = mappingForm.currencyUuids
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    run('Mapping draft created', () =>
      command(
        `/api/v1/platform/distributors/${mappingForm.distributorOrganizationId}/mcards-mappings`,
        {
          connectionId: mappingForm.connectionId,
          associationConfirmed: mappingForm.associationConfirmed,
          resources: [
            {
              resourceType: 'distributor',
              externalId: mappingForm.distributorUuid,
            },
            {
              resourceType: 'distributor_card',
              externalId: mappingForm.primaryCardUuid,
              isPrimary: true,
            },
            ...(mappingForm.marketerUuid
              ? [{
                  resourceType: 'marketer',
                  externalId: mappingForm.marketerUuid,
                }]
              : []),
            ...currencies.map((externalId) => ({
              resourceType: 'currency',
              externalId,
            })),
            ...(mappingForm.currencyProviderUuid
              ? [{
                  resourceType: 'currency_provider',
                  externalId: mappingForm.currencyProviderUuid,
                }]
              : []),
            ...(mappingForm.gatewayUuid
              ? [{
                  resourceType: 'gateway',
                  externalId: mappingForm.gatewayUuid,
                }]
              : []),
          ],
        },
        true
      )
    );
  }

  return (
    <div className="grid gap-8">
      <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-950">Connections</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Credentials stay in server environment variables; only their reference is persisted.
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-3">
          {model.connections.length ? (
            model.connections.map((connection) => (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4" key={connection.id}>
                <div>
                  <p className="font-medium text-zinc-950">{connection.name}</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {connection.environment.toUpperCase()} · {connection.apiBaseUrl} · {connection.status} · health {connection.healthStatus}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Credential version {connection.credentialVersion} · last healthy {connection.lastHealthSuccessAt ? new Date(connection.lastHealthSuccessAt).toLocaleString() : 'never'}
                  </p>
                  {connection.environmentManaged ? (
                    <p className="mt-1 text-xs font-medium text-teal-700">
                      Managed automatically from server environment variables
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={pending}
                    onClick={() => run('Connection health checked', () => command(`/api/v1/platform/mcards/connections/${connection.id}/health`, {}, true))}
                    size="sm"
                    variant="outline"
                  >
                    Check health
                  </Button>
                  {connection.status !== 'retired' && !connection.environmentManaged ? (
                    <Button
                      disabled={pending || (connection.status !== 'active' && connection.healthStatus !== 'healthy')}
                      onClick={() => run(connection.status === 'active' ? 'Connection disabled' : 'Connection activated', () => patch(`/api/v1/platform/mcards/connections/${connection.id}`, { status: connection.status === 'active' ? 'disabled' : 'active' }))}
                      size="sm"
                      variant="outline"
                    >
                      {connection.status === 'active' ? 'Disable' : 'Activate'}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))
          ) : (
            <p className="rounded-lg border border-dashed p-4 text-sm text-zinc-500">No mCards connection configured.</p>
          )}
        </div>
        {environmentConnection ? (
          <p className="mt-6 rounded-lg border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
            This UAT connection uses <code>MCARDS_API_URL</code>,{' '}
            <code>MCARDS_HMAC_KEY</code>, and <code>MCARDS_HMAC_SECRET</code>{' '}
            directly. Change those server variables to update it; no connection
            draft or credential rotation is required here.
          </p>
        ) : (
        <form className="mt-6 grid gap-4 border-t pt-6 md:grid-cols-2" onSubmit={submitConnection}>
          <Field label="Name">
            <Input value={connectionForm.name} onChange={(event) => setConnectionForm((value) => ({ ...value, name: event.target.value }))} required />
          </Field>
          <Field label="Environment">
            <select className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm" value={connectionForm.environment} onChange={(event) => setConnectionForm((value) => ({ ...value, environment: event.target.value as 'uat' | 'production' }))}>
              <option value="uat">UAT</option>
              <option value="production">Production</option>
            </select>
          </Field>
          <Field label="HTTPS API base URL">
            <Input type="url" value={connectionForm.apiBaseUrl} onChange={(event) => setConnectionForm((value) => ({ ...value, apiBaseUrl: event.target.value }))} required />
          </Field>
          <Field label="Credential environment reference">
            <Input value={connectionForm.credentialReference} onChange={(event) => setConnectionForm((value) => ({ ...value, credentialReference: event.target.value }))} pattern="env:MCARDS_[A-Z0-9_]+" required />
          </Field>
          <Button className="md:col-span-2 md:w-fit" disabled={pending} type="submit">Create connection draft</Button>
        </form>
        )}
        {model.connections.some(
          ({ status, environmentManaged }) =>
            status !== 'retired' && !environmentManaged
        ) ? (
        <form
          className="mt-6 grid gap-4 border-t pt-6 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            run('Credential reference rotated; connection disabled', () =>
              command(
                `/api/v1/platform/mcards/connections/${rotationForm.connectionId}/credential-rotation`,
                { credentialReference: rotationForm.credentialReference },
                true
              )
            );
          }}
        >
          <Field label="Connection to rotate">
            <select className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm" value={rotationForm.connectionId} onChange={(event) => setRotationForm((value) => ({ ...value, connectionId: event.target.value }))}>
              {model.connections.filter(({ status, environmentManaged }) => status !== 'retired' && !environmentManaged).map((connection) => <option key={connection.id} value={connection.id}>{connection.name}</option>)}
            </select>
          </Field>
          <Field label="Replacement credential reference">
            <Input value={rotationForm.credentialReference} onChange={(event) => setRotationForm((value) => ({ ...value, credentialReference: event.target.value }))} pattern="env:MCARDS_[A-Z0-9_]+" required />
          </Field>
          <Button className="md:col-span-2 md:w-fit" disabled={pending || !rotationForm.connectionId} type="submit" variant="outline">Rotate reference</Button>
        </form>
        ) : null}
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-zinc-950">Distributor mappings and launch</h2>
        <p className="mt-1 text-sm text-zinc-600">Each validation is read-only. Go-live pins one validated mapping version.</p>
        <form className="mt-6 grid gap-4 md:grid-cols-2" onSubmit={submitMapping}>
          <Field label="Local Distributor">
            <select className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm" value={mappingForm.distributorOrganizationId} onChange={(event) => setMappingForm((value) => ({ ...value, distributorOrganizationId: event.target.value }))} required>
              <option value="">Select Distributor</option>
              {model.distributors.map((distributor) => <option key={distributor.id} value={distributor.id}>{distributor.name}</option>)}
            </select>
          </Field>
          <Field label="Active connection">
            <select className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm" value={mappingForm.connectionId} onChange={(event) => setMappingForm((value) => ({ ...value, connectionId: event.target.value }))} required>
              <option value="">Select connection</option>
              {activeConnections.map((connection) => <option key={connection.id} value={connection.id}>{connection.name} ({connection.environment})</option>)}
            </select>
          </Field>
          <Field label="mCards Distributor UUID"><Input value={mappingForm.distributorUuid} onChange={(event) => setMappingForm((value) => ({ ...value, distributorUuid: event.target.value }))} required /></Field>
          <Field label="Primary distributor-card UUID"><Input value={mappingForm.primaryCardUuid} onChange={(event) => setMappingForm((value) => ({ ...value, primaryCardUuid: event.target.value }))} required /></Field>
          <Field label="Marketer UUID (optional)"><Input value={mappingForm.marketerUuid} onChange={(event) => setMappingForm((value) => ({ ...value, marketerUuid: event.target.value }))} /></Field>
          <Field label="Currency UUIDs (comma separated)"><Input value={mappingForm.currencyUuids} onChange={(event) => setMappingForm((value) => ({ ...value, currencyUuids: event.target.value }))} /></Field>
          <Field label="Currency provider UUID (optional)"><Input value={mappingForm.currencyProviderUuid} onChange={(event) => setMappingForm((value) => ({ ...value, currencyProviderUuid: event.target.value }))} /></Field>
          <Field label="Payment gateway UUID (optional)"><Input value={mappingForm.gatewayUuid} onChange={(event) => setMappingForm((value) => ({ ...value, gatewayUuid: event.target.value }))} /></Field>
          <label className="flex items-center gap-2 self-end rounded-md border p-3 text-sm text-zinc-700">
            <input checked={mappingForm.associationConfirmed} onChange={(event) => setMappingForm((value) => ({ ...value, associationConfirmed: event.target.checked }))} required type="checkbox" />
            I confirmed these mCards resources belong to this local Distributor.
          </label>
          <Button className="md:col-span-2 md:w-fit" disabled={pending || !activeConnections.length} type="submit">Create mapping draft</Button>
        </form>

        {selectedDistributor ? (
          <div className="mt-6 rounded-lg border bg-zinc-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-medium text-zinc-950">{selectedDistributor.name}</p>
                <p className="mt-1 text-xs text-zinc-500">Launch {selectedDistributor.launchState} · readiness {selectedDistributor.readinessStatus} · mapping {selectedDistributor.latestMapping ? `v${selectedDistributor.latestMapping.version} ${selectedDistributor.latestMapping.status}` : 'missing'}</p>
                {selectedDistributor.latestMapping?.operatorGuidance ? (
                  <p className="mt-2 max-w-2xl text-xs text-amber-700">
                    {selectedDistributor.latestMapping.validationErrorCategory}: {selectedDistributor.latestMapping.operatorGuidance}
                  </p>
                ) : null}
              </div>
              {selectedDistributor.latestMapping ? (
                <div className="flex flex-wrap gap-2">
                  <Button disabled={pending || !['draft', 'invalid', 'valid'].includes(selectedDistributor.latestMapping.status)} onClick={() => run('Mapping validation completed', () => command(`/api/v1/platform/distributors/${selectedDistributor.id}/mcards-mappings/${selectedDistributor.latestMapping!.id}/validate`, {}))} size="sm" variant="outline">Validate</Button>
                  <Button disabled={pending} onClick={() => run('Readiness evaluated', () => command(`/api/v1/platform/distributors/${selectedDistributor.id}/launch/readiness`, { mappingSetId: selectedDistributor.latestMapping!.id }))} size="sm" variant="outline">Check readiness</Button>
                  <Button disabled={pending || selectedDistributor.readinessStatus !== 'ready'} onClick={() => run('Distributor is live', () => command(`/api/v1/platform/distributors/${selectedDistributor.id}/launch/go-live`, { mappingSetId: selectedDistributor.latestMapping!.id }, true))} size="sm">Go live</Button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-zinc-950">Manual provider work</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Resource creation is performed in mCards by an operator and linked here with evidence; this application never calls an undocumented create endpoint.
        </p>
        <form
          className="mt-6 grid gap-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            run('Provider work item created', () =>
              command('/api/v1/platform/mcards/provider-work-items', workForm, true)
            );
          }}
        >
          <Field label="Local Distributor">
            <select className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm" value={workForm.distributorOrganizationId} onChange={(event) => setWorkForm((value) => ({ ...value, distributorOrganizationId: event.target.value }))}>
              {model.distributors.map((distributor) => <option key={distributor.id} value={distributor.id}>{distributor.name}</option>)}
            </select>
          </Field>
          <Field label="Connection">
            <select className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm" value={workForm.connectionId} onChange={(event) => setWorkForm((value) => ({ ...value, connectionId: event.target.value }))}>
              {activeConnections.map((connection) => <option key={connection.id} value={connection.id}>{connection.name}</option>)}
            </select>
          </Field>
          <Field label="Resource type">
            <select className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm" value={workForm.resourceType} onChange={(event) => setWorkForm((value) => ({ ...value, resourceType: event.target.value as typeof workForm.resourceType }))}>
              <option value="distributor">Distributor</option>
              <option value="distributor_card">Distributor card</option>
              <option value="currency">Currency</option>
            </select>
          </Field>
          <Field label="Requested provider label">
            <Input value={workForm.requestedLabel} onChange={(event) => setWorkForm((value) => ({ ...value, requestedLabel: event.target.value }))} required />
          </Field>
          <Field label="Safe operator instructions">
            <Input value={workForm.safeInstructions} onChange={(event) => setWorkForm((value) => ({ ...value, safeInstructions: event.target.value }))} />
          </Field>
          <Button className="self-end md:w-fit" disabled={pending || !activeConnections.length} type="submit">Create work item</Button>
        </form>
        <div className="mt-6 grid gap-2">
          {model.providerWorkItems.map((item) => (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm" key={item.id}>
              <div>
                <p className="font-medium text-zinc-900">{item.requestedLabel}</p>
                <p className="text-xs text-zinc-500">{item.resourceType} · {item.status} · {new Date(item.updatedAt).toLocaleString()}</p>
              </div>
              {['requested', 'blocked'].includes(item.status) ? (
                <Button disabled={pending} onClick={() => run('Provider work started', () => patch(`/api/v1/platform/mcards/provider-work-items/${item.id}`, { status: 'in_progress' }))} size="sm" variant="outline">Start</Button>
              ) : null}
            </div>
          ))}
          {!model.providerWorkItems.length ? <p className="rounded-lg border border-dashed p-4 text-sm text-zinc-500">No manual provider work is open or recorded.</p> : null}
        </div>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-2"><Label>{label}</Label>{children}</div>;
}
