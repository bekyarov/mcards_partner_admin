'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Loader2, RefreshCw, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type {
  DataBinding,
  DataBindingType,
  SiteDocument,
  SiteType,
} from '@/modules/sites/domain/site-document';
import {
  adminQueryFreshness,
  adminQueryKeys,
  privateQueryOptions,
} from '@/lib/client/admin-query';

type ContentItem = {
  id: string;
  name: string;
  entryType: string;
  currentVersion: {
    id: string;
    versionNumber: number;
    value: unknown;
  } | null;
};

type ContentEntryDetail = {
  id: string;
  name: string;
  currentVersionId: string;
  versions: Array<{
    id: string;
    versionNumber: number;
    value: unknown;
    usages: Array<{
      draftId: string | null;
      versionId: string | null;
      pageId: string | null;
      sectionId: string | null;
      fieldPath: string;
    }>;
  }>;
};

type BindingItem = {
  type: string;
  state: string;
  behavior: string;
  unavailableReason: string | null;
  sources: Array<{
    id: string;
    label: string;
    version: number;
  }>;
};

type GovernedPackageItem = {
  id: string;
  name: string;
  currentVersion: { id: string; versionNumber: number } | null;
  draft?: { revision: number; value: unknown };
};

type RouteClaimItem = {
  id: string;
  path: string;
  claimType: string;
  isPrimary: boolean;
};

type DomainItem = {
  id: string;
  hostname: string;
  status: string;
  verificationStatus: string;
  tlsStatus: string;
  isPrimary: boolean;
  dnsInstructions: Array<{
    type: string;
    name: string;
    value: string;
    purpose: string;
  }>;
};

export type SiteVersionItem = {
  id: string;
  versionNumber: number;
  sourceDraftRevision: number;
  contentHash: string;
  publishReason: string | null;
  rollbackOfVersionId: string | null;
  publishedAt: string;
  bundle: {
    pagesByPath: Record<string, unknown>;
    assetManifest: unknown[];
    bindingManifest: unknown[];
    rendererManifest: unknown[];
  };
};

function publishedVersionTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

async function json(responseInput: Response | Promise<Response>) {
  const response = await responseInput;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      body?.error?.message ?? body?.message ?? 'The request failed'
    );
  }
  return body;
}

function useSiteResource<T>(input: {
  organizationId: string;
  siteId: string;
  siteType: SiteType;
  resource: string;
  url: string;
  enabled?: boolean;
  initialData?: T;
}) {
  const query = useQuery(
    {
      ...privateQueryOptions<T>({
        queryKey: adminQueryKeys.siteResource(
          input.organizationId,
          input.siteType,
          input.siteId,
          input.resource
        ),
        url: input.url,
        staleTime: adminQueryFreshness.configuration,
        fallback: `Site ${input.resource} failed`,
        enabled: input.enabled,
      }),
      initialData: input.initialData,
    }
  );
  return {
    data: query.data,
    error: query.error,
    isFetching: query.isFetching,
    isPending: query.isPending,
    refresh: async () => {
      await query.refetch();
    },
  };
}

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-4xl rounded-xl border bg-white p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-600">{description}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function SiteMediaPanel({
  siteId,
  organizationId,
  siteType,
}: {
  siteId: string;
  organizationId: string;
  siteType: SiteType;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const resource = useSiteResource<{
    items: Array<Record<string, unknown>>;
  }>({
    organizationId,
    siteId,
    siteType,
    resource: 'assets',
    url: `/api/v1/sites/${siteId}/assets?organizationId=${organizationId}&siteType=${siteType}`,
  });
  const items = resource.data?.items ?? [];
  const load = resource.refresh;

  const upload = async (file: File) => {
    setBusy(true);
    setMessage('Preparing private upload…');
    try {
      const digest = await crypto.subtle.digest(
        'SHA-256',
        await file.arrayBuffer()
      );
      const checksum = [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
      const created = await json(
        await fetch(`/api/v1/sites/${siteId}/assets`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            organizationId,
            siteType,
            kind: 'image',
            fileName: file.name,
            mimeType: file.type,
            byteSize: file.size,
            checksum,
          }),
        })
      );
      const uploaded = await fetch(created.uploadGrant.signedUrl, {
        method: 'PUT',
        headers: { 'content-type': file.type },
        body: file,
      });
      if (!uploaded.ok) throw new Error('The private upload failed');
      setMessage('Scanning and generating safe derivatives…');
      await json(
        await fetch(
          `/api/v1/sites/${siteId}/assets/${created.asset.id}/process`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ organizationId, siteType }),
          }
        )
      );
      setMessage('Asset is ready to use');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Private media library"
      description="Uploads stay private until their identity, malware scan, metadata stripping, and immutable derivatives are complete."
    >
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
        Upload image
        <input
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
            event.target.value = '';
          }}
        />
      </label>
      {message || resource.error ? (
        <p className="mt-3 text-sm text-zinc-600">
          {message || resource.error?.message}
        </p>
      ) : null}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <article key={String(item.id)} className="rounded-lg border p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{String(item.kind)}</p>
                <p className="text-xs text-zinc-500">
                  {String(item.status)} · {String(item.scanStatus)}
                </p>
                <code className="mt-2 block text-[10px] text-zinc-500">
                  {String(item.id)}
                </code>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Delete asset"
                onClick={async () => {
                  try {
                    await json(
                      await fetch(
                        `/api/v1/sites/${siteId}/assets/${item.id}`,
                        {
                          method: 'DELETE',
                          headers: { 'content-type': 'application/json' },
                          body: JSON.stringify({ organizationId, siteType }),
                        }
                      )
                    );
                    await load();
                  } catch (error) {
                    setMessage(
                      error instanceof Error ? error.message : 'Delete failed'
                    );
                  }
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </article>
        ))}
      </div>
    </Panel>
  );
}

