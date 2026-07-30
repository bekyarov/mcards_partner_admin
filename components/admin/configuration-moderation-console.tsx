'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, FileDiff, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export type ConfigurationModerationItem = {
  distributorOrganizationId: string;
  distributorName: string;
  kind: string;
  submissionId: string;
  versionId: string;
  version: number;
  contentHash: string;
  submittedAt: string;
  submittedDocument: Record<string, unknown>;
  currentPublishedDocument: Record<string, unknown> | null;
};

export function ConfigurationModerationConsole({
  canDecide,
  items,
}: {
  canDecide: boolean;
  items: ConfigurationModerationItem[];
}) {
  const router = useRouter();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function decide(
    item: ConfigurationModerationItem,
    decision: 'approve' | 'reject'
  ) {
    const reason = reasons[item.submissionId]?.trim() ?? '';
    if (reason.length < 8) {
      toast.error('Add a decision reason with at least 8 characters.');
      return;
    }
    setBusy(item.submissionId);
    const response = await fetch(
      `/api/v1/distributors/${item.distributorOrganizationId}/configuration/moderation/${item.submissionId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-ID': crypto.randomUUID(),
        },
        body: JSON.stringify({ decision, reason }),
      }
    );
    setBusy(null);
    if (!response.ok) {
      toast.error('The moderation decision could not be recorded.');
      return;
    }
    toast.success(
      decision === 'approve'
        ? 'Configuration approved'
        : 'Configuration rejected'
    );
    router.refresh();
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-10 text-center">
        <FileDiff className="mx-auto size-8 text-zinc-400" />
        <h2 className="mt-3 font-semibold text-zinc-950">No pending reviews</h2>
        <p className="mt-1 text-sm text-zinc-500">
          New immutable Distributor submissions will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      {items.map((item) => (
        <article
          className="overflow-hidden rounded-xl border border-zinc-200 bg-white"
          key={item.submissionId}
        >
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">
                {item.distributorName}
              </p>
              <h2 className="mt-1 text-lg font-semibold capitalize text-zinc-950">
                {item.kind.replaceAll('_', ' ')} · version {item.version}
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Submitted {new Date(item.submittedAt).toLocaleString()} ·{' '}
                <code>{item.contentHash.slice(0, 12)}</code>
              </p>
            </div>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
              Pending review
            </span>
          </header>

          <div className="grid gap-px bg-zinc-200 lg:grid-cols-2">
            <DocumentPanel
              document={item.currentPublishedDocument}
              label="Currently published"
            />
            <DocumentPanel
              document={item.submittedDocument}
              label="Submitted revision"
            />
          </div>

          {canDecide ? (
            <div className="grid gap-3 border-t border-zinc-200 p-5">
              <Label htmlFor={`reason-${item.submissionId}`}>
                Decision reason
              </Label>
              <textarea
                className="min-h-20 rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200"
                id={`reason-${item.submissionId}`}
                maxLength={2_000}
                onChange={(event) =>
                  setReasons((current) => ({
                    ...current,
                    [item.submissionId]: event.target.value,
                  }))
                }
                placeholder="Record the policy or content reason for this decision."
                value={reasons[item.submissionId] ?? ''}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy !== null}
                  onClick={() => decide(item, 'approve')}
                  type="button"
                >
                  <Check className="size-4" />
                  Approve
                </Button>
                <Button
                  disabled={busy !== null}
                  onClick={() => decide(item, 'reject')}
                  type="button"
                  variant="outline"
                >
                  <X className="size-4" />
                  Reject
                </Button>
              </div>
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

function DocumentPanel({
  document,
  label,
}: {
  document: Record<string, unknown> | null;
  label: string;
}) {
  return (
    <div className="min-w-0 bg-white p-5">
      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">
        {label}
      </p>
      {document ? (
        <pre className="max-h-96 overflow-auto rounded-lg bg-zinc-950 p-4 text-xs leading-5 text-zinc-100">
          {JSON.stringify(document, null, 2)}
        </pre>
      ) : (
        <p className="rounded-lg border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500">
          Nothing is published yet.
        </p>
      )}
    </div>
  );
}
