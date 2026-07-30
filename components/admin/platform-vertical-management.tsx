'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { VerticalIcon } from '@/components/admin/vertical-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type {
  PlatformVertical,
  VerticalDefinition,
} from '@/modules/organizations';

type Permissions = {
  canManage: boolean;
  canPublish: boolean;
  canRollout: boolean;
};

async function mutate(
  url: string,
  method: 'POST' | 'PATCH',
  body?: unknown
) {
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
      'X-Request-ID': crypto.randomUUID(),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = (await response.json().catch(() => null)) as {
    message?: string;
    code?: string;
    issues?: Array<{ path: string; message: string }>;
  } | null;
  if (!response.ok) {
    throw new Error(
      result?.message ??
        result?.issues?.map(({ path, message }) => `${path}: ${message}`).join('; ') ??
        result?.code ??
        'Vertical operation failed'
    );
  }
  return result;
}

export function PlatformVerticalManagement({
  verticals,
  permissions,
}: {
  verticals: PlatformVertical[];
  permissions: Permissions;
}) {
  const router = useRouter();
  const [selectedKey, setSelectedKey] = useState(verticals[0]?.key ?? '');
  const [newKey, setNewKey] = useState('');
  const [creatingNew, setCreatingNew] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const selected = verticals.find(({ key }) => key === selectedKey);
  const current = selected?.versions.find(
    ({ id }) => id === selected.currentPublishedVersionId
  );
  const draft = selected?.versions.find(({ status }) => status === 'draft');
  const baseDefinition = useMemo(
    () =>
      draft?.definition ??
      current?.definition ??
      verticals
        .find(({ key }) => key === 'general')
        ?.versions.find(({ status }) => status === 'published')?.definition,
    [current?.definition, draft?.definition, verticals]
  );
  const [definitionText, setDefinitionText] = useState(
    JSON.stringify(baseDefinition ?? {}, null, 2)
  );

  useEffect(() => {
    setDefinitionText(JSON.stringify(baseDefinition ?? {}, null, 2));
    setReason('');
  }, [baseDefinition, selectedKey]);

  async function run(label: string, action: () => Promise<unknown>) {
    setBusy(label);
    try {
      await action();
      toast.success(label);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Operation failed');
    } finally {
      setBusy(null);
    }
  }

  function parsedDefinition(): VerticalDefinition {
    return JSON.parse(definitionText) as VerticalDefinition;
  }

  const editorKey = creatingNew ? newKey.trim() : selectedKey;

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="rounded-xl border bg-white p-3 shadow-sm">
        <div className="flex items-center justify-between px-2 py-2">
          <div>
            <h1 className="text-lg font-semibold">Verticals</h1>
            <p className="text-xs text-zinc-500">
              {verticals.length} catalog entries
            </p>
          </div>
          {permissions.canManage ? (
            <Button
              onClick={() => {
                setCreatingNew(true);
                setNewKey('');
                setDefinitionText(
                  JSON.stringify(
                    verticals
                      .find(({ key }) => key === 'general')
                      ?.versions.find(({ status }) => status === 'published')
                      ?.definition ?? {},
                    null,
                    2
                  )
                );
              }}
              size="sm"
              variant="outline"
            >
              New
            </Button>
          ) : null}
        </div>
        <div className="mt-2 grid gap-1">
          {verticals.map((vertical) => {
            const version =
              vertical.versions.find(
                ({ id }) => id === vertical.currentPublishedVersionId
              ) ?? vertical.versions[0];
            if (!version) return null;
            return (
              <button
                className={`flex w-full gap-3 rounded-lg px-3 py-3 text-left ${
                  !creatingNew && selectedKey === vertical.key
                    ? 'bg-zinc-950 text-white'
                    : 'hover:bg-zinc-100'
                }`}
                key={vertical.key}
                onClick={() => {
                  setCreatingNew(false);
                  setSelectedKey(vertical.key);
                }}
                type="button"
              >
                <VerticalIcon
                  className="mt-0.5 size-4 shrink-0"
                  iconKey={version.definition.presentation.iconKey}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {version.definition.presentation.label}
                  </span>
                  <span
                    className={`block text-xs ${
                      !creatingNew && selectedKey === vertical.key
                        ? 'text-zinc-300'
                        : 'text-zinc-500'
                    }`}
                  >
                    v{version.version} · {vertical.assignedDistributorCount}{' '}
                    assigned · {vertical.status}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      <section className="rounded-xl border bg-white shadow-sm">
        <div className="border-b p-5">
          {creatingNew ? (
            <div className="grid max-w-md gap-2">
              <Label htmlFor="new-vertical-key">New vertical key</Label>
              <Input
                id="new-vertical-key"
                onChange={(event) =>
                  setNewKey(
                    event.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9_]/g, '_')
                  )
                }
                pattern="[a-z][a-z0-9_]{1,63}"
                placeholder="healthcare"
                value={newKey}
              />
            </div>
          ) : selected && (current ?? draft) ? (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  {selected.key}
                  {current ? ` · published v${current.version}` : ' · unpublished'}
                </p>
                <h2 className="mt-1 text-xl font-semibold">
                  {(current ?? draft)!.definition.presentation.label}
                </h2>
                <p className="mt-1 text-sm text-zinc-500">
                  {(current ?? draft)!.definition.presentation.description}
                </p>
              </div>
              <div className="flex gap-2 text-xs text-zinc-500">
                <span className="rounded-full bg-zinc-100 px-3 py-1">
                  {selected.assignedDistributorCount} assignments
                </span>
                {draft ? (
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
                    draft v{draft.version}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        <div className="grid gap-5 p-5">
          <div className="grid gap-2">
            <Label htmlFor="vertical-definition">
              {draft ? `Draft v${draft.version}` : 'Next version'} definition
            </Label>
            <p className="text-xs leading-5 text-zinc-500">
              Definitions are schema-validated. Published versions are
              immutable; editing creates or updates a draft.
            </p>
            <textarea
              className="min-h-[460px] rounded-md border bg-zinc-950 p-4 font-mono text-xs leading-5 text-zinc-100 outline-none focus:ring-2 focus:ring-zinc-400"
              id="vertical-definition"
              onChange={(event) => setDefinitionText(event.target.value)}
              readOnly={!permissions.canManage}
              spellCheck={false}
              value={definitionText}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {permissions.canManage ? (
              <Button
                disabled={!editorKey || Boolean(busy)}
                onClick={() =>
                  run(draft ? 'Draft saved' : 'Draft created', async () => {
                    const definition = parsedDefinition();
                    if (draft && !creatingNew) {
                      await mutate(
                        `/api/v1/platform/verticals/${selectedKey}/versions/${draft.id}`,
                        'PATCH',
                        { definition }
                      );
                    } else {
                      await mutate('/api/v1/platform/verticals', 'POST', {
                        key: editorKey,
                        definition,
                      });
                    }
                    setCreatingNew(false);
                    if (creatingNew) setSelectedKey(editorKey);
                  })
                }
              >
                {busy === 'Draft saved' || busy === 'Draft created'
                  ? 'Saving…'
                  : draft && !creatingNew
                    ? 'Save draft'
                    : 'Create draft'}
              </Button>
            ) : null}
            {permissions.canPublish && draft && !creatingNew ? (
              <Button
                disabled={Boolean(busy)}
                onClick={() =>
                  run('Vertical published', () =>
                    mutate(
                      `/api/v1/platform/verticals/${selectedKey}/versions/${draft.id}/publish`,
                      'POST'
                    )
                  )
                }
                variant="outline"
              >
                Publish v{draft.version}
              </Button>
            ) : null}
          </div>

          {!creatingNew && selected && current ? (
            <div className="grid gap-3 border-t pt-5">
              <Label htmlFor="vertical-operation-reason">
                Operational reason
              </Label>
              <textarea
                className="min-h-20 rounded-md border px-3 py-2 text-sm outline-none focus:border-zinc-950"
                id="vertical-operation-reason"
                maxLength={1000}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Required for rollout or retirement."
                value={reason}
              />
              <div className="flex flex-wrap gap-2">
                {permissions.canRollout ? (
                  <Button
                    disabled={!reason.trim() || Boolean(busy)}
                    onClick={() =>
                      run('Vertical rolled out', () =>
                        mutate(
                          `/api/v1/platform/verticals/${selected.key}/versions/${current.id}/rollout`,
                          'POST',
                          { reason }
                        )
                      )
                    }
                    variant="outline"
                  >
                    Roll out v{current.version} to all assigned
                  </Button>
                ) : null}
                {permissions.canManage &&
                selected.key !== 'general' &&
                selected.status === 'active' ? (
                  <Button
                    disabled={!reason.trim() || Boolean(busy)}
                    onClick={() =>
                      run('Vertical retired', () =>
                        mutate(
                          `/api/v1/platform/verticals/${selected.key}/retire`,
                          'POST',
                          { reason }
                        )
                      )
                    }
                    variant="destructive"
                  >
                    Retire vertical
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
