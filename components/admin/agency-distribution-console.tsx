'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Boxes, RefreshCw, Send, Webhook } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  adminQueryKeys,
  fetchPrivateJson,
  partnerDistributionQueryOptions,
} from '@/lib/client/admin-query';

type DiagnosticModel = {
  source: 'mCards';
  scope: 'approved_agency_marketer_mapping';
  mapping: { id: string; connectionId: string; marketerId: string };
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
  governedMappings: Array<{
    distributorOrganizationId: string;
    mappingSetId: string | null;
    providerDistributorId: string | null;
    providerCardIds: string[];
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

type GatedIntent = {
  intentId: string;
  document: {
    featureId: string;
    syndicationId: string;
    operation: { action: string };
  };
  status: string;
  gateCode: string;
  requestedAt: string;
  providerDispatchAvailable: false;
};

export function AgencyDistributionConsole({
  organizationId,
  canRequest = false,
}: {
  organizationId: string;
  canRequest?: boolean;
}) {
  const queryClient = useQueryClient();
  const query = useQuery(
    partnerDistributionQueryOptions<DiagnosticModel, GatedIntent>(
      organizationId
    )
  );
  const model = query.data?.diagnostics ?? null;
  const intents = query.data?.intents ?? [];
  const [intentForm, setIntentForm] = useState({
    distributorOrganizationId: '',
    featureId: '',
    syndicationId: '',
    action: 'update',
    assignmentId: '',
    mode: '',
    selectedCardIds: '',
    requestNote: '',
  });

  const effectiveDistributorOrganizationId =
    intentForm.distributorOrganizationId ||
    model?.governedMappings[0]?.distributorOrganizationId ||
    '';
  const requestMutation = useMutation({
    mutationFn: async () => {
      if (!model) throw new Error('Provider diagnostics are not loaded');
      const governed = model.governedMappings.find(
        ({ distributorOrganizationId }) =>
          distributorOrganizationId === effectiveDistributorOrganizationId
      );
      if (!governed?.providerDistributorId) {
        throw new Error('The selected Distributor is not mapped to mCards');
      }
      const selectedCardIds = intentForm.selectedCardIds
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
      const operation =
        intentForm.action === 'create'
          ? {
              action: 'create',
              distributorId: governed.providerDistributorId,
              cardAssignmentMode: intentForm.mode,
            }
          : intentForm.action === 'update'
            ? {
                action: 'update',
                assignmentId: intentForm.assignmentId,
                cardAssignmentMode: intentForm.mode,
              }
            : intentForm.action === 'remove'
              ? {
                  action: 'remove',
                  assignmentId: intentForm.assignmentId,
                }
              : {
                  action: 'update_syndication_settings',
                  assignmentMode: intentForm.mode,
                };
      await fetchPrivateJson(
        `/api/v1/organizations/${organizationId}/provider-distribution/intents`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({
            distributorOrganizationId: effectiveDistributorOrganizationId,
            connectionId: model.mapping.connectionId,
            requestNote: intentForm.requestNote,
            document: {
              featureId: intentForm.featureId,
              syndicationId: intentForm.syndicationId,
              marketerId: model.marketer.id,
              operation,
              selectedCardIds,
            },
          }),
        },
        'Request failed'
      );
    },
    onSuccess: async () => {
      setIntentForm((value) => ({
        ...value,
        featureId: '',
        syndicationId: '',
        assignmentId: '',
        mode: '',
        selectedCardIds: '',
        requestNote: '',
      }));
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.partnerDistribution(organizationId),
      });
    },
  });

  function requestIntent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    requestMutation.mutate();
  }

  if (query.isPending && !model) {
    return (
      <DistributionLoadingShell
        canRequest={canRequest}
        isFetching
        onRefresh={() => void query.refetch()}
      />
    );
  }
  if (query.error && !model) {
    return (
      <div className="grid gap-6">
        <DistributionLoadingShell
          canRequest={canRequest}
          isFetching={query.isFetching}
          onRefresh={() => void query.refetch()}
        />
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 text-amber-700" />
            <div className="min-w-0">
              <h2 className="font-semibold text-amber-950">
                Distribution diagnostics unavailable
              </h2>
              <p className="mt-1 text-sm text-amber-800">
                {query.error.message}
              </p>
              <p className="mt-2 text-xs text-amber-700">
                No empty or zero state is inferred. Ask a platform operator to
                review the connection-scoped Agency ↔ Marketer mapping.
              </p>
            </div>
          </div>
        </section>
      </div>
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
      {requestMutation.error || (query.error && model) ? (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          {requestMutation.error?.message ??
            query.error?.message ??
            'Refresh failed; showing the most recently loaded data.'}
        </section>
      ) : null}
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
            disabled={query.isFetching}
            onClick={() => {
              requestMutation.reset();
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
      <section className="rounded-lg border bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <Send className="mt-0.5 size-5 text-teal-700" />
          <div>
            <h2 className="font-semibold">Assignment desired state</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Agencies may request or moderate local intent. Provider execution
              is platform-only and remains unavailable under D04, D05, and D11.
            </p>
          </div>
        </div>
        {canRequest ? (
          <form
            className="mt-5 grid gap-3 md:grid-cols-2"
            onSubmit={requestIntent}
          >
            <Field label="Governed Distributor">
              <select
                className="h-9 rounded-md border bg-white px-3 text-sm"
                onChange={(event) =>
                  setIntentForm((value) => ({
                    ...value,
                    distributorOrganizationId: event.target.value,
                  }))
                }
                value={effectiveDistributorOrganizationId}
              >
                {model.governedMappings.map((mapping) => (
                  <option
                    key={mapping.distributorOrganizationId}
                    value={mapping.distributorOrganizationId}
                  >
                    {mapping.providerDistributorId
                      ?? mapping.distributorOrganizationId}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Action">
              <select
                className="h-9 rounded-md border bg-white px-3 text-sm"
                onChange={(event) =>
                  setIntentForm((value) => ({
                    ...value,
                    action: event.target.value,
                  }))
                }
                value={intentForm.action}
              >
                <option value="create">Create assignment intent</option>
                <option value="update">Update assignment mode intent</option>
                <option value="remove">Remove assignment intent</option>
                <option value="settings">Syndication settings intent</option>
              </select>
            </Field>
            <Field label="Feature UUID">
              <Input
                onChange={(event) =>
                  setIntentForm((value) => ({
                    ...value,
                    featureId: event.target.value,
                  }))
                }
                required
                value={intentForm.featureId}
              />
            </Field>
            <Field label="Syndication UUID">
              <Input
                onChange={(event) =>
                  setIntentForm((value) => ({
                    ...value,
                    syndicationId: event.target.value,
                  }))
                }
                required
                value={intentForm.syndicationId}
              />
            </Field>
            {['update', 'remove'].includes(intentForm.action) ? (
              <Field label="Assignment UUID">
                <Input
                  onChange={(event) =>
                    setIntentForm((value) => ({
                      ...value,
                      assignmentId: event.target.value,
                    }))
                  }
                  required
                  value={intentForm.assignmentId}
                />
              </Field>
            ) : null}
            {intentForm.action !== 'remove' ? (
              <Field label="Unconfirmed provider mode">
                <Input
                  onChange={(event) =>
                    setIntentForm((value) => ({
                      ...value,
                      mode: event.target.value,
                    }))
                  }
                  required
                  value={intentForm.mode}
                />
              </Field>
            ) : null}
            <Field label="Selected card UUIDs (comma separated)">
              <Input
                onChange={(event) =>
                  setIntentForm((value) => ({
                    ...value,
                    selectedCardIds: event.target.value,
                  }))
                }
                value={intentForm.selectedCardIds}
              />
            </Field>
            <Field label="Request and impact note">
              <Input
                maxLength={2000}
                minLength={8}
                onChange={(event) =>
                  setIntentForm((value) => ({
                    ...value,
                    requestNote: event.target.value,
                  }))
                }
                required
                value={intentForm.requestNote}
              />
            </Field>
            <div className="md:col-span-2">
              <Button disabled={requestMutation.isPending} type="submit">
                Record gated intent
              </Button>
            </div>
          </form>
        ) : (
          <p className="mt-4 text-sm text-zinc-500">
            Your role can inspect requests but cannot create them.
          </p>
        )}
        <div className="mt-5 divide-y rounded-lg border">
          {intents.map((intent) => (
            <div className="p-3 text-sm" key={intent.intentId}>
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-medium">
                  {intent.document.operation.action} ·{' '}
                  {intent.document.featureId}
                </p>
                <span className="text-xs text-amber-700">
                  {intent.status} · {intent.gateCode}
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                Syndication {intent.document.syndicationId} · requested{' '}
                {new Date(intent.requestedAt).toLocaleString()}
              </p>
            </div>
          ))}
          {!intents.length ? (
            <p className="p-3 text-sm text-zinc-500">
              No assignment intents recorded.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function DistributionLoadingShell({
  canRequest,
  isFetching,
  onRefresh,
}: {
  canRequest: boolean;
  isFetching: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="grid gap-6" aria-busy={isFetching}>
      <section className="rounded-lg border bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Boxes className="size-5 text-teal-700" />
              <h2 className="font-semibold">Provider distribution chain</h2>
            </div>
            <p className="mt-1 text-sm text-zinc-600">
              Live provider mappings load independently.
            </p>
          </div>
          <Button
            disabled={isFetching}
            onClick={onRefresh}
            size="sm"
            variant="outline"
          >
            <RefreshCw className={`size-4 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {[0, 1].map((item) => (
            <div className="h-40 animate-pulse rounded-lg border bg-zinc-50" key={item} />
          ))}
        </div>
      </section>
      <section className="rounded-lg border bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <Send className="mt-0.5 size-5 text-teal-700" />
          <div>
            <h2 className="font-semibold">Desired provider assignment</h2>
            <p className="mt-1 text-sm text-zinc-600">
              {canRequest
                ? 'Request controls become available as soon as the governed mapping loads.'
                : 'Your role can inspect requests but cannot create them.'}
            </p>
          </div>
        </div>
        {canRequest ? (
          <Button className="mt-4" disabled>
            Record gated intent
          </Button>
        ) : null}
      </section>
      <span className="sr-only">
        Loading the locally governed provider distribution chain…
      </span>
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
