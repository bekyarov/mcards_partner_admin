'use client';

import { useState } from 'react';
import { Check, FileDiff, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

export type SiteModerationItem = {
  distributorOrganizationId: string;
  distributorName: string;
  siteId: string;
  submissionId: string;
  sourceDraftRevision: number;
  contentHash: string;
  submittedAt: string;
  snapshot: unknown;
  currentPublishedSnapshot: unknown | null;
};

export function SiteModerationConsole({
  canDecide,
  items,
}: {
  canDecide: boolean;
  items: SiteModerationItem[];
}) {
  const router = useRouter();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const decide = async (
    item: SiteModerationItem,
    decision: 'approve' | 'request_changes'
  ) => {
    const reason = reasons[item.submissionId]?.trim() ?? '';
    if (reason.length < 8) {
      setMessage('Add an actionable reason with at least 8 characters.');
      return;
    }
    setBusy(item.submissionId);
    const response = await fetch(
      `/api/v1/sites/${item.siteId}/moderation-submissions/${item.submissionId}/decision`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          distributorOrganizationId: item.distributorOrganizationId,
          decision,
          reason,
        }),
      }
    );
    setBusy(null);
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      setMessage(
        body?.error?.message ?? 'The site decision could not be recorded.'
      );
      return;
    }
    setMessage(
      decision === 'approve'
        ? 'The exact submitted snapshot was approved and published.'
        : 'Actionable changes were returned to the Distributor.'
    );
    router.refresh();
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Distributor site reviews</h2>
        <p className="text-sm text-zinc-500">
          Decisions compile the immutable submitted snapshot, never the later
          working draft.
        </p>
      </div>
      {message ? <p className="text-sm text-zinc-600">{message}</p> : null}
      {items.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center">
          <FileDiff className="mx-auto size-7 text-zinc-400" />
          <p className="mt-3 text-sm text-zinc-500">
            No Distributor site snapshots are pending.
          </p>
        </div>
      ) : (
        items.map((item) => (
          <article
            key={item.submissionId}
            className="overflow-hidden rounded-xl border bg-white"
          >
            <header className="border-b p-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                {item.distributorName}
              </p>
              <h3 className="mt-1 font-semibold">
                Site draft revision {item.sourceDraftRevision}
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                Submitted {new Date(item.submittedAt).toLocaleString()} ·{' '}
                <code>{item.contentHash.slice(0, 12)}</code>
              </p>
            </header>
            <div className="grid md:grid-cols-2">
              <section className="border-b md:border-b-0 md:border-r">
                <h4 className="border-b bg-zinc-100 px-5 py-2 text-xs font-semibold uppercase tracking-wide">
                  Current public version
                </h4>
                <pre className="max-h-80 overflow-auto bg-zinc-950 p-5 text-xs leading-5 text-zinc-100">
                  {item.currentPublishedSnapshot
                    ? JSON.stringify(item.currentPublishedSnapshot, null, 2)
                    : 'No public version yet'}
                </pre>
              </section>
              <section>
                <h4 className="border-b bg-blue-50 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-blue-900">
                  Exact submitted snapshot
                </h4>
                <pre className="max-h-80 overflow-auto bg-zinc-950 p-5 text-xs leading-5 text-zinc-100">
                  {JSON.stringify(item.snapshot, null, 2)}
                </pre>
              </section>
            </div>
            {canDecide ? (
              <div className="p-5">
                <label className="text-sm font-medium">
                  Decision reason
                  <textarea
                    className="mt-2 min-h-20 w-full rounded-lg border px-3 py-2 text-sm"
                    maxLength={2_000}
                    value={reasons[item.submissionId] ?? ''}
                    onChange={(event) =>
                      setReasons((current) => ({
                        ...current,
                        [item.submissionId]: event.target.value,
                      }))
                    }
                  />
                </label>
                <div className="mt-3 flex gap-2">
                  <Button
                    disabled={busy !== null}
                    onClick={() => void decide(item, 'approve')}
                  >
                    <Check className="size-4" /> Approve and publish
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => void decide(item, 'request_changes')}
                  >
                    <X className="size-4" /> Request changes
                  </Button>
                </div>
              </div>
            ) : null}
          </article>
        ))
      )}
    </section>
  );
}
