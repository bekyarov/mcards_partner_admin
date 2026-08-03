'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Lock,
  Save,
  Send,
  Smartphone,
  Store,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type {
  DistributorAppMarketplaceModel,
  MarketplaceAppState,
} from '@/modules/program-config';

type App = DistributorAppMarketplaceModel['apps'][number];

const stateLabel: Record<MarketplaceAppState, string> = {
  locked: 'Not included by Agency',
  hidden: 'Hidden',
  available: 'Available',
  preinstalled: 'Pre-installed',
};

export function AppMarketplaceEditor({
  initialModel,
  provider,
}: {
  initialModel: DistributorAppMarketplaceModel;
  provider?: {
    mappedCardCount: number;
    error: string | null;
  };
}) {
  const router = useRouter();
  const [apps, setApps] = useState(initialModel.apps);
  const [homeTitle, setHomeTitle] = useState(
    initialModel.configuration.homeTitle
  );
  const [revision, setRevision] = useState(
    initialModel.configuration.revision
  );
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const [previewMode, setPreviewMode] = useState<'default' | 'store'>('default');
  const sorted = useMemo(
    () =>
      [...apps].sort(
        (left, right) =>
          (left.order ?? Number.MAX_SAFE_INTEGER) -
            (right.order ?? Number.MAX_SAFE_INTEGER) ||
          left.name.localeCompare(right.name)
      ),
    [apps]
  );
  const preinstalled = sorted.filter(({ state }) => state === 'preinstalled');
  const available = sorted.filter(({ state }) => state === 'available');
  const hidden = sorted.filter(({ state }) => state === 'hidden');
  const locked = sorted.filter(({ state }) => state === 'locked');

  function setState(key: string, state: MarketplaceAppState) {
    setApps((current) => {
      const nextOrder = Math.max(-1, ...current.map(({ order }) => order ?? -1)) + 1;
      return current.map((app) =>
        app.key === key
          ? {
              ...app,
              state,
              order: state === 'hidden' || state === 'locked'
                ? null
                : app.order ?? nextOrder,
            }
          : app
      );
    });
  }

  function move(key: string, direction: -1 | 1) {
    setApps((current) => {
      const ordered = current
        .filter(({ state }) => state === 'preinstalled')
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const index = ordered.findIndex((app) => app.key === key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= ordered.length) return current;
      const left = ordered[index]!;
      const right = ordered[target]!;
      return current.map((app) =>
        app.key === left.key
          ? { ...app, order: right.order }
          : app.key === right.key
            ? { ...app, order: left.order }
            : app
      );
    });
  }

  function payload() {
    const modules = apps
      .filter(
        (app): app is App & { state: 'available' | 'preinstalled' } =>
          app.state === 'available' || app.state === 'preinstalled'
      )
      .sort(
        (left, right) =>
          (left.order ?? Number.MAX_SAFE_INTEGER) -
            (right.order ?? Number.MAX_SAFE_INTEGER) ||
          left.key.localeCompare(right.key)
      )
      .map(({ key, state }, order) => ({
        key,
        installState: state,
        order,
      }));
    return { expectedRevision: revision, homeTitle, modules };
  }

  async function save(showToast = true) {
    setBusy('save');
    const response = await fetch(
      `/api/v1/distributors/${initialModel.distributorOrganizationId}/features`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify(payload()),
      }
    );
    setBusy(null);
    if (!response.ok) {
      toast.error('The app marketplace draft could not be saved.');
      return null;
    }
    const result = (await response.json()) as { revision: number };
    setRevision(result.revision);
    if (showToast) toast.success('App marketplace draft saved');
    return result;
  }

  async function publish() {
    const saved = await save(false);
    if (!saved) return;
    setBusy('publish');
    const submit = await fetch(
      `/api/v1/distributors/${initialModel.distributorOrganizationId}/configuration/app_composition/submit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({ expectedRevision: saved.revision }),
      }
    );
    if (!submit.ok) {
      setBusy(null);
      toast.error('The app marketplace could not be submitted.');
      return;
    }
    const submission = (await submit.json()) as {
      versionId: string;
      moderationStatus: string;
    };
    if (submission.moderationStatus !== 'approved') {
      setBusy(null);
      toast.success('Submitted for Agency review');
      router.refresh();
      return;
    }
    const publication = await fetch(
      `/api/v1/distributors/${initialModel.distributorOrganizationId}/configuration/app_composition/publish`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          versionId: submission.versionId,
          reason: 'Distributor app marketplace publication',
        }),
      }
    );
    if (!publication.ok) {
      setBusy(null);
      toast.error('The approved app marketplace could not be published.');
      return;
    }
    const reconcile = await fetch(
      `/api/v1/distributors/${initialModel.distributorOrganizationId}/features/reconcile`,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': crypto.randomUUID(),
          'X-Request-ID': crypto.randomUUID(),
        },
      }
    );
    setBusy(null);
    if (reconcile.ok) {
      toast.success('Published and synchronized to mCards');
    } else {
      toast.warning('Published locally; mCards synchronization is pending');
    }
    router.refresh();
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
      <aside className="xl:sticky xl:top-6 xl:self-start">
        <div className="rounded-[2.4rem] border-[10px] border-zinc-900 bg-white p-4 shadow-xl">
          <div className="mx-auto mb-5 h-1.5 w-20 rounded-full bg-zinc-800" />
          <div className="rounded-2xl bg-zinc-950 p-5 text-white">
            <Smartphone className="size-5" />
            <p className="mt-4 text-lg font-semibold">{homeTitle}</p>
            <p className="mt-1 text-xs text-zinc-400">Cardholder experience</p>
          </div>
          <div className="mt-4 flex rounded-lg bg-zinc-100 p-1 text-xs">
            {(['default', 'store'] as const).map((mode) => (
              <button
                aria-pressed={previewMode === mode}
                className={`flex-1 rounded-md px-2 py-2 font-medium ${
                  previewMode === mode ? 'bg-white shadow-sm' : 'text-zinc-500'
                }`}
                key={mode}
                onClick={() => setPreviewMode(mode)}
                type="button"
              >
                {mode === 'default' ? 'Default apps' : 'App Store'}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {(previewMode === 'default' ? preinstalled : available).map((app) => (
              <div className="text-center" key={app.key}>
                <span
                  className="mx-auto grid size-12 place-items-center rounded-xl text-white"
                  style={{
                    backgroundColor:
                      app.presentation.fallbackColor ?? '#18181b',
                  }}
                >
                  {previewMode === 'default' ? <Check /> : <Store />}
                </span>
                <span className="mt-1 block truncate text-[11px]">{app.name}</span>
              </div>
            ))}
          </div>
        </div>
      </aside>

      <section className="space-y-6">
        <div className="rounded-lg border bg-white p-5 shadow-sm">
          <div className="grid gap-2">
            <Label htmlFor="marketplace-home-title">App home title</Label>
            <Input
              disabled={!initialModel.permissions.canWrite}
              id="marketplace-home-title"
              maxLength={120}
              onChange={(event) => setHomeTitle(event.target.value)}
              value={homeTitle}
            />
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Summary label="Agency allowed" value={apps.filter((app) => app.agencyAllowed).length} />
            <Summary label="Pre-installed" value={preinstalled.length} />
            <Summary label="Mapped cards" value={provider?.mappedCardCount ?? 0} />
          </div>
          {provider?.error ? (
            <p className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-800">
              {provider.error}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              disabled={!initialModel.permissions.canWrite || busy !== null}
              onClick={() => void save()}
              variant="outline"
            >
              <Save /> {busy === 'save' ? 'Saving…' : 'Save draft'}
            </Button>
            <Button
              disabled={!initialModel.permissions.canPublish || busy !== null}
              onClick={() => void publish()}
            >
              <Send /> {busy === 'publish' ? 'Publishing…' : 'Publish & sync'}
            </Button>
          </div>
        </div>

        <AppSection
          apps={preinstalled}
          description="Shown by default in the cardholder app. Use the move controls to set the complete bundle order."
          move={move}
          setState={setState}
          title="Pre-installed apps"
        />
        <AppSection
          apps={available}
          description="Discoverable in the App Store and sent to mCards with bundled=false."
          setState={setState}
          title="Available in App Store"
        />
        <AppSection
          apps={hidden}
          description="Allowed by the Agency, but not offered to cardholders."
          setState={setState}
          title="Hidden allowed apps"
        />
        <AppSection
          apps={locked}
          description="These apps are outside the Agency feature ceiling."
          setState={setState}
          title="Not included by Agency"
        />
      </section>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-zinc-50 p-3">
      <p className="text-2xl font-semibold">{value}</p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );
}

function AppSection({
  apps,
  description,
  move,
  setState,
  title,
}: {
  apps: App[];
  description: string;
  move?: (key: string, direction: -1 | 1) => void;
  setState: (key: string, state: MarketplaceAppState) => void;
  title: string;
}) {
  return (
    <div className="rounded-lg border bg-white p-5 shadow-sm">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-500">{description}</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {apps.map((app) => (
          <div className="rounded-lg border p-4" key={app.key}>
            <div className="flex gap-3">
              <span
                className="grid size-10 shrink-0 place-items-center rounded-lg text-white"
                style={{ backgroundColor: app.presentation.fallbackColor ?? '#18181b' }}
              >
                {app.state === 'locked' ? <Lock className="size-4" /> : <Store className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{app.name}</p>
                  <span className="rounded-full bg-zinc-100 px-2 py-1 text-[11px] text-zinc-600">
                    {stateLabel[app.state]}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-5 text-zinc-500">{app.description}</p>
              </div>
            </div>
            {app.state !== 'locked' && !app.required ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {(['hidden', 'available', 'preinstalled'] as const).map((state) => (
                  <Button
                    aria-pressed={app.state === state}
                    key={state}
                    onClick={() => setState(app.key, state)}
                    size="sm"
                    variant={app.state === state ? 'default' : 'outline'}
                  >
                    {stateLabel[state]}
                  </Button>
                ))}
              </div>
            ) : null}
            {move ? (
              <div className="mt-3 flex gap-2">
                <Button aria-label={`Move ${app.name} up`} onClick={() => move(app.key, -1)} size="icon" variant="outline"><ArrowUp /></Button>
                <Button aria-label={`Move ${app.name} down`} onClick={() => move(app.key, 1)} size="icon" variant="outline"><ArrowDown /></Button>
              </div>
            ) : null}
          </div>
        ))}
        {apps.length === 0 ? <p className="text-sm text-zinc-500">No apps in this state.</p> : null}
      </div>
    </div>
  );
}
