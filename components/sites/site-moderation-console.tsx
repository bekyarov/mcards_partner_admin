'use client';

import { useState } from 'react';
import { Check, FileDiff, Loader2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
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
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<{
    submissionId: string;
    decision: 'approve' | 'request_changes';
  } | null>(null);
  const [resolved, setResolved] = useState<Set<string>>(() => new Set());
  const [message, setMessage] = useState('');
  const visibleItems = items.filter(
    ({ submissionId }) => !resolved.has(submissionId)
  );

  const decide = async (
    item: SiteModerationItem,
    decision: 'approve' | 'request_changes'
  ) => {
    const reason = reasons[item.submissionId]?.trim() ?? '';
    if (reason.length < 8) {
      const detail = 'Enter an actionable reason with at least 8 characters.';
      setFieldErrors((current) => ({
        ...current,
        [item.submissionId]: detail,
      }));
      setMessage(detail);
      toast.error('A decision reason is required', {
        description: detail,
      });
      return;
    }
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[item.submissionId];
      return next;
    });
    setBusy({ submissionId: item.submissionId, decision });
    const requestId = crypto.randomUUID();
    const notificationId = toast.loading(
      decision === 'approve'
        ? `Publishing ${item.distributorName} revision ${item.sourceDraftRevision}…`
        : `Returning revision ${item.sourceDraftRevision} for changes…`
    );
    const successMessage =
      decision === 'approve'
        ? 'The exact submitted snapshot was approved and published.'
        : 'Actionable changes were returned to the Distributor.';
    const completeDecision = () => {
      setResolved((current) => new Set(current).add(item.submissionId));
      setMessage(successMessage);
      toast.success(
        decision === 'approve'
          ? 'Site approved and published'
          : 'Changes requested',
        {
          id: notificationId,
          description: successMessage,
        }
      );
      router.refresh();
    };
    try {
      const response = await fetch(
        `/api/v1/sites/${item.siteId}/moderation-submissions/${item.submissionId}/decision`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': requestId,
            'x-request-id': requestId,
          },
          body: JSON.stringify({
            distributorOrganizationId: item.distributorOrganizationId,
            decision,
            reason,
          }),
        }
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          `${
            body?.error?.message ??
            'The site decision could not be recorded.'
          }${
            body?.error?.requestId
              ? ` (request ${body.error.requestId})`
              : ''
          }`
        );
      }
      completeDecision();
    } catch (error) {
      try {
        const response = await fetch(
          `/api/v1/sites/${item.siteId}/moderation-submissions?organizationId=${item.distributorOrganizationId}&audience=agency`,
          { cache: 'no-store' }
        );
        const result = response.ok
          ? ((await response.json()) as {
              items: Array<{ id: string; status: string }>;
            })
          : null;
        const expectedStatus =
          decision === 'approve' ? 'approved' : 'changes_requested';
        if (
          result?.items.some(
            (submission) =>
              submission.id === item.submissionId &&
              submission.status === expectedStatus
          )
        ) {
          completeDecision();
          return;
        }
      } catch {
        // Preserve the original decision error when reconciliation is unavailable.
      }
      const detail =
        error instanceof Error
          ? error.message
          : 'The site decision could not be recorded.';
      setMessage(detail);
      toast.error('Moderation decision failed', {
        id: notificationId,
        description: detail,
      });
    } finally {
      setBusy(null);
    }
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
      {message ? (
        <p aria-live="polite" className="text-sm text-zinc-600">
          {message}
        </p>
      ) : null}
      {visibleItems.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center">
          <FileDiff className="mx-auto size-7 text-zinc-400" />
          <p className="mt-3 text-sm text-zinc-500">
            No Distributor site snapshots are pending.
          </p>
        </div>
      ) : (
        visibleItems.map((item) => (
          <article
            key={item.submissionId}
            className="overflow-hidden rounded-xl border bg-white"
          >
            <header className="flex flex-wrap items-start justify-between gap-3 border-b p-5">
              <div>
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
              </div>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                Pending review
              </span>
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
                    aria-describedby={`reason-help-${item.submissionId}`}
                    aria-invalid={
                      fieldErrors[item.submissionId] ? true : undefined
                    }
                    className="mt-2 min-h-20 w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200 aria-invalid:border-red-400 aria-invalid:ring-red-100"
                    maxLength={2_000}
                    value={reasons[item.submissionId] ?? ''}
                    onChange={(event) => {
                      setReasons((current) => ({
                        ...current,
                        [item.submissionId]: event.target.value,
                      }));
                      if (fieldErrors[item.submissionId]) {
                        setFieldErrors((current) => {
                          const next = { ...current };
                          delete next[item.submissionId];
                          return next;
                        });
                      }
                    }}
                    placeholder="Explain why this snapshot is approved or what must change."
                  />
                </label>
                <div
                  className={`mt-1 flex justify-between gap-3 text-xs ${
                    fieldErrors[item.submissionId]
                      ? 'text-red-700'
                      : 'text-zinc-500'
                  }`}
                  id={`reason-help-${item.submissionId}`}
                >
                  <span>
                    {fieldErrors[item.submissionId] ??
                      'Required for the durable moderation audit.'}
                  </span>
                  <span>
                    {(reasons[item.submissionId] ?? '').trim().length}/2000
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    disabled={busy !== null}
                    onClick={() => void decide(item, 'approve')}
                    type="button"
                  >
                    {busy?.submissionId === item.submissionId &&
                    busy.decision === 'approve' ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Check className="size-4" />
                    )}
                    {busy?.submissionId === item.submissionId &&
                    busy.decision === 'approve'
                      ? 'Approving and publishing…'
                      : 'Approve and publish'}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => void decide(item, 'request_changes')}
                    type="button"
                  >
                    {busy?.submissionId === item.submissionId &&
                    busy.decision === 'request_changes' ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <X className="size-4" />
                    )}
                    {busy?.submissionId === item.submissionId &&
                    busy.decision === 'request_changes'
                      ? 'Requesting changes…'
                      : 'Request changes'}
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
