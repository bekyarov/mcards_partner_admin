'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Clock3, FileJson2, Send, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import type { loadConfigurationWorkspace } from '@/modules/program-config';
import type { ConfigurationKind } from '@/modules/program-config';
import { cn } from '@/lib/utils';

type Workspace = Awaited<ReturnType<typeof loadConfigurationWorkspace>>;

const labels: Record<ConfigurationKind, string> = {
  brand: 'Brand',
  card_product: 'Card product',
  app_composition: 'App composition',
  benefit_program: 'Benefit program',
  currency_display: 'Currency display',
  operational_settings: 'Operational settings',
};

export function ConfigurationLifecycleManager({
  canPublish,
  canWrite,
  defaults,
  initialKind = 'brand',
  kinds,
  model,
}: {
  canPublish: boolean;
  canWrite: boolean;
  defaults: Record<ConfigurationKind, Record<string, unknown>>;
  initialKind?: ConfigurationKind;
  kinds?: readonly ConfigurationKind[];
  model: Workspace;
}) {
  const router = useRouter();
  const [selectedKind, setSelectedKind] =
    useState<ConfigurationKind>(initialKind);
  const configurations = kinds
    ? model.configurations.filter(({ kind }) => kinds.includes(kind))
    : model.configurations;
  const selected = model.configurations.find(
    ({ kind }) => kind === selectedKind
  )!;
  const initialDocument = selected.draft?.document ?? defaults[selectedKind];
  const [documents, setDocuments] = useState<
    Partial<Record<ConfigurationKind, string>>
  >({});
  const [busy, setBusy] = useState<string | null>(null);
  const editorValue =
    documents[selectedKind] ?? JSON.stringify(initialDocument, null, 2);
  const latestPublishable = useMemo(
    () =>
      selected.submissions.find(
        ({ status, versionId }) =>
          status === 'approved'
          && versionId !== selected.publication?.versionId
      )
      ?? null,
    [selected.publication?.versionId, selected.submissions]
  );

  async function save() {
    let document: unknown;
    try {
      document = JSON.parse(editorValue);
    } catch {
      toast.error('The document is not valid JSON.');
      return;
    }
    setBusy('save');
    const response = await fetch(
      `/api/v1/distributors/${model.distributorOrganizationId}/configuration/${selectedKind}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          schemaVersion: selected.schemaVersion,
          expectedRevision: selected.draft?.revision ?? 0,
          document,
        }),
      }
    );
    setBusy(null);
    if (!response.ok) {
      toast.error(await configurationError(response, 'Draft could not be saved.'));
      return;
    }
    toast.success('Configuration draft saved');
    router.refresh();
  }

  async function submit() {
    if (!selected.draft) return;
    setBusy('submit');
    const response = await fetch(
      `/api/v1/distributors/${model.distributorOrganizationId}/configuration/${selectedKind}/submit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          expectedRevision: selected.draft.revision,
        }),
      }
    );
    setBusy(null);
    if (!response.ok) {
      toast.error(
        await configurationError(response, 'Configuration could not be submitted.')
      );
      return;
    }
    toast.success('Immutable revision submitted');
    router.refresh();
  }

  async function publish() {
    if (!latestPublishable) return;
    setBusy('publish');
    const response = await fetch(
      `/api/v1/distributors/${model.distributorOrganizationId}/configuration/${selectedKind}/publish`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({
          versionId: latestPublishable.versionId,
          reason: 'Publish the latest approved configuration revision.',
        }),
      }
    );
    setBusy(null);
    if (!response.ok) {
      toast.error(
        await configurationError(response, 'Approved version could not be published.')
      );
      return;
    }
    toast.success('Configuration published');
    router.refresh();
  }

  return (
    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="border-b border-zinc-200 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Versioned configuration
            </p>
            <h2 className="mt-1 text-lg font-semibold text-zinc-950">
              Configuration lifecycle
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-zinc-600">
              Drafts use optimistic revisions. Submissions freeze immutable
              content, and only approved versions can become the published
              projection used by customer-facing surfaces.
            </p>
          </div>
          <div className="flex gap-2 text-xs">
            <StatusPill
              active={Boolean(selected.draft)}
              label={selected.draft ? `Draft r${selected.draft.revision}` : 'No draft'}
            />
            <StatusPill
              active={Boolean(selected.publication)}
              label={selected.publication ? 'Published' : 'Not published'}
            />
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav className="border-b border-zinc-200 p-3 lg:border-b-0 lg:border-r">
          {configurations.map((configuration) => (
            <button
              className={cn(
                'mb-1 flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm',
                configuration.kind === selectedKind
                  ? 'bg-zinc-950 font-medium text-white'
                  : 'text-zinc-700 hover:bg-zinc-100'
              )}
              key={configuration.kind}
              onClick={() => setSelectedKind(configuration.kind)}
              type="button"
            >
              <span>{labels[configuration.kind]}</span>
              {configuration.publication ? (
                <CheckCircle2 className="size-4" />
              ) : configuration.submissions.some(
                  ({ status }) => status === 'pending'
                ) ? (
                <Clock3 className="size-4" />
              ) : (
                <FileJson2 className="size-4" />
              )}
            </button>
          ))}
        </nav>

        <div className="grid gap-5 p-5">
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="configuration-document">
                {labels[selectedKind]} document
              </Label>
              <span className="text-xs text-zinc-500">
                Schema v{selected.schemaVersion} · publish order{' '}
                {selected.publishOrder}
              </span>
            </div>
            <textarea
              aria-describedby="configuration-entitlement"
              className="min-h-80 w-full rounded-lg border border-zinc-300 bg-zinc-950 p-4 font-mono text-xs leading-6 text-zinc-100 outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200"
              disabled={!canWrite}
              id="configuration-document"
              onChange={(event) =>
                setDocuments((current) => ({
                  ...current,
                  [selectedKind]: event.target.value,
                }))
              }
              spellCheck={false}
              value={editorValue}
            />
            <p className="text-xs text-zinc-500" id="configuration-entitlement">
              Publication requires effective entitlement{' '}
              <code>{selected.entitlementKey}</code> (currently{' '}
              <strong>{selected.entitlement.status.replace('_', ' ')}</strong>).
              Supported provider changes are dispatched separately after this
              approved version is published.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {canWrite ? (
              <Button disabled={busy !== null} onClick={save} type="button">
                <FileJson2 className="size-4" />
                {busy === 'save' ? 'Saving…' : 'Save draft'}
              </Button>
            ) : null}
            {canPublish && selected.draft ? (
              <Button
                disabled={busy !== null}
                onClick={submit}
                type="button"
                variant="outline"
              >
                <Send className="size-4" />
                {busy === 'submit' ? 'Submitting…' : 'Submit revision'}
              </Button>
            ) : null}
            {canPublish && latestPublishable ? (
              <Button
                disabled={busy !== null}
                onClick={publish}
                type="button"
                variant="outline"
              >
                <Upload className="size-4" />
                {busy === 'publish' ? 'Publishing…' : 'Publish approved'}
              </Button>
            ) : null}
          </div>

          {selected.submissions.length > 0 ? (
            <div className="rounded-lg border border-zinc-200">
              <div className="border-b border-zinc-200 px-4 py-3 text-sm font-medium">
                Moderation history
              </div>
              <div className="divide-y divide-zinc-100">
                {selected.submissions.map((submission) => (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                    key={submission.id}
                  >
                    <div>
                      <p className="font-medium capitalize">
                        {submission.status.replace('_', ' ')}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {new Date(submission.submittedAt).toLocaleString()} ·{' '}
                        {submission.policyMode.replace('_', ' ')}
                      </p>
                    </div>
                    <code className="text-xs text-zinc-500">
                      {submission.versionId.slice(0, 8)}
                    </code>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function StatusPill({ active, label }: { active: boolean; label: string }) {
  return (
    <span
      className={cn(
        'rounded-full border px-2.5 py-1 font-medium',
        active
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
          : 'border-zinc-200 bg-zinc-50 text-zinc-600'
      )}
    >
      {label}
    </span>
  );
}

async function configurationError(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as {
    error?: { code?: string; details?: { fields?: Array<{ message?: string }> } };
  } | null;
  const issue = body?.error?.details?.fields?.[0]?.message;
  if (issue) return issue;
  if (body?.error?.code === 'configuration_not_entitled') {
    return 'This Distributor is not entitled to publish this configuration.';
  }
  if (body?.error?.code === 'configuration_revision_conflict') {
    return 'Another editor saved a newer draft. Reload before continuing.';
  }
  return fallback;
}