const contentDefaults = {
  contact_profile: {},
  social_links: [],
  benefit: [],
  testimonial: [],
  faq: [],
  media: {},
  legal_document: {},
  cta_destination: {},
  distributor_profile: {},
} as const;

export function SiteContentPanel({
  siteId,
  organizationId,
  siteType,
}: {
  siteId: string;
  organizationId: string;
  siteType: SiteType;
}) {
  const [name, setName] = useState('');
  const [entryType, setEntryType] =
    useState<keyof typeof contentDefaults>('contact_profile');
  const [value, setValue] = useState('{}');
  const [managed, setManaged] = useState<ContentEntryDetail | null>(null);
  const [nextValue, setNextValue] = useState('{}');
  const [message, setMessage] = useState('');
  const resource = useSiteResource<{ items: ContentItem[] }>({
    organizationId,
    siteId,
    siteType,
    resource: 'content',
    url: `/api/v1/sites/${siteId}/content?organizationId=${organizationId}&siteType=${siteType}`,
  });
  const items = resource.data?.items ?? [];
  const load = resource.refresh;

  return (
    <Panel
      title="Versioned content library"
      description="A new library version never changes a draft or public site until that exact version is explicitly adopted."
    >
      <div className="grid gap-3 md:grid-cols-[1fr_200px]">
        <Input
          aria-label="Content entry name"
          placeholder="Entry name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <select
          className="h-9 rounded-md border px-3 text-sm"
          value={entryType}
          onChange={(event) => {
            const type = event.target.value as keyof typeof contentDefaults;
            setEntryType(type);
            setValue(JSON.stringify(contentDefaults[type], null, 2));
          }}
        >
          {Object.keys(contentDefaults).map((type) => (
            <option key={type} value={type}>
              {type.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
      </div>
      <textarea
        aria-label="Content entry value"
        className="mt-3 min-h-40 w-full rounded-md border p-3 font-mono text-xs"
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <Button
        className="mt-3"
        onClick={async () => {
          try {
            await json(
              await fetch(`/api/v1/sites/${siteId}/content`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  organizationId,
                  siteType,
                  entryType,
                  name,
                  value: JSON.parse(value),
                }),
              })
            );
            setName('');
            setMessage('Content entry created');
            await load();
          } catch (error) {
            setMessage(
              error instanceof Error ? error.message : 'Content create failed'
            );
          }
        }}
      >
        Create entry
      </Button>
      {message || resource.error ? (
        <p className="mt-3 text-sm text-zinc-600">
          {message || resource.error?.message}
        </p>
      ) : null}
      <div className="mt-6 space-y-3">
        {items.map((item) => (
          <article key={item.id} className="rounded-lg border p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-zinc-500">
                  {item.entryType} · version {item.currentVersion?.versionNumber}
                </p>
              </div>
              <code className="text-[10px] text-zinc-500">
                {item.currentVersion?.id}
              </code>
            </div>
            <Button
              className="mt-3"
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  const detail = (await json(
                    fetch(
                      `/api/v1/sites/${siteId}/content/${item.id}?organizationId=${organizationId}&siteType=${siteType}`,
                      { cache: 'no-store' }
                    )
                  )) as ContentEntryDetail;
                  setManaged(detail);
                  setNextValue(
                    JSON.stringify(
                      detail.versions.find(
                        ({ id }) => id === detail.currentVersionId
                      )?.value ?? {},
                      null,
                      2
                    )
                  );
                } catch (error) {
                  setMessage(
                    error instanceof Error
                      ? error.message
                      : 'Content details failed'
                  );
                }
              }}
            >
              Manage versions and usage
            </Button>
          </article>
        ))}
      </div>
      {managed ? (
        <div className="mt-6 rounded-lg border border-blue-200 bg-blue-50/40 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-medium">{managed.name}</h3>
              <p className="text-xs text-zinc-500">
                Create a new immutable value. Existing draft and published
                references remain pinned until explicitly replaced.
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setManaged(null)}
            >
              Close
            </Button>
          </div>
          <textarea
            aria-label="Next immutable content version"
            className="mt-3 min-h-48 w-full rounded-md border bg-white p-3 font-mono text-xs"
            value={nextValue}
            onChange={(event) => setNextValue(event.target.value)}
          />
          <Button
            className="mt-3"
            onClick={async () => {
              try {
                const version = await json(
                  fetch(
                    `/api/v1/sites/${siteId}/content/${managed.id}/versions`,
                    {
                      method: 'POST',
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify({
                        organizationId,
                        siteType,
                        expectedCurrentVersionId:
                          managed.currentVersionId,
                        value: JSON.parse(nextValue),
                      }),
                    }
                  )
                );
                setMessage(
                  `Created immutable content version ${version.versionNumber}`
                );
                setManaged(null);
                await load();
              } catch (error) {
                setMessage(
                  error instanceof Error
                    ? error.message
                    : 'Content version failed'
                );
              }
            }}
          >
            Create next version
          </Button>
          <div className="mt-5 space-y-2">
            {managed.versions.map((version) => (
              <div
                key={version.id}
                className="rounded-md border bg-white p-3 text-xs"
              >
                <p className="font-medium">
                  Version {version.versionNumber}
                  {version.id === managed.currentVersionId
                    ? ' · latest'
                    : ''}
                </p>
                <p className="mt-1 text-zinc-500">
                  {version.usages.length} pinned draft/public usage
                  {version.usages.length === 1 ? '' : 's'}
                </p>
                <Button
                  className="mt-2"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      JSON.stringify({
                        mode: 'library',
                        entryVersionId: version.id,
                      })
                    );
                    setMessage(
                      `Pinned version ${version.versionNumber} reference copied for explicit adoption`
                    );
                  }}
                >
                  Copy pinned reference
                </Button>
                {version.usages.map((usage, index) => (
                  <code
                    key={`${usage.fieldPath}:${index}`}
                    className="mt-1 block break-all text-[10px]"
                  >
                    {usage.versionId ? 'public version' : 'draft'} ·{' '}
                    {usage.fieldPath}
                  </code>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Panel>
  );
}

export function SiteDataPanel({
  siteId,
  organizationId,
  siteType,
  targets,
  onBind,
}: {
  siteId: string;
  organizationId: string;
  siteType: SiteType;
  targets: Array<{
    sectionId: string;
    label: string;
    supportedBindings: readonly DataBindingType[];
    bindings: Record<string, DataBinding>;
  }>;
  onBind: (
    sectionId: string,
    bindingType: DataBindingType,
    sourceId: string,
    emptyState: 'hide_section' | 'show_message' | 'use_fallback'
  ) => void;
}) {
  const [message, setMessage] = useState('');
  const [emptyStates, setEmptyStates] = useState<
    Record<string, 'hide_section' | 'show_message' | 'use_fallback'>
  >({});
  const resource = useSiteResource<{ items: BindingItem[] }>({
    organizationId,
    siteId,
    siteType,
    resource: 'bindings',
    url: `/api/v1/sites/${siteId}/bindings?organizationId=${organizationId}&siteType=${siteType}`,
  });
  const items = resource.data?.items ?? [];
  return (
    <Panel
      title="Public-safe data bindings"
      description="Only immutable, tenant-scoped public projections are selectable. Unavailable owning-module ports fail closed."
    >
      {message || resource.error ? (
        <p className="text-sm text-red-700">
          {message || resource.error?.message}
        </p>
      ) : null}
      <div className="space-y-3">
        {items.map((item) => (
          <article key={item.type} className="rounded-lg border p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium">{item.type.replaceAll('_', ' ')}</p>
              <span className="rounded-full bg-zinc-100 px-2 py-1 text-xs">
                {item.state}
              </span>
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              {item.behavior} · empty/degraded behavior is chosen in the section
            </p>
            {item.unavailableReason ? (
              <p className="mt-2 text-sm text-amber-800">
                {item.unavailableReason}
              </p>
            ) : null}
            {item.sources?.map((source) => (
              <div key={source.id} className="mt-3 rounded bg-zinc-50 p-3 text-xs">
                {source.label} · v{source.version}
                <code className="mt-1 block text-[10px]">{source.id}</code>
                <label className="mt-3 block">
                  Empty/degraded behavior
                  <select
                    className="mt-1 h-8 w-full rounded border bg-white px-2"
                    value={emptyStates[item.type] ?? 'hide_section'}
                    onChange={(event) =>
                      setEmptyStates((current) => ({
                        ...current,
                        [item.type]: event.target.value as
                          | 'hide_section'
                          | 'show_message'
                          | 'use_fallback',
                      }))
                    }
                  >
                    <option value="hide_section">Hide section</option>
                    <option value="show_message">Show unavailable message</option>
                    <option value="use_fallback">Use editorial fallback</option>
                  </select>
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {targets
                    .filter(({ supportedBindings }) =>
                      supportedBindings.includes(
                        item.type as DataBindingType
                      )
                    )
                    .map((target) => (
                      <Button
                        key={target.sectionId}
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          onBind(
                            target.sectionId,
                            item.type as DataBindingType,
                            source.id,
                            emptyStates[item.type] ?? 'hide_section'
                          );
                          setMessage(
                            `Pinned ${source.label} to ${target.label}`
                          );
                        }}
                      >
                        {target.bindings[item.type]
                          ? 'Replace on '
                          : 'Bind to '}
                        {target.label}
                      </Button>
                    ))}
                </div>
              </div>
            ))}
          </article>
        ))}
      </div>
    </Panel>
  );
}

