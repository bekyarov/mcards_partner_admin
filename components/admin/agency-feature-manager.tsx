'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, History, Lock, Save, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type {
  AgencyFeaturePoliciesModel,
  DistributorAppMarketplaceModel,
} from '@/modules/program-config';

type ProviderFeatureState = {
  assigned: boolean;
  bundled: boolean;
  featureKey: string;
};

export function AgencyFeatureManager({
  initialPolicy,
  marketplace,
  provider,
}: {
  initialPolicy: AgencyFeaturePoliciesModel;
  marketplace: DistributorAppMarketplaceModel;
  provider: {
    error: string | null;
    mappedCardCount: number;
    features: ProviderFeatureState[];
  };
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialPolicy.items);
  const [persistedAllowedKeys, setPersistedAllowedKeys] = useState(
    initialPolicy.items.filter(({ allowed }) => allowed).map(({ key }) => key)
  );
  const [reason, setReason] = useState('Agency feature policy update');
  const [transferBehavior, setTransferBehavior] = useState<
    AgencyFeaturePoliciesModel['items'][number]['transferBehavior']
  >(initialPolicy.items[0]?.transferBehavior ?? 'revoke');
  const [pendingRevocations, setPendingRevocations] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const marketplaceByKey = useMemo(
    () => new Map(marketplace.apps.map((app) => [app.key, app])),
    [marketplace.apps]
  );
  const providerByKey = useMemo(
    () => new Map(provider.features.map((feature) => [feature.featureKey, feature])),
    [provider.features]
  );

  function toggle(key: string, allowed: boolean) {
    setPendingRevocations(null);
    setItems((current) =>
      current.map((item) =>
        item.key === key && !item.required && item.availability === 'available'
          ? { ...item, allowed }
          : item
      )
    );
  }

  function requestSave() {
    const nextAllowed = new Set(
      items.filter(({ allowed }) => allowed).map(({ key }) => key)
    );
    const revoked = persistedAllowedKeys
      .filter((key) => !nextAllowed.has(key))
      .sort();
    if (revoked.length > 0) {
      setPendingRevocations(revoked);
      return;
    }
    void save([]);
  }

  async function save(confirmedRevokedFeatureKeys: string[]) {
    setSaving(true);
    const response = await fetch(
      `/api/v1/organizations/${initialPolicy.partnerOrganizationId}/distributors/${initialPolicy.distributorOrganizationId}/features`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          allowedFeatureKeys: items.filter(({ allowed }) => allowed).map(({ key }) => key),
          surfaces: ['operational_module', 'cardholder_app'],
          transferBehavior,
          reason,
          confirmedRevokedFeatureKeys,
          expectedRevisions: Object.fromEntries(
            items.map(({ key, revision }) => [key, revision])
          ),
        }),
      }
    );
    setSaving(false);
    if (!response.ok) {
      toast.error(response.status === 409
        ? 'The feature policy changed. Refresh before trying again.'
        : 'The Agency feature policy could not be saved.');
      return;
    }
    const result = (await response.json()) as {
      revisions: Record<string, number>;
      changedFeatureKeys: string[];
    };
    setItems((current) => current.map((item) => ({
      ...item,
      revision: result.revisions[item.key] ?? item.revision,
    })));
    setPersistedAllowedKeys(
      items.filter(({ allowed }) => allowed).map(({ key }) => key)
    );
    setPendingRevocations(null);
    router.refresh();
    toast.success(
      result.changedFeatureKeys.length > 0
        ? 'Feature ceiling updated; downstream reconciliation queued'
        : 'Feature ceiling is already current'
    );
  }

  const modules = items.filter(({ surface }) => surface === 'operational_module');
  const apps = items.filter(({ surface }) => surface === 'cardholder_app');
  return (
    <div className="space-y-6">
      <section className="rounded-lg border bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">Agency feature ceiling</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-500">
              Allowed features become the Distributor&apos;s maximum choice set. Revoking an app removes its entitlement and prevents future publication.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            <Metric label="Allowed" value={items.filter(({ allowed }) => allowed).length} />
            <Metric label="Pre-installed" value={marketplace.summary.preinstalled} />
            <Metric label="Mapped cards" value={provider.mappedCardCount} />
          </div>
        </div>
        {provider.error ? (
          <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">{provider.error}</p>
        ) : null}
        <div className="mt-5 grid gap-2">
          <Label htmlFor="agency-feature-reason">Audit reason</Label>
          <Input id="agency-feature-reason" maxLength={2000} minLength={3} onChange={(event) => setReason(event.target.value)} value={reason} />
        </div>
        <div className="mt-4 grid max-w-md gap-2">
          <Label htmlFor="agency-feature-transfer">Governance transfer treatment</Label>
          <select
            className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-sm"
            id="agency-feature-transfer"
            onChange={(event) => setTransferBehavior(event.target.value as typeof transferBehavior)}
            value={transferBehavior}
          >
            <option value="revoke">Revoke on transfer</option>
            <option value="retain">Retain current policy</option>
            <option value="inherit_from_target">Inherit from target Agency</option>
            <option value="requires_review">Require transfer review</option>
          </select>
        </div>
        <Button className="mt-4" disabled={saving || reason.trim().length < 3} onClick={requestSave}>
          <Save /> {saving ? 'Saving…' : 'Save feature ceiling'}
        </Button>
      </section>

      {pendingRevocations ? (
        <section aria-labelledby="revocation-impact-title" className="rounded-lg border border-amber-300 bg-amber-50 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-700" />
            <div>
              <h2 className="font-semibold text-amber-950" id="revocation-impact-title">Confirm downstream removal impact</h2>
              <p className="mt-1 text-sm leading-6 text-amber-900">
                These apps become unavailable immediately. Every mapped card is cleaned first, then any Marketer assignment removal is queued for Platform approval. Provider evidence and policy history are retained.
              </p>
              <ul className="mt-3 space-y-2 text-sm text-amber-950">
                {pendingRevocations.map((key) => {
                  const item = items.find((candidate) => candidate.key === key)!;
                  const app = marketplaceByKey.get(key);
                  const providerState = providerByKey.get(key);
                  return (
                    <li className="rounded-md bg-white/70 px-3 py-2" key={key}>
                      <span className="font-medium">{item.name}</span>
                      <span className="ml-2 text-amber-800">
                        Distributor: {app?.state ?? 'not configured'} · mCards: {providerState?.assigned ? providerState.bundled ? 'pre-installed' : 'available' : 'not assigned'}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 flex gap-2">
                <Button disabled={saving} onClick={() => void save(pendingRevocations)}>
                  Confirm and queue cleanup
                </Button>
                <Button disabled={saving} onClick={() => setPendingRevocations(null)} variant="outline">
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <FeatureSection items={modules} onToggle={toggle} title="Operational modules" />
      <FeatureSection
        items={apps}
        marketplaceByKey={marketplaceByKey}
        onToggle={toggle}
        providerByKey={providerByKey}
        title="Cardholder apps"
      />

      <section className="rounded-lg border bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <History className="size-4 text-zinc-500" />
          <h2 className="font-semibold">Policy history</h2>
        </div>
        {initialPolicy.history.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">No policy changes have been recorded.</p>
        ) : (
          <div className="mt-4 divide-y">
            {initialPolicy.history.map((entry) => (
              <div className="grid gap-1 py-3 text-sm md:grid-cols-[1fr_auto]" key={entry.id}>
                <div>
                  <p><span className="font-medium">{entry.featureName}</span> was {entry.allowed ? 'allowed' : 'revoked'} at revision {entry.revision}.</p>
                  <p className="mt-1 text-xs text-zinc-500">{entry.reason} · Transfer: {entry.transferBehavior.replaceAll('_', ' ')}</p>
                </div>
                <time className="text-xs text-zinc-500" dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function FeatureSection({
  items,
  marketplaceByKey,
  onToggle,
  providerByKey,
  title,
}: {
  items: AgencyFeaturePoliciesModel['items'];
  marketplaceByKey?: Map<string, DistributorAppMarketplaceModel['apps'][number]>;
  onToggle: (key: string, allowed: boolean) => void;
  providerByKey?: Map<string, ProviderFeatureState>;
  title: string;
}) {
  return (
    <section className="rounded-lg border bg-white p-5 shadow-sm">
      <h2 className="font-semibold">{title}</h2>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {items.map((item) => {
          const app = marketplaceByKey?.get(item.key);
          const provider = providerByKey?.get(item.key);
          const locked = item.required || item.availability === 'restricted';
          return (
            <div className={`rounded-lg border p-4 ${item.allowed ? 'border-zinc-400 bg-zinc-50' : ''}`} key={item.key}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{item.name}</p>
                  <p className="mt-1 text-xs leading-5 text-zinc-500">{item.description}</p>
                </div>
                {locked ? <Lock className="size-4 shrink-0 text-zinc-400" /> : (
                  <input aria-label={`Allow ${item.name}`} checked={item.allowed} onChange={(event) => onToggle(item.key, event.target.checked)} type="checkbox" />
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                <Status icon={item.allowed ? CheckCircle2 : ShieldCheck} label={item.required ? 'Required' : item.allowed ? 'Agency allowed' : 'Not allowed'} />
                {app ? <Status label={`Distributor: ${app.state}`} /> : null}
                {provider ? <Status label={`mCards: ${provider.assigned ? provider.bundled ? 'pre-installed' : 'available' : 'not assigned'}`} /> : null}
                <Status label={`Reconciliation: ${item.providerReconciliationStatus.replaceAll('_', ' ')}`} />
                <Status label={`Policy r${item.revision}`} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-md bg-zinc-50 px-3 py-2"><p className="font-semibold">{value}</p><p className="text-[11px] text-zinc-500">{label}</p></div>;
}

function Status({ icon: Icon, label }: { icon?: typeof CheckCircle2; label: string }) {
  return <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-1 text-zinc-600 ring-1 ring-zinc-200">{Icon ? <Icon className="size-3" /> : null}{label}</span>;
}
