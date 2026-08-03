'use client';

import { useMemo, useState, useTransition } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ImageUp,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { PlatformMCardsManagementModel } from '@/modules/integrations-mcards';

type Model = PlatformMCardsManagementModel;
type ProviderFeature = {
  feature_uuid: string;
  display_title: string | null;
  status?: string | null;
};
type ProviderCatalogItem = {
  id: string;
  providerFeatureId: string;
  localFeatureKey: string;
  displayTitle: string;
  category: string | null;
  providerStatus: string | null;
};
type FeatureControl = {
  connectionId: string;
  featureKey: string;
  providerFeatureId: string;
  provider: {
    feature: Record<string, unknown> & ProviderFeature;
    bannerImages: Array<{ uuid: string; url: string }>;
    syndications: Array<{
      syndication_uuid: string;
      business_name?: string | null;
      status?: string | null;
      assignment_mode?: string | null;
    }>;
  };
  impact: {
    syndications: Array<{
      syndicationId: string;
      businessName: string | null;
      assignmentCount: number;
    }>;
    assignments: Array<{
      assignmentId: string;
      distributorName: string | null;
      cardCount: number;
    }>;
    coverage: { complete: boolean; explanation: string };
  };
  draft: {
    revision: number;
    document: unknown;
    contentHash: string;
    updatedAt: string;
  } | null;
  approvedVersions: Array<{
    versionId: string;
    version: number;
    document: {
      assets?: {
        bannerImageRemovalIds?: string[];
      };
      syndicationIntents?: Array<{
        syndicationId: string;
        action: 'update' | 'remove';
      }>;
    };
    contentHash: string;
    approvedAt: string;
  }>;
  publication: {
    versionId: string;
    commandId: string;
    publishedAt: string;
  } | null;
  assets: Array<{
    assetId: string;
    purpose: string;
    fileName: string;
    scanStatus: string;
    status: string;
    providerUrl: string | null;
  }>;
  commands: Array<{
    commandId: string;
    commandKind: string;
    status: string;
    reconciliationStatus: string;
    dispatchCount: number;
    errorCode: string | null;
    createdAt: string;
  }>;
  gates: Record<
    string,
    { enabled: false; decision: string }
  >;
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

export function PlatformAdminFeatureConsole({ model }: { model: Model }) {
  const activeConnections = model.connections.filter(
    ({ status }) => status === 'active'
  );
  const [pending, startTransition] = useTransition();
  const [connectionId, setConnectionId] = useState(
    activeConnections[0]?.id ?? ''
  );
  const [providerFeatures, setProviderFeatures] = useState<ProviderFeature[]>(
    []
  );
  const [catalogItems, setCatalogItems] = useState<ProviderCatalogItem[]>([]);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [selectedCatalogFeature, setSelectedCatalogFeature] =
    useState<ProviderCatalogItem | null>(null);
  const [featureKey, setFeatureKey] = useState(
    model.featureLinks.find(
      (link) =>
        link.connectionId === (activeConnections[0]?.id ?? '')
        && link.status === 'active'
    )?.featureKey
      ?? model.localFeatures[0]?.key
      ?? ''
  );
  const activeLink =
    model.featureLinks.find(
      (link) =>
        link.connectionId === connectionId
        && link.featureKey === featureKey
        && link.status === 'active'
    )
    ?? (selectedCatalogFeature?.localFeatureKey === featureKey
      ? {
          connectionId,
          featureKey,
          providerFeatureId: selectedCatalogFeature.providerFeatureId,
          status: 'active',
          lastObservedAt: null,
        }
      : undefined);
  const [providerFeatureId, setProviderFeatureId] = useState(
    activeLink?.providerFeatureId ?? ''
  );
  const [createTitle, setCreateTitle] = useState('');
  const [createSubtitle, setCreateSubtitle] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createMarketerId, setCreateMarketerId] = useState('');
  const [createType, setCreateType] = useState('app');
  const [createSubtype, setCreateSubtype] = useState('standard');
  const [createOfferType, setCreateOfferType] = useState('standard');
  const [createCategory, setCreateCategory] = useState('Apps');
  const [createStatus, setCreateStatus] = useState('active');
  const [createUnrestricted, setCreateUnrestricted] = useState(false);
  const [control, setControl] = useState<FeatureControl | null>(null);
  const [draftText, setDraftText] = useState('');
  const [approvalReason, setApprovalReason] = useState('');
  const [approvalConfirmed, setApprovalConfirmed] = useState(false);
  const [assetPurpose, setAssetPurpose] = useState('display_icon');
  const [assetFile, setAssetFile] = useState<File | null>(null);
  const [reconciliationCommandId, setReconciliationCommandId] = useState('');
  const [reconciliationOutcome, setReconciliationOutcome] = useState<
    'matched' | 'divergent'
  >('matched');
  const [reconciliationEvidence, setReconciliationEvidence] = useState('');
  const [reconciliationReason, setReconciliationReason] = useState('');
  const [reconciliationProviderUrl, setReconciliationProviderUrl] =
    useState('');
  const [
    reconciliationProviderResourceId,
    setReconciliationProviderResourceId,
  ] = useState('');
  const latestVersion = control?.approvedVersions[0] ?? null;
  const linksForConnection = useMemo(
    () =>
      model.featureLinks.filter(
        (link) => link.connectionId === connectionId && link.status === 'active'
      ),
    [connectionId, model.featureLinks]
  );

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

  async function refreshProviderCatalog() {
    const response = await fetch(
      `/api/v1/platform/mcards/connections/${connectionId}/topology`,
      {
        cache: 'no-store',
        headers: { 'X-Request-ID': crypto.randomUUID() },
      }
    );
    const topology = (await responseJson(response)) as {
      features: ProviderFeature[];
    };
    setProviderFeatures(topology.features);
  }

  async function searchMirroredCatalog() {
    const parameters = new URLSearchParams({
      page: '1',
      perPage: '100',
      ...(catalogQuery.trim() ? { query: catalogQuery.trim() } : {}),
    });
    const response = await fetch(
      `/api/v1/platform/mcards/connections/${connectionId}/provider-features?${parameters}`,
      {
        cache: 'no-store',
        headers: { 'X-Request-ID': crypto.randomUUID() },
      }
    );
    const result = (await responseJson(response)) as {
      items: ProviderCatalogItem[];
    };
    setCatalogItems(result.items);
  }

  function synchronizeCatalog() {
    run('mCards feature catalog synchronized', async () => {
      const response = await fetch(
        `/api/v1/platform/mcards/connections/${connectionId}/provider-features`,
        {
          method: 'POST',
          headers: { 'X-Request-ID': crypto.randomUUID() },
        }
      );
      await responseJson(response);
      await searchMirroredCatalog();
    });
  }

  function createFeature(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run('mCards feature created and cataloged', async () => {
      const response = await fetch(
        `/api/v1/platform/mcards/connections/${connectionId}/admin-features`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({
            marketer_uuid: createMarketerId,
            type: createType,
            subtype: createSubtype,
            offer_type: createOfferType,
            display_title: createTitle,
            display_subtitle: createSubtitle,
            display_description: createDescription,
            status: createStatus,
            category: createCategory,
            unrestricted: createUnrestricted,
          }),
        }
      );
      const result = (await responseJson(response)) as {
        status: string;
        commandId: string;
      };
      if (result.status !== 'succeeded') {
        throw new Error(
          `Creation needs reconciliation before retrying (command ${result.commandId.slice(0, 8)}).`
        );
      }
      setCreateTitle('');
      setCreateSubtitle('');
      setCreateDescription('');
      await searchMirroredCatalog();
    });
  }

  function mapFeature() {
    run('Provider feature link saved', async () => {
      const response = await fetch(
        `/api/v1/platform/mcards/connections/${connectionId}/feature-links`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({ featureKey, providerFeatureId }),
        }
      );
      await responseJson(response);
      window.location.reload();
    });
  }

  async function loadControl() {
    const response = await fetch(controlUrl(connectionId, featureKey), {
      cache: 'no-store',
      headers: { 'X-Request-ID': crypto.randomUUID() },
    });
    const value = (await responseJson(response)) as FeatureControl;
    setControl(value);
    setProviderFeatureId(value.providerFeatureId);
    setDraftText(
      JSON.stringify(value.draft?.document ?? initialDocument(value), null, 2)
    );
  }

  function saveDraft() {
    run('Admin feature draft saved', async () => {
      let document: unknown;
      try {
        document = JSON.parse(draftText);
      } catch {
        throw new Error('Draft JSON is invalid');
      }
      const response = await fetch(controlUrl(connectionId, featureKey), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          expectedRevision: control?.draft?.revision ?? null,
          document,
        }),
      });
      await responseJson(response);
      await loadControl();
    });
  }

  function approveDraft() {
    if (!control?.draft) return;
    run('Admin feature version approved', async () => {
      const response = await fetch(
        `${controlUrl(connectionId, featureKey)}/approve`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({
            expectedRevision: control.draft!.revision,
            reason: approvalReason,
            confirmed: approvalConfirmed,
          }),
        }
      );
      await responseJson(response);
      setApprovalReason('');
      setApprovalConfirmed(false);
      await loadControl();
    });
  }

  function publishPatch() {
    if (!latestVersion) return;
    run('Admin feature command completed', async () => {
      const response = await fetch(
        `${controlUrl(connectionId, featureKey)}/publish`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({ versionId: latestVersion.versionId }),
        }
      );
      await responseJson(response);
      await loadControl();
    });
  }

  function uploadAsset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!assetFile) return;
    run('Provider feature asset scanned', async () => {
      const form = new FormData();
      form.append('purpose', assetPurpose);
      form.append('file', assetFile);
      const response = await fetch(
        `${controlUrl(connectionId, featureKey)}/assets`,
        {
          method: 'POST',
          headers: { 'X-Request-ID': crypto.randomUUID() },
          body: form,
        }
      );
      await responseJson(response);
      setAssetFile(null);
      await loadControl();
    });
  }

  function publishAsset(assetId: string) {
    if (!latestVersion) return;
    run('Provider feature asset command completed', async () => {
      const response = await fetch(
        `${controlUrl(connectionId, featureKey)}/assets/${assetId}/publish`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({ versionId: latestVersion.versionId }),
        }
      );
      await responseJson(response);
      await loadControl();
    });
  }

  function runSyndication(syndicationId: string) {
    if (!latestVersion) return;
    run('Syndication command completed', async () => {
      const response = await fetch(
        `${controlUrl(connectionId, featureKey)}/syndications`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({
            versionId: latestVersion.versionId,
            syndicationId,
          }),
        }
      );
      await responseJson(response);
      await loadControl();
    });
  }

  function removeBanner(bannerImageId: string) {
    if (!latestVersion) return;
    run('Banner removal command completed', async () => {
      const response = await fetch(
        `${controlUrl(connectionId, featureKey)}/banners/${bannerImageId}`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({ versionId: latestVersion.versionId }),
        }
      );
      await responseJson(response);
      await loadControl();
    });
  }

  function reconcileCommand() {
    if (!reconciliationCommandId) return;
    run('Manual reconciliation recorded', async () => {
      const response = await fetch(
        `/api/v1/platform/mcards/commands/${reconciliationCommandId}/reconciliation`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-ID': crypto.randomUUID(),
          },
          body: JSON.stringify({
            outcome: reconciliationOutcome,
            evidenceReference: reconciliationEvidence,
            reason: reconciliationReason,
            ...(reconciliationProviderUrl
              ? { providerUrl: reconciliationProviderUrl }
              : {}),
            ...(reconciliationProviderResourceId
              ? { providerResourceId: reconciliationProviderResourceId }
              : {}),
          }),
        }
      );
      await responseJson(response);
      setReconciliationCommandId('');
      setReconciliationEvidence('');
      setReconciliationReason('');
      setReconciliationProviderUrl('');
      setReconciliationProviderResourceId('');
      await loadControl();
    });
  }

  return (
    <section className="mt-8 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-950">
            Admin feature control
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-zinc-600">
            Platform-approved local intent, one-attempt provider writes, and
            authoritative mCards catalog synchronization and read-back.
          </p>
        </div>
        <Button
          disabled={pending || !connectionId}
          onClick={() => run('Provider feature catalog refreshed', refreshProviderCatalog)}
          variant="outline"
        >
          <RefreshCw className="size-4" />
          Load provider features
        </Button>
      </div>

      <form
        className="mt-6 rounded-lg border border-teal-200 bg-teal-50/40 p-4"
        onSubmit={createFeature}
      >
        <div className="flex items-start gap-3">
          <Plus className="mt-0.5 size-5 text-teal-700" />
          <div>
            <h3 className="font-medium text-zinc-950">Create mCards feature</h3>
            <p className="mt-1 text-xs leading-5 text-zinc-600">
              Creation is dispatched once to mCards Admin, verified by
              read-back, and inserted into the synchronized app-store catalog.
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <Field label="Display title">
            <Input
              maxLength={160}
              onChange={(event) => setCreateTitle(event.target.value)}
              required
              value={createTitle}
            />
          </Field>
          <Field label="Marketer UUID">
            <Input
              onChange={(event) => setCreateMarketerId(event.target.value)}
              placeholder="00000000-0000-4000-8000-000000000000"
              required
              value={createMarketerId}
            />
          </Field>
          <Field label="Category">
            <Input
              maxLength={100}
              onChange={(event) => setCreateCategory(event.target.value)}
              required
              value={createCategory}
            />
          </Field>
          <Field label="Type">
            <Input
              maxLength={100}
              onChange={(event) => setCreateType(event.target.value)}
              required
              value={createType}
            />
          </Field>
          <Field label="Subtype">
            <Input
              maxLength={100}
              onChange={(event) => setCreateSubtype(event.target.value)}
              required
              value={createSubtype}
            />
          </Field>
          <Field label="Offer type">
            <Input
              maxLength={100}
              onChange={(event) => setCreateOfferType(event.target.value)}
              required
              value={createOfferType}
            />
          </Field>
          <Field label="Status">
            <Input
              maxLength={100}
              onChange={(event) => setCreateStatus(event.target.value)}
              required
              value={createStatus}
            />
          </Field>
          <Field label="Subtitle">
            <Input
              maxLength={240}
              onChange={(event) => setCreateSubtitle(event.target.value)}
              value={createSubtitle}
            />
          </Field>
          <label className="flex h-9 items-center gap-2 self-end text-sm text-zinc-700">
            <input
              checked={createUnrestricted}
              onChange={(event) => setCreateUnrestricted(event.target.checked)}
              type="checkbox"
            />
            Unrestricted provider feature
          </label>
          <label className="grid gap-2 md:col-span-3">
            <span className="text-sm font-medium">Description</span>
            <textarea
              className="min-h-20 rounded-md border bg-white px-3 py-2 text-sm"
              maxLength={4_000}
              onChange={(event) => setCreateDescription(event.target.value)}
              value={createDescription}
            />
          </label>
        </div>
        <Button
          className="mt-4"
          disabled={
            pending
            || !connectionId
            || !createTitle.trim()
            || !createMarketerId.trim()
            || !createType.trim()
            || !createSubtype.trim()
            || !createOfferType.trim()
            || !createCategory.trim()
            || !createStatus.trim()
          }
          type="submit"
        >
          <Plus className="size-4" />
          Create in mCards
        </Button>
      </form>

      <div className="mt-6 rounded-lg border p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Provider catalog search">
            <Input
              onChange={(event) => setCatalogQuery(event.target.value)}
              placeholder="Title, category, type, or subtype"
              value={catalogQuery}
            />
          </Field>
          <Button
            disabled={pending || !connectionId}
            onClick={() => run('Catalog search completed', searchMirroredCatalog)}
            type="button"
            variant="outline"
          >
            <Search className="size-4" /> Search mirror
          </Button>
          <Button
            disabled={pending || !connectionId}
            onClick={synchronizeCatalog}
            type="button"
            variant="outline"
          >
            <RefreshCw className="size-4" /> Sync all pages
          </Button>
        </div>
        {catalogItems.length ? (
          <select
            className="mt-3 h-10 w-full rounded-md border bg-white px-3 text-sm"
            onChange={(event) => {
              const item = catalogItems.find(({ id }) => id === event.target.value);
              if (!item) return;
              setSelectedCatalogFeature(item);
              setFeatureKey(item.localFeatureKey);
              setProviderFeatureId(item.providerFeatureId);
              setControl(null);
            }}
            value={selectedCatalogFeature?.id ?? ''}
          >
            <option value="">Select a synchronized provider feature</option>
            {catalogItems.map((item) => (
              <option key={item.id} value={item.id}>
                {item.displayTitle} · {item.category ?? 'Uncategorized'} · {item.providerStatus ?? 'unknown'}
              </option>
            ))}
          </select>
        ) : (
          <p className="mt-3 text-xs text-zinc-500">
            Search the mirror or synchronize the complete mCards catalog.
          </p>
        )}
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Field label="Active connection">
          <select
            className="h-9 rounded-md border bg-white px-3 text-sm"
            onChange={(event) => {
              const next = event.target.value;
              setConnectionId(next);
              setControl(null);
              setSelectedCatalogFeature(null);
              setCatalogItems([]);
              const link = model.featureLinks.find(
                (item) => item.connectionId === next && item.status === 'active'
              );
              if (link) {
                setFeatureKey(link.featureKey);
                setProviderFeatureId(link.providerFeatureId);
              }
            }}
            value={connectionId}
          >
            {activeConnections.map((connection) => (
              <option key={connection.id} value={connection.id}>
                {connection.name} ({connection.environment})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Local feature">
          <select
            className="h-9 rounded-md border bg-white px-3 text-sm"
            onChange={(event) => {
              const next = event.target.value;
              setFeatureKey(next);
              setControl(null);
              setSelectedCatalogFeature(null);
              setProviderFeatureId(
                linksForConnection.find((link) => link.featureKey === next)
                  ?.providerFeatureId ?? ''
              );
            }}
            value={featureKey}
          >
            {model.localFeatures.map((feature) => (
              <option key={feature.key} value={feature.key}>
                {feature.name} · {feature.key}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Provider feature">
          {providerFeatures.length ? (
            <select
              className="h-9 rounded-md border bg-white px-3 text-sm"
              disabled={Boolean(activeLink)}
              onChange={(event) => setProviderFeatureId(event.target.value)}
              value={providerFeatureId}
            >
              <option value="">Select provider feature</option>
              {providerFeatures.map((feature) => (
                <option key={feature.feature_uuid} value={feature.feature_uuid}>
                  {feature.display_title ?? feature.feature_uuid}
                </option>
              ))}
            </select>
          ) : (
            <Input
              disabled={Boolean(activeLink)}
              onChange={(event) => setProviderFeatureId(event.target.value)}
              placeholder="Provider feature UUID"
              value={providerFeatureId}
            />
          )}
        </Field>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {activeLink ? (
          <Button disabled={pending} onClick={() => run('Feature control loaded', loadControl)}>
            Manage linked feature
          </Button>
        ) : (
          <Button
            disabled={pending || !connectionId || !featureKey || !providerFeatureId}
            onClick={mapFeature}
          >
            Create reviewed link
          </Button>
        )}
      </div>

      {control ? (
        <div className="mt-8 grid gap-8">
          <div className="grid gap-4 rounded-lg border bg-zinc-50 p-4 md:grid-cols-4">
            <Fact label="Provider title" value={String(control.provider.feature.display_title ?? 'Untitled')} />
            <Fact label="Syndications" value={String(control.impact.syndications.length)} />
            <Fact label="Assignments" value={String(control.impact.assignments.length)} />
            <Fact
              label="Impacted cards"
              value={String(
                control.impact.assignments.reduce(
                  (total, assignment) => total + assignment.cardCount,
                  0
                )
              )}
            />
            {!control.impact.coverage.complete ? (
              <p className="flex gap-2 text-xs text-amber-800 md:col-span-4">
                <AlertTriangle className="size-4 shrink-0" />
                {control.impact.coverage.explanation}
              </p>
            ) : null}
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
            <div>
              <Label>Versioned desired state</Label>
              <textarea
                className="mt-2 min-h-96 w-full rounded-lg border bg-zinc-950 p-4 font-mono text-xs leading-5 text-zinc-100"
                disabled={pending}
                onChange={(event) => setDraftText(event.target.value)}
                value={draftText}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button disabled={pending} onClick={saveDraft}>
                  Save draft
                </Button>
                <Button
                  disabled={pending || !latestVersion}
                  onClick={publishPatch}
                  variant="outline"
                >
                  Publish scalar patch
                </Button>
              </div>
            </div>
            <div className="rounded-lg border p-4">
              <h3 className="font-medium">Explicit approval</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Approval pins the exact draft hash and asset identities.
              </p>
              <Input
                className="mt-4"
                maxLength={2_000}
                onChange={(event) => setApprovalReason(event.target.value)}
                placeholder="Approval reason"
                value={approvalReason}
              />
              <label className="mt-3 flex gap-2 text-sm text-zinc-700">
                <input
                  checked={approvalConfirmed}
                  onChange={(event) => setApprovalConfirmed(event.target.checked)}
                  type="checkbox"
                />
                I reviewed the complete immutable intent and downstream impact.
              </label>
              <Button
                className="mt-4"
                disabled={
                  pending
                  || !control.draft
                  || approvalReason.trim().length < 8
                  || !approvalConfirmed
                }
                onClick={approveDraft}
              >
                Approve current draft
              </Button>
              <div className="mt-5 border-t pt-4 text-xs text-zinc-600">
                <p>
                  Latest approved:{' '}
                  {latestVersion ? `v${latestVersion.version}` : 'none'}
                </p>
                <p className="mt-1">
                  Provider publication:{' '}
                  {control.publication
                    ? new Date(control.publication.publishedAt).toLocaleString()
                    : 'not reconciled'}
                </p>
              </div>
            </div>
          </div>

          <form className="rounded-lg border p-4" onSubmit={uploadAsset}>
            <div className="flex items-start gap-3">
              <ImageUp className="mt-0.5 size-5 text-teal-700" />
              <div>
                <h3 className="font-medium">Private feature assets</h3>
                <p className="mt-1 text-xs text-zinc-500">
                  Maximum 5 MB. PNG, JPEG, WebP, or single-frame GIF. Assets
                  remain private until scanned, approved, dispatched once, and
                  verified through provider read-back.
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-[240px_1fr_auto]">
              <select
                className="h-9 rounded-md border bg-white px-3 text-sm"
                onChange={(event) => setAssetPurpose(event.target.value)}
                value={assetPurpose}
              >
                <option value="display_icon">Display icon</option>
                <option value="secondary_display_icon">Secondary icon</option>
                <option value="feature_campaign_image">Campaign image</option>
                <option value="banner_image">Banner image</option>
              </select>
              <Input
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(event) => setAssetFile(event.target.files?.[0] ?? null)}
                type="file"
              />
              <Button disabled={pending || !assetFile} type="submit">
                Stage and scan
              </Button>
            </div>
            <div className="mt-4 divide-y rounded-lg border">
              {control.assets.map((asset) => (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
                  key={asset.assetId}
                >
                  <div>
                    <p className="font-medium">{asset.fileName}</p>
                    <p className="text-xs text-zinc-500">
                      {asset.purpose} · {asset.scanStatus} · {asset.status}
                    </p>
                  </div>
                  <Button
                    disabled={
                      pending
                      || !latestVersion
                      || !['ready', 'failed'].includes(asset.status)
                    }
                    onClick={() => publishAsset(asset.assetId)}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Publish approved asset
                  </Button>
                </div>
              ))}
              {!control.assets.length ? (
                <p className="p-3 text-sm text-zinc-500">No staged assets.</p>
              ) : null}
            </div>
          </form>

          <div className="rounded-lg border p-4">
            <h3 className="font-medium">Approved banner removals</h3>
            <p className="mt-1 text-xs text-zinc-500">
              Add an existing provider banner UUID to
              {' '}<code>assets.bannerImageRemovalIds</code>, save, and approve
              the version before removal becomes available.
            </p>
            <div className="mt-4 divide-y rounded-lg border">
              {control.provider.bannerImages.map((banner) => {
                const approved = Boolean(
                  latestVersion?.document.assets?.bannerImageRemovalIds?.includes(
                    banner.uuid
                  )
                );
                return (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
                    key={banner.uuid}
                  >
                    <div>
                      <p className="font-medium">{banner.uuid}</p>
                      <p className="max-w-xl truncate text-xs text-zinc-500">
                        {banner.url}
                      </p>
                    </div>
                    <Button
                      disabled={pending || !approved}
                      onClick={() => removeBanner(banner.uuid)}
                      size="sm"
                      variant="outline"
                    >
                      {approved ? 'Remove approved banner' : 'Approval required'}
                    </Button>
                  </div>
                );
              })}
              {!control.provider.bannerImages.length ? (
                <p className="p-3 text-sm text-zinc-500">
                  No provider banners are currently published.
                </p>
              ) : null}
            </div>
          </div>

          <div className="rounded-lg border p-4">
            <h3 className="font-medium">Approved syndication changes</h3>
            <p className="mt-1 text-xs text-zinc-500">
              Status updates and removals can execute. Assignment-mode changes
              remain blocked by D11.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(latestVersion?.document.syndicationIntents ?? []).map((intent) => (
                <Button
                  disabled={pending}
                  key={intent.syndicationId}
                  onClick={() => runSyndication(intent.syndicationId)}
                  size="sm"
                  variant="outline"
                >
                  {intent.action} {intent.syndicationId.slice(0, 8)}
                </Button>
              ))}
              {!latestVersion?.document.syndicationIntents?.length ? (
                <p className="text-sm text-zinc-500">
                  No approved syndication changes.
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {Object.entries(control.gates).map(([key, gate]) => (
              <div
                className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
                key={key}
              >
                <p className="font-medium">{key.replaceAll(/([A-Z])/g, ' $1')}</p>
                <p className="mt-1 text-xs text-amber-800">{gate.decision}</p>
              </div>
            ))}
          </div>

          <div className="rounded-lg border">
            <div className="border-b px-4 py-3">
              <h3 className="font-medium">Command history</h3>
            </div>
            <div className="divide-y">
              {control.commands.map((command) => (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                  key={command.commandId}
                >
                  <div>
                    <p className="font-medium">{command.commandKind}</p>
                    <p className="text-xs text-zinc-500">
                      {new Date(command.createdAt).toLocaleString()} · dispatches{' '}
                      {command.dispatchCount}
                    </p>
                  </div>
                  <span className="flex items-center gap-1 text-xs">
                    {command.reconciliationStatus === 'matched' ? (
                      <CheckCircle2 className="size-4 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="size-4 text-amber-600" />
                    )}
                    {command.status} / {command.reconciliationStatus}
                  </span>
                  {['divergent', 'manual_required'].includes(
                    command.reconciliationStatus
                  ) || command.status === 'ambiguous' ? (
                    <Button
                      onClick={() =>
                        setReconciliationCommandId(command.commandId)
                      }
                      size="sm"
                      variant="outline"
                    >
                      Reconcile
                    </Button>
                  ) : null}
                </div>
              ))}
              {!control.commands.length ? (
                <p className="p-4 text-sm text-zinc-500">No commands yet.</p>
              ) : null}
            </div>
          </div>

          {reconciliationCommandId ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
              <h3 className="font-medium text-amber-950">
                Evidence-backed manual reconciliation
              </h3>
              <p className="mt-1 text-xs text-amber-800">
                This records authoritative operator evidence and never calls
                the provider. Matched assets require a verified HTTPS URL;
                matched banner publication also requires its provider UUID.
              </p>
              <p className="mt-3 font-mono text-xs text-amber-950">
                {reconciliationCommandId}
              </p>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <select
                  className="h-9 rounded-md border bg-white px-3 text-sm"
                  onChange={(event) =>
                    setReconciliationOutcome(
                      event.target.value as 'matched' | 'divergent'
                    )
                  }
                  value={reconciliationOutcome}
                >
                  <option value="matched">Matched</option>
                  <option value="divergent">Divergent</option>
                </select>
                <Input
                  maxLength={240}
                  onChange={(event) =>
                    setReconciliationEvidence(event.target.value)
                  }
                  placeholder="External evidence reference"
                  value={reconciliationEvidence}
                />
                <Input
                  maxLength={1000}
                  onChange={(event) =>
                    setReconciliationReason(event.target.value)
                  }
                  placeholder="Reason and verification summary"
                  value={reconciliationReason}
                />
                <Input
                  onChange={(event) =>
                    setReconciliationProviderUrl(event.target.value)
                  }
                  placeholder="Verified provider URL (assets only)"
                  type="url"
                  value={reconciliationProviderUrl}
                />
                <Input
                  onChange={(event) =>
                    setReconciliationProviderResourceId(event.target.value)
                  }
                  placeholder="Provider banner UUID (banner publication only)"
                  value={reconciliationProviderResourceId}
                />
              </div>
              <div className="mt-4 flex gap-2">
                <Button
                  disabled={
                    pending
                    || reconciliationEvidence.trim().length < 3
                    || reconciliationReason.trim().length < 8
                  }
                  onClick={reconcileCommand}
                >
                  Record reconciliation
                </Button>
                <Button
                  disabled={pending}
                  onClick={() => setReconciliationCommandId('')}
                  variant="outline"
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function controlUrl(connectionId: string, featureKey: string) {
  return `/api/v1/platform/mcards/connections/${connectionId}/admin-features/${encodeURIComponent(featureKey)}`;
}

function initialDocument(control: FeatureControl) {
  const patch: Record<string, unknown> = {};
  const provider = control.provider.feature;
  for (const key of [
    'display_title',
    'display_subtitle',
    'display_description',
    'sort_order',
    'unrestricted',
    'display_icon_bg_color',
    'display_activation_toggle_title',
    'info_page_url',
    'external_api_url',
    'redirect_url',
    'url',
    'webkit_url',
    'include_fm_token',
    'sso_aud',
    'free_money_enabled',
  ]) {
    if (provider[key] !== null && provider[key] !== undefined) {
      patch[key] = provider[key];
    }
  }
  return {
    patch,
    assets: { bannerImageAssetIds: [], bannerImageRemovalIds: [] },
    syndicationIntents: [],
  };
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

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 font-medium text-zinc-950">{value}</p>
    </div>
  );
}