export function SiteGovernancePanel({
  siteId,
  organizationId,
  siteType,
  governingAgencyOrganizationId,
  draftRevision,
  fieldOwnership,
  onChanged,
}: {
  siteId: string;
  organizationId: string;
  siteType: SiteType;
  governingAgencyOrganizationId?: string | null;
  draftRevision: number;
  fieldOwnership: SiteDocument['fieldOwnership'];
  onChanged: () => Promise<void>;
}) {
  const agencyId =
    siteType === 'agency'
      ? organizationId
      : governingAgencyOrganizationId ?? null;
  const [name, setName] = useState('');
  const [document, setDocument] = useState(
    JSON.stringify(
      {
        schemaVersion: 1,
        fields: [
          {
            key: 'primary_brand_color',
            selector: { scope: 'theme', path: 'colors.primary' },
            ownership: 'overrideable',
            value: '#111827',
          },
        ],
      },
      null,
      2
    )
  );
  const [message, setMessage] = useState('');
  const [packageEdits, setPackageEdits] = useState<Record<string, string>>(
    {}
  );
  const [overrideValues, setOverrideValues] = useState<
    Record<string, string>
  >({});
  const packageQuery = new URLSearchParams({
    selectedOrganizationId: organizationId,
    actorSiteType: siteType,
    ownerAgencyOrganizationId: agencyId ?? organizationId,
  });
  const resource = useSiteResource<{ items: GovernedPackageItem[] }>({
    organizationId,
    siteId,
    siteType,
    resource: 'governed-packages',
    url: `/api/v1/governed-site-packages?${packageQuery}`,
    enabled: Boolean(agencyId),
  });
  const items = resource.data?.items ?? [];
  const load = resource.refresh;

  if (!agencyId) {
    return (
      <Panel
        title="Agency governance"
        description="No active governing Agency is available for this Distributor."
      >
        <p className="text-sm text-amber-800">
          Package adoption is unavailable until governance is active.
        </p>
      </Panel>
    );
  }

  return (
    <Panel
      title="Agency governance"
      description={
        siteType === 'agency'
          ? 'Publish immutable field packages that Distributors may inherit, explicitly override, or receive as locked.'
          : 'Adopt an exact published Agency package version. Later package publications never change this draft automatically.'
      }
    >
      {siteType === 'agency' ? (
        <div className="rounded-lg border p-4">
          <Input
            placeholder="Package name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <textarea
            className="mt-3 min-h-56 w-full rounded-md border p-3 font-mono text-xs"
            value={document}
            onChange={(event) => setDocument(event.target.value)}
          />
          <Button
            className="mt-3"
            onClick={async () => {
              try {
                await json(
                  fetch('/api/v1/governed-site-packages', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({
                      ownerAgencyOrganizationId: agencyId,
                      name,
                      document: JSON.parse(document),
                    }),
                  })
                );
                setName('');
                setMessage('Governed package draft created');
                await load();
              } catch (error) {
                setMessage(
                  error instanceof Error
                    ? error.message
                    : 'Package create failed'
                );
              }
            }}
          >
            Create package draft
          </Button>
        </div>
      ) : null}
      <div className="mt-5 space-y-3">
        {items.map((item) => (
          <article key={item.id} className="rounded-lg border p-4">
            <p className="font-medium">{item.name}</p>
            <p className="text-xs text-zinc-500">
              {item.currentVersion
                ? `Published v${item.currentVersion.versionNumber}`
                : 'Not published'}
              {item.draft ? ` · draft revision ${item.draft.revision}` : ''}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {siteType === 'agency' && item.draft ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setPackageEdits((current) => ({
                        ...current,
                        [item.id]: JSON.stringify(
                          item.draft!.value,
                          null,
                          2
                        ),
                      }))
                    }
                  >
                    Edit draft
                  </Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        await json(
                          fetch(
                            `/api/v1/governed-site-packages/${item.id}/publish`,
                            {
                              method: 'POST',
                              headers: { 'content-type': 'application/json' },
                              body: JSON.stringify({
                                ownerAgencyOrganizationId: agencyId,
                                expectedDraftRevision: item.draft!.revision,
                              }),
                            }
                          )
                        );
                        setMessage('Package version published');
                        await load();
                      } catch (error) {
                        setMessage(
                          error instanceof Error
                            ? error.message
                            : 'Package publication failed'
                        );
                      }
                    }}
                  >
                    Publish draft
                  </Button>
                </>
              ) : null}
              {siteType === 'distributor' && item.currentVersion ? (
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      await json(
                        fetch(
                          `/api/v1/sites/${siteId}/governed-packages/adopt`,
                          {
                            method: 'POST',
                            headers: { 'content-type': 'application/json' },
                            body: JSON.stringify({
                              distributorOrganizationId: organizationId,
                              ownerAgencyOrganizationId: agencyId,
                              packageId: item.id,
                              packageVersionId: item.currentVersion!.id,
                              expectedDraftRevision: draftRevision,
                            }),
                          }
                        )
                      );
                      setMessage('Exact package version adopted');
                      await onChanged();
                    } catch (error) {
                      setMessage(
                        error instanceof Error
                          ? error.message
                          : 'Package adoption failed'
                      );
                    }
                  }}
                >
                  Adopt version
                </Button>
              ) : null}
            </div>
            {siteType === 'agency' &&
            item.draft &&
            packageEdits[item.id] !== undefined ? (
              <div className="mt-3 rounded-md bg-zinc-50 p-3">
                <textarea
                  aria-label={`Governed package draft ${item.name}`}
                  className="min-h-56 w-full rounded-md border bg-white p-3 font-mono text-xs"
                  value={packageEdits[item.id]}
                  onChange={(event) =>
                    setPackageEdits((current) => ({
                      ...current,
                      [item.id]: event.target.value,
                    }))
                  }
                />
                <Button
                  className="mt-2"
                  size="sm"
                  onClick={async () => {
                    try {
                      await json(
                        fetch(
                          `/api/v1/governed-site-packages/${item.id}/draft`,
                          {
                            method: 'PATCH',
                            headers: { 'content-type': 'application/json' },
                            body: JSON.stringify({
                              ownerAgencyOrganizationId: agencyId,
                              expectedRevision: item.draft!.revision,
                              document: JSON.parse(packageEdits[item.id]),
                            }),
                          }
                        )
                      );
                      setPackageEdits((current) => {
                        const next = { ...current };
                        delete next[item.id];
                        return next;
                      });
                      setMessage('Governed package draft saved');
                      await load();
                    } catch (error) {
                      setMessage(
                        error instanceof Error
                          ? error.message
                          : 'Package draft save failed'
                      );
                    }
                  }}
                >
                  Save package draft
                </Button>
              </div>
            ) : null}
          </article>
        ))}
      </div>
      {siteType === 'distributor' && fieldOwnership.length > 0 ? (
        <div className="mt-6 border-t pt-5">
          <h3 className="font-medium">Governed field provenance</h3>
          <p className="mt-1 text-xs text-zinc-500">
            Locked values are visible but cannot be changed. Inherited values
            require an explicit override.
          </p>
          <div className="mt-3 space-y-3">
            {fieldOwnership.map((field, index) => {
              const key = JSON.stringify(field.target);
              const source =
                field.ownership.mode === 'inherited' ||
                field.ownership.mode === 'locked'
                  ? field.ownership.source
                  : null;
              const overrideAllowed =
                field.ownership.mode === 'inherited' &&
                field.ownership.allowOverride;
              return (
                <article key={`${key}:${index}`} className="rounded-lg border p-4">
                  <p className="text-sm font-medium">
                    {field.target.scope} · {field.target.path}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {field.ownership.mode}
                    {source
                      ? ` · package version ${source.versionId}`
                      : ''}
                  </p>
                  {overrideAllowed ? (
                    <div className="mt-3">
                      <textarea
                        aria-label={`Override value for ${field.target.path}`}
                        className="min-h-20 w-full rounded-md border p-2 font-mono text-xs"
                        placeholder="JSON value"
                        value={overrideValues[key] ?? ''}
                        onChange={(event) =>
                          setOverrideValues((current) => ({
                            ...current,
                            [key]: event.target.value,
                          }))
                        }
                      />
                      <Button
                        className="mt-2"
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            await json(
                              fetch(
                                `/api/v1/sites/${siteId}/governed-fields/override`,
                                {
                                  method: 'POST',
                                  headers: {
                                    'content-type': 'application/json',
                                  },
                                  body: JSON.stringify({
                                    distributorOrganizationId:
                                      organizationId,
                                    expectedDraftRevision: draftRevision,
                                    target: field.target,
                                    value: JSON.parse(
                                      overrideValues[key] ?? ''
                                    ),
                                  }),
                                }
                              )
                            );
                            setMessage('Governed field explicitly overridden');
                            await onChanged();
                          } catch (error) {
                            setMessage(
                              error instanceof Error
                                ? error.message
                                : 'Field override failed'
                            );
                          }
                        }}
                      >
                        Explicitly override
                      </Button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>
      ) : null}
      {message || resource.error ? (
        <p className="mt-3 text-sm text-zinc-600">
          {message || resource.error?.message}
        </p>
      ) : null}
    </Panel>
  );
}

export function SiteRoutesPanel({
  siteId,
  organizationId,
  siteType,
}: {
  siteId: string;
  organizationId: string;
  siteType: SiteType;
}) {
  const [slug, setSlug] = useState('');
  const [hostname, setHostname] = useState('');
  const [message, setMessage] = useState('');
  const scope = `organizationId=${organizationId}&siteType=${siteType}`;
  const claimResource = useSiteResource<{ items: RouteClaimItem[] }>({
    organizationId,
    siteId,
    siteType,
    resource: 'route-claims',
    url: `/api/v1/sites/${siteId}/route-claims?${scope}`,
  });
  const domainResource = useSiteResource<{ items: DomainItem[] }>({
    organizationId,
    siteId,
    siteType,
    resource: 'domains',
    url: `/api/v1/sites/${siteId}/domains?${scope}`,
  });
  const claims = claimResource.data?.items ?? [];
  const domains = domainResource.data?.items ?? [];
  const load = async () => {
    await Promise.all([claimResource.refresh(), domainResource.refresh()]);
  };
  const mutation = async (
    path: string,
    body: object,
    method: 'POST' | 'DELETE' = 'POST'
  ) => {
    try {
      await json(
        await fetch(path, {
          method,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
      );
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Update failed');
    }
  };
  return (
    <Panel
      title="Routes and custom domains"
      description="Platform paths and hostnames are globally reserved identities; DNS and TLS must be active before routing begins."
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Input placeholder="platform-slug" value={slug} onChange={(event) => setSlug(event.target.value)} />
        <Button onClick={() => void mutation(`/api/v1/sites/${siteId}/route-claims`, {
          organizationId, siteType, slug, confirmPublishedRouteChange: true,
        })}>Reserve route</Button>
      </div>
      <div className="mt-3 space-y-2">
        {claims.map((claim) => (
          <div
            key={claim.id}
            className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
          >
            <span>
              {claim.path} · {claim.claimType}{' '}
              {claim.isPrimary ? '· primary' : ''}
            </span>
            {claim.claimType !== 'tombstone' ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (
                    !window.confirm(
                      `Release ${claim.path}? The path will become a cooldown tombstone.`
                    )
                  ) {
                    return;
                  }
                  void mutation(
                    `/api/v1/sites/${siteId}/route-claims/${claim.id}`,
                    { organizationId, siteType },
                    'DELETE'
                  );
                }}
              >
                Release
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-7 grid gap-3 sm:grid-cols-[1fr_auto]">
        <Input placeholder="www.example.com" value={hostname} onChange={(event) => setHostname(event.target.value)} />
        <Button onClick={() => void mutation(`/api/v1/sites/${siteId}/domains`, {
          organizationId, siteType, hostname,
        })}>Add domain</Button>
      </div>
      <div className="mt-3 space-y-3">
        {domains.map((domain) => (
          <article key={domain.id} className="rounded-lg border p-4">
            <p className="font-medium">{domain.hostname}</p>
            <p className="text-xs text-zinc-500">
              {domain.status} · DNS {domain.verificationStatus} · TLS {domain.tlsStatus}
            </p>
            {domain.dnsInstructions.length > 0 ? (
              <div className="mt-3 overflow-x-auto rounded-md bg-zinc-50 p-3">
                {domain.dnsInstructions.map((instruction, index) => (
                  <dl
                    key={`${instruction.type}:${instruction.name}:${index}`}
                    className="grid grid-cols-[72px_1fr] gap-x-2 gap-y-1 border-b py-2 text-xs last:border-0"
                  >
                    <dt className="text-zinc-500">Record</dt>
                    <dd>{instruction.type}</dd>
                    <dt className="text-zinc-500">Name</dt>
                    <dd className="break-all font-mono">{instruction.name}</dd>
                    <dt className="text-zinc-500">Value</dt>
                    <dd className="break-all font-mono">{instruction.value}</dd>
                    <dt className="text-zinc-500">Purpose</dt>
                    <dd>{instruction.purpose}</dd>
                  </dl>
                ))}
              </div>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => void mutation(
                `/api/v1/sites/${siteId}/domains/${domain.id}/verify`,
                { organizationId, siteType }
              )}><RefreshCw className="size-3.5" /> Check</Button>
              {domain.status === 'active' && !domain.isPrimary ? (
                <Button size="sm" variant="outline" onClick={() => void mutation(
                  `/api/v1/sites/${siteId}/domains/${domain.id}/make-primary`,
                  { organizationId, siteType }
                )}><Check className="size-3.5" /> Primary</Button>
              ) : null}
              {!['removed', 'removing'].includes(domain.status) ? (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    if (
                      !window.confirm(
                        `Disconnect ${domain.hostname}? Public routing will stop before provider cleanup.`
                      )
                    ) {
                      return;
                    }
                    void mutation(
                      `/api/v1/sites/${siteId}/domains/${domain.id}`,
                      { organizationId, siteType },
                      'DELETE'
                    );
                  }}
                >
                  Disconnect
                </Button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
      {message || claimResource.error || domainResource.error ? (
        <p className="mt-3 text-sm text-zinc-600">
          {message ||
            claimResource.error?.message ||
            domainResource.error?.message}
        </p>
      ) : null}
    </Panel>
  );
}

export function SiteHistoryPanel({
  siteId,
  organizationId,
  siteType,
  draftRevision,
  initialItems,
  onChanged,
}: {
  siteId: string;
  organizationId: string;
  siteType: SiteType;
  draftRevision: number;
  initialItems?: SiteVersionItem[];
  onChanged: () => Promise<void>;
}) {
  const [compareVersionId, setCompareVersionId] = useState<string | null>(
    null
  );
  const [message, setMessage] = useState('');
  const resource = useSiteResource<{ items: SiteVersionItem[] }>({
    organizationId,
    siteId,
    siteType,
    resource: 'versions',
    url: `/api/v1/sites/${siteId}/versions?organizationId=${organizationId}&siteType=${siteType}`,
    initialData: initialItems ? { items: initialItems } : undefined,
  });
  const items = resource.data?.items ?? [];
  const load = resource.refresh;
  return (
    <Panel
      title="Version history"
      description="Rollback always creates and publishes a new immutable version; the pointer is never silently moved backward."
    >
      <div className="space-y-3">
        {resource.isPending ? (
          <div className="space-y-3" aria-label="Loading version history">
            {[0, 1].map((item) => (
              <div
                className="h-28 animate-pulse rounded-lg border bg-zinc-50"
                key={item}
              />
            ))}
          </div>
        ) : null}
        {!resource.isPending && !resource.error && items.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center">
            <p className="text-sm font-medium text-zinc-700">
              No published versions yet
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Approved releases appear here after the Distributor publishes
              them.
            </p>
          </div>
        ) : null}
        {items.map((version, index) => (
          <article key={version.id} className="rounded-lg border p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-medium">Version {version.versionNumber}</p>
                <p className="text-xs text-zinc-500">
                  Draft revision {version.sourceDraftRevision} ·{' '}
                  {publishedVersionTime(version.publishedAt)}
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  {version.publishReason || 'Published release'}
                  {version.rollbackOfVersionId ? ' · rollback republication' : ''}
                </p>
                <code className="mt-1 block text-[10px] text-zinc-500">
                  {version.contentHash}
                </code>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    window.open(
                      `/sites/version-preview/${siteId}/${version.id}?organizationId=${encodeURIComponent(
                        organizationId
                      )}&siteType=${siteType}`,
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                >
                  Preview
                </Button>
                {index > 0 ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCompareVersionId(version.id)}
                    >
                      Compare
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await json(
                            await fetch(`/api/v1/sites/${siteId}/versions/${version.id}/rollback`, {
                              method: 'POST',
                              headers: {
                                'content-type': 'application/json',
                                'idempotency-key': crypto.randomUUID(),
                              },
                              body: JSON.stringify({
                                organizationId,
                                siteType,
                                expectedDraftRevision: draftRevision,
                                reason: `Restore version ${version.versionNumber}`,
                              }),
                            })
                          );
                          await Promise.all([onChanged(), load()]);
                        } catch (error) {
                          setMessage(error instanceof Error ? error.message : 'Rollback failed');
                        }
                      }}
                    >
                      Restore
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
      {compareVersionId && items[0] ? (() => {
        const current = items[0];
        const previous = items.find(({ id }) => id === compareVersionId);
        if (!previous) return null;
        const currentPaths = Object.keys(current.bundle.pagesByPath);
        const previousPaths = Object.keys(previous.bundle.pagesByPath);
        return (
          <section className="mt-5 rounded-lg border border-blue-200 bg-blue-50 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-medium">
                Version {previous.versionNumber} → {current.versionNumber}
              </h3>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setCompareVersionId(null)}
              >
                Close
              </Button>
            </div>
            <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-zinc-500">Previous hash</dt>
                <dd className="break-all font-mono">{previous.contentHash}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Current hash</dt>
                <dd className="break-all font-mono">{current.contentHash}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Added page paths</dt>
                <dd>
                  {currentPaths.filter((path) => !previousPaths.includes(path)).join(', ') || 'None'}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Removed page paths</dt>
                <dd>
                  {previousPaths.filter((path) => !currentPaths.includes(path)).join(', ') || 'None'}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Assets</dt>
                <dd>{previous.bundle.assetManifest.length} → {current.bundle.assetManifest.length}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Bindings</dt>
                <dd>{previous.bundle.bindingManifest.length} → {current.bundle.bindingManifest.length}</dd>
              </div>
            </dl>
          </section>
        );
      })() : null}
      {message || resource.error ? (
        <p className="mt-3 text-sm text-zinc-600">
          {message || resource.error?.message}
        </p>
      ) : null}
    </Panel>
  );
}
