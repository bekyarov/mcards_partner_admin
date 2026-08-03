'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpDown, ImageUp, RefreshCw, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

type Asset = {
  assetId: string;
  purpose: 'mcash_icon' | 'splash_screen';
  fileName: string;
  contentType: string;
  byteSize: number;
  scanStatus: string;
  status: string;
  providerUrl: string | null;
};

type FeatureModel = {
  desiredModules: Array<{
    key: string;
    installState: 'available' | 'preinstalled';
    order: number;
  }>;
  catalog: Array<{
    featureKey: string | null;
    providerFeatureId: string;
    title: string;
    supported: boolean;
    entitled: boolean;
    desiredState: 'hidden' | 'available' | 'preinstalled';
    desiredEnabled: boolean | null;
    desiredOrder: number | null;
    assigned: boolean;
    bundled: boolean;
    sortOrder: number | null;
  }>;
};

export function MensaProviderControls({
  assets,
  assetPurposes = ['mcash_icon', 'splash_screen'],
  canPublish,
  canWrite,
  featureError,
  features,
  mode,
  organizationId,
  showStylingAction = true,
}: {
  assets?: Asset[];
  assetPurposes?: readonly ('mcash_icon' | 'splash_screen')[];
  canPublish: boolean;
  canWrite: boolean;
  featureError?: string | null;
  features?: FeatureModel | null;
  mode: 'styling' | 'features';
  organizationId: string;
  showStylingAction?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function applyStyling() {
    await command(
      'styling',
      `/api/v1/distributors/${organizationId}/configuration/provider/styling`,
      {}
    );
  }

  async function uploadAsset(form: FormData) {
    setBusy('upload');
    const response = await fetch(
      `/api/v1/distributors/${organizationId}/configuration/assets`,
      {
        method: 'POST',
        headers: { 'X-Request-ID': crypto.randomUUID() },
        body: form,
      }
    );
    setBusy(null);
    if (!response.ok) {
      toast.error(await errorMessage(response, 'Asset could not be staged.'));
      return;
    }
    const result = await response.json() as { assetId: string; status: string };
    toast.success(
      `Asset ${result.assetId.slice(0, 8)} is ${result.status}. Add this asset ID to the approved configuration before publication.`
    );
    router.refresh();
  }

  async function publishAsset(assetId: string) {
    await command(
      `asset:${assetId}`,
      `/api/v1/distributors/${organizationId}/configuration/assets/${assetId}/publish`,
      {}
    );
  }

  async function applyFeature(feature: FeatureModel['catalog'][number]) {
    if (!feature.featureKey) return;
    let body:
      | { action: 'add'; featureKey: string; bundled: boolean }
      | { action: 'set_bundle'; featureKey: string; bundled: boolean }
      | { action: 'remove'; featureKey: string };
    if (feature.desiredState === 'hidden') {
      body = { action: 'remove', featureKey: feature.featureKey };
    } else if (!feature.assigned) {
      body = {
        action: 'add',
        featureKey: feature.featureKey,
        bundled: feature.desiredState === 'preinstalled',
      };
    } else {
      body = {
        action: 'set_bundle',
        featureKey: feature.featureKey,
        bundled: feature.desiredState === 'preinstalled',
      };
    }
    await command(
      `feature:${feature.featureKey}`,
      `/api/v1/distributors/${organizationId}/configuration/provider/features`,
      body
    );
  }

  async function applyOrder() {
    const featureKeys = (features?.desiredModules ?? [])
      .filter(({ installState }) => installState === 'preinstalled')
      .sort((left, right) => left.order - right.order)
      .map(({ key }) => key);
    await command(
      'feature-order',
      `/api/v1/distributors/${organizationId}/configuration/provider/features`,
      { action: 'reorder', featureKeys }
    );
  }

  async function command(key: string, url: string, body: unknown) {
    setBusy(key);
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
        'X-Request-ID': crypto.randomUUID(),
      },
      body: JSON.stringify(body),
    });
    setBusy(null);
    if (!response.ok) {
      toast.error(await errorMessage(response, 'Provider command failed.'));
      return;
    }
    const result = await response.json() as {
      status: string;
      reconciliationStatus: string;
    };
    toast.success(
      `Provider command ${result.status}; reconciliation ${result.reconciliationStatus}.`
    );
    router.refresh();
  }

  if (mode === 'features') {
    return (
      <section className="rounded-xl border border-zinc-200 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b p-5">
          <div>
            <h2 className="font-semibold text-zinc-950">Provider feature bundle</h2>
            <p className="mt-1 max-w-3xl text-sm text-zinc-600">
              Commands use local feature keys and the approved app composition.
              Provider feature and bundle UUIDs are resolved only on the server.
            </p>
          </div>
          {canPublish && features ? (
            <Button
              disabled={busy !== null}
              onClick={applyOrder}
              type="button"
              variant="outline"
            >
              <ArrowUpDown className="size-4" />
              Apply published order
            </Button>
          ) : null}
        </div>
        {featureError ? (
          <p className="p-5 text-sm text-amber-700">{featureError}</p>
        ) : (
          <div className="divide-y">
            {features?.catalog.map((feature) => {
              const inSync =
                feature.desiredEnabled === null
                  ? !feature.assigned
                  : feature.assigned
                    ? feature.bundled === feature.desiredEnabled
                    : !feature.desiredEnabled;
              return (
                <div
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                  key={feature.providerFeatureId}
                >
                  <div>
                    <p className="font-medium">{feature.title}</p>
                    <p className="text-xs text-zinc-500">
                      {feature.featureKey ?? 'No approved local mapping'} ·{' '}
                      {feature.entitled ? 'entitled' : 'not entitled'} ·{' '}
                      {feature.assigned
                        ? feature.bundled ? 'bundled' : 'assigned inactive'
                        : 'unassigned'}
                    </p>
                  </div>
                  {canPublish && feature.supported && feature.entitled ? (
                    <Button
                      disabled={busy !== null || inSync}
                      onClick={() => applyFeature(feature)}
                      type="button"
                      variant="outline"
                    >
                      <RefreshCw className="size-4" />
                      {inSync ? 'In sync' : 'Apply published state'}
                    </Button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b p-5">
        <div>
          <h2 className="font-semibold text-zinc-950">Provider presentation</h2>
          <p className="mt-1 max-w-3xl text-sm text-zinc-600">
            {showStylingAction
              ? 'Publish the approved title and gradients, or stage a private scanned icon/splash asset and reference its ID in the configuration first.'
              : 'Stage and scan private provider assets, then reference their IDs in an approved configuration before publication.'}
          </p>
        </div>
        {canPublish && showStylingAction ? (
          <Button
            disabled={busy !== null}
            onClick={applyStyling}
            type="button"
          >
            <Send className="size-4" />
            Apply text styling
          </Button>
        ) : null}
      </div>
      {canWrite ? (
        <form
          className="flex flex-wrap items-end gap-3 border-b p-4"
          onSubmit={(event) => {
            event.preventDefault();
            uploadAsset(new FormData(event.currentTarget));
          }}
        >
          <label className="grid gap-1 text-sm">
            Purpose
            <select
              className="rounded-md border px-3 py-2"
              name="purpose"
              required
            >
              {assetPurposes.includes('mcash_icon') ? (
                <option value="mcash_icon">mCash icon</option>
              ) : null}
              {assetPurposes.includes('splash_screen') ? (
                <option value="splash_screen">
                  Splash screen (1500×3248)
                </option>
              ) : null}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Private image
            <input
              accept="image/png,image/jpeg,image/webp"
              className="max-w-72 text-sm"
              name="file"
              required
              type="file"
            />
          </label>
          <Button disabled={busy !== null} type="submit" variant="outline">
            <ImageUp className="size-4" />
            {busy === 'upload' ? 'Scanning…' : 'Stage & scan'}
          </Button>
        </form>
      ) : null}
      <div className="divide-y">
        {assets?.map((asset) => (
          <div
            className="flex flex-wrap items-center justify-between gap-3 p-4"
            key={asset.assetId}
          >
            <div>
              <p className="font-medium">{asset.fileName}</p>
              <p className="text-xs text-zinc-500">
                {asset.purpose.replace('_', ' ')} · {asset.scanStatus} ·{' '}
                {asset.status} · <code>{asset.assetId}</code>
              </p>
            </div>
            {canPublish
            && asset.scanStatus === 'clean'
            && ['ready', 'failed'].includes(asset.status) ? (
              <Button
                disabled={busy !== null}
                onClick={() => publishAsset(asset.assetId)}
                type="button"
                variant="outline"
              >
                Publish referenced asset
              </Button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

async function errorMessage(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as {
    error?: { code?: string; message?: string };
  } | null;
  return body?.error?.message
    ? `${body.error.message}${body.error.code ? ` (${body.error.code})` : ''}`
    : fallback;
}
