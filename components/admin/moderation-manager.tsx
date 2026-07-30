'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CheckCircle2,
  Clock3,
  Eye,
  FileCheck2,
  Loader2,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type ReviewStatus = 'pending' | 'approved' | 'rejected';

type ModerationRequestBase = {
  id: string;
  distributorId: string;
  distributorName: string;
  brandColor: string | null;
  submittedAt: string;
  contentHash: string;
  status: ReviewStatus;
  decisionReason: string | null;
  priority: 'standard' | 'high';
  canDecide: boolean;
  currentValue: unknown | null;
  proposedValue: unknown;
};

export type ConfigurationModerationRequest = ModerationRequestBase & {
  source: 'configuration';
  configurationKind: string;
  version: number;
};

export type SiteModerationRequest = ModerationRequestBase & {
  source: 'site';
  siteId: string;
  sourceDraftRevision: number;
};

export type ModerationRequest =
  | ConfigurationModerationRequest
  | SiteModerationRequest;

export function ModerationManager({
  items,
}: {
  items: ModerationRequest[];
}) {
  const router = useRouter();
  const [requests, setRequests] = useState(items);
  const [query, setQuery] = useState('');
  const [distributorId, setDistributorId] = useState('all');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('pending');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<{
    id: string;
    decision: 'approve' | 'reject';
  } | null>(null);

  useEffect(() => {
    setRequests(items);
  }, [items]);

  const distributors = useMemo(
    () =>
      Array.from(
        new Map(
          requests.map((request) => [
            request.distributorId,
            {
              id: request.distributorId,
              name: request.distributorName,
              brandColor: request.brandColor,
            },
          ])
        ).values()
      ).sort((left, right) => left.name.localeCompare(right.name)),
    [requests]
  );
  const requestTypes = useMemo(
    () =>
      Array.from(
        new Set(requests.map((request) => requestType(request)))
      ).sort(),
    [requests]
  );
  const selected =
    requests.find((request) => request.id === selectedId) ?? null;
  const filtered = useMemo(
    () =>
      requests.filter((request) => {
        const haystack = [
          requestTitle(request),
          requestSummary(request),
          requestType(request),
          request.distributorName,
          request.contentHash,
        ]
          .join(' ')
          .toLowerCase();
        return (
          (!query || haystack.includes(query.trim().toLowerCase())) &&
          (distributorId === 'all' ||
            request.distributorId === distributorId) &&
          (type === 'all' || requestType(request) === type) &&
          (status === 'all' || request.status === status)
        );
      }),
    [distributorId, query, requests, status, type]
  );
  const pendingCount = requests.filter(
    (request) => request.status === 'pending'
  ).length;
  const highPriorityCount = requests.filter(
    (request) =>
      request.status === 'pending' && request.priority === 'high'
  ).length;
  const resolvedCount = requests.length - pendingCount;

  async function decide(
    request: ModerationRequest,
    decision: 'approve' | 'reject'
  ) {
    const reason = notes[request.id]?.trim() ?? '';
    if (request.source === 'configuration' && reason.length < 8) {
      toast.error('Add a reviewer note with at least 8 characters.');
      return;
    }

    setBusy({ id: request.id, decision });
    const notificationId = toast.loading(
      decision === 'approve'
        ? `Approving ${request.distributorName}…`
        : request.source === 'site'
          ? `Returning ${request.distributorName} for changes…`
          : `Rejecting ${request.distributorName}…`
    );

    try {
      if (request.source === 'configuration') {
        await decideConfiguration(request, decision, reason);
      } else {
        await decideSite(request, decision, reason);
      }

      const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
      setRequests((current) =>
        current.map((item) =>
          item.id === request.id
            ? {
                ...item,
                status: nextStatus,
                decisionReason: reason || null,
              }
            : item
        )
      );
      toast.success(
        decision === 'approve'
          ? request.source === 'site'
            ? 'Site approved for publication'
            : 'Configuration approved'
          : request.source === 'site'
            ? 'Changes requested'
            : 'Configuration rejected',
        { id: notificationId }
      );
      router.refresh();
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : 'The moderation decision could not be recorded.';
      toast.error('Moderation decision failed', {
        id: notificationId,
        description: detail,
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric
          detail="Across the network"
          icon={Clock3}
          label="Awaiting review"
          value={pendingCount}
        />
        <Metric
          detail="Blocking a first publication"
          icon={ShieldCheck}
          label="High priority"
          tone="amber"
          value={highPriorityCount}
        />
        <Metric
          detail="In review history"
          icon={FileCheck2}
          label="Resolved"
          tone="green"
          value={resolvedCount}
        />
      </div>

      <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-sm shadow-zinc-200/60">
        <div className="border-b border-zinc-200 p-4">
          <div className="flex flex-col gap-3 xl:flex-row">
            <div className="relative min-w-64 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
              <Input
                className="pl-9"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search requests or distributors"
                value={query}
              />
            </div>
            <FilterSelect
              label="Distributor"
              onChange={setDistributorId}
              value={distributorId}
            >
              <option value="all">All distributors</option>
              {distributors.map((distributor) => (
                <option key={distributor.id} value={distributor.id}>
                  {distributor.name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Request type"
              onChange={setType}
              value={type}
            >
              <option value="all">All request types</option>
              {requestTypes.map((requestTypeLabel) => (
                <option key={requestTypeLabel} value={requestTypeLabel}>
                  {requestTypeLabel}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Status"
              onChange={setStatus}
              value={status}
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </FilterSelect>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-zinc-50 text-left text-xs uppercase tracking-[0.08em] text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-medium">Request</th>
                <th className="px-4 py-3 font-medium">Distributor</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Submitted</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {filtered.map((request) => (
                <tr className="hover:bg-zinc-50/70" key={request.id}>
                  <td className="max-w-sm px-4 py-4">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-zinc-950">
                        {requestTitle(request)}
                      </p>
                      {request.priority === 'high' &&
                      request.status === 'pending' ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800">
                          High
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 line-clamp-1 text-zinc-500">
                      {requestSummary(request)}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <DistributorLogo
                      brandColor={request.brandColor}
                      name={request.distributorName}
                    />
                  </td>
                  <td className="px-4 py-4 text-zinc-600">
                    {requestType(request)}
                  </td>
                  <td className="px-4 py-4">
                    <p>{formatDate(request.submittedAt)}</p>
                    <p className="mt-1 text-xs text-zinc-500">
                      {formatTime(request.submittedAt)}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <StatusPill status={request.status} />
                  </td>
                  <td className="px-4 py-4">
                    <Button
                      onClick={() => setSelectedId(request.id)}
                      size="sm"
                      variant="outline"
                    >
                      <Eye className="size-4" />
                      Preview
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              No moderation requests match these filters.
            </div>
          ) : null}
        </div>
      </section>

      <RequestPreview
        busy={busy}
        note={selected ? (notes[selected.id] ?? '') : ''}
        onDecision={(decision) => {
          if (selected) void decide(selected, decision);
        }}
        onNoteChange={(value) => {
          if (!selected) return;
          setNotes((current) => ({ ...current, [selected.id]: value }));
        }}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        request={selected}
      />
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1 text-xs font-medium text-zinc-500">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        className="h-9 min-w-44 rounded-md border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900 shadow-xs outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-200"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {children}
      </select>
    </label>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  detail,
  tone = 'blue',
}: {
  icon: typeof Clock3;
  label: string;
  value: number;
  detail: string;
  tone?: 'blue' | 'amber' | 'green';
}) {
  const colors = {
    blue: 'bg-sky-50 text-sky-700',
    amber: 'bg-amber-50 text-amber-700',
    green: 'bg-emerald-50 text-emerald-700',
  };
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm shadow-zinc-200/50">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-zinc-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold">{value}</p>
          <p className="mt-1 text-xs text-zinc-500">{detail}</p>
        </div>
        <span className={cn('rounded-lg p-2', colors[tone])}>
          <Icon className="size-5" />
        </span>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: ReviewStatus }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize',
        status === 'pending' && 'bg-amber-50 text-amber-800',
        status === 'approved' && 'bg-emerald-50 text-emerald-700',
        status === 'rejected' && 'bg-rose-50 text-rose-700'
      )}
    >
      {status}
    </span>
  );
}

function RequestPreview({
  request,
  note,
  busy,
  onOpenChange,
  onNoteChange,
  onDecision,
}: {
  request: ModerationRequest | null;
  note: string;
  busy: { id: string; decision: 'approve' | 'reject' } | null;
  onOpenChange: (open: boolean) => void;
  onNoteChange: (value: string) => void;
  onDecision: (decision: 'approve' | 'reject') => void;
}) {
  const isBusy = Boolean(request && busy?.id === request.id);
  return (
    <Dialog onOpenChange={onOpenChange} open={Boolean(request)}>
      <DialogContent className="!inset-y-0 !left-auto !right-0 !top-0 flex h-dvh !max-w-xl !translate-x-0 !translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-y-0 border-r-0 p-0 sm:w-full">
        {request ? (
          <>
            <DialogHeader className="shrink-0 border-b px-6 py-5 pr-14">
              <div className="mb-2">
                <DistributorLogo
                  brandColor={request.brandColor}
                  name={request.distributorName}
                />
              </div>
              <div className="flex items-center gap-2">
                <StatusPill status={request.status} />
                {request.priority === 'high' &&
                request.status === 'pending' ? (
                  <span className="text-xs font-medium text-amber-700">
                    High priority
                  </span>
                ) : null}
              </div>
              <DialogTitle className="mt-1">
                {requestTitle(request)}
              </DialogTitle>
              <DialogDescription>{requestType(request)}</DialogDescription>
            </DialogHeader>
            <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-6">
              <div className="grid grid-cols-2 gap-3">
                <Detail label="Submitted by" value="Distributor team" />
                <Detail
                  label="Submitted"
                  value={`${formatDate(request.submittedAt)} · ${formatTime(
                    request.submittedAt
                  )}`}
                />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Request summary
                </p>
                <p className="mt-2 text-sm leading-6 text-zinc-700">
                  {requestSummary(request)}
                </p>
              </div>
              <div className="overflow-hidden rounded-lg border border-zinc-200">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-zinc-50 px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Preview · {requestField(request)}
                  </p>
                  {request.source === 'site' ? (
                    <Button asChild size="sm" variant="outline">
                      <a
                        href={`/sites/moderation-preview/${request.siteId}/${request.id}?organizationId=${encodeURIComponent(
                          request.distributorId
                        )}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <Eye className="size-4" />
                        Open generated preview
                      </a>
                    </Button>
                  ) : null}
                </div>
                <DocumentDiffTabs
                  current={request.currentValue}
                  key={request.id}
                  proposed={request.proposedValue}
                />
              </div>
              <div className="rounded-lg border border-zinc-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Submission details
                </p>
                <p className="mt-2 text-sm leading-6 text-zinc-700">
                  {submissionDetails(request)}
                </p>
                <p className="mt-2 break-all font-mono text-[11px] text-zinc-500">
                  {request.contentHash}
                </p>
              </div>
              {request.status === 'pending' && request.canDecide ? (
                <>
                  <label className="grid gap-2 text-sm font-medium">
                    Reviewer note
                    <textarea
                      aria-describedby={`review-note-help-${request.id}`}
                      className="min-h-24 resize-y rounded-md border border-zinc-200 p-3 text-sm font-normal outline-none focus:border-zinc-400 focus:ring-2 focus:ring-zinc-200"
                      maxLength={2_000}
                      onChange={(event) => onNoteChange(event.target.value)}
                      placeholder="Add an internal note or explain the decision…"
                      value={note}
                    />
                  </label>
                  <div
                    className="-mt-4 flex justify-between gap-3 text-xs text-zinc-500"
                    id={`review-note-help-${request.id}`}
                  >
                    <span>
                      {request.source === 'configuration'
                        ? 'At least 8 characters are required.'
                        : 'A note is optional.'}
                    </span>
                    <span>{note.trim().length}/2000</span>
                  </div>
                  <div className="flex gap-2 border-t pt-5">
                    <Button
                      className="flex-1"
                      disabled={isBusy}
                      onClick={() => onDecision('reject')}
                      variant="outline"
                    >
                      {busy?.decision === 'reject' && isBusy ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <XCircle className="size-4" />
                      )}
                      {request.source === 'site'
                        ? 'Request changes'
                        : 'Reject'}
                    </Button>
                    <Button
                      className="flex-1"
                      disabled={isBusy}
                      onClick={() => onDecision('approve')}
                    >
                      {busy?.decision === 'approve' && isBusy ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="size-4" />
                      )}
                      Approve
                    </Button>
                  </div>
                </>
              ) : request.decisionReason ? (
                <div className="rounded-lg border border-zinc-200 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Reviewer note
                  </p>
                  <p className="mt-2 text-sm leading-6 text-zinc-700">
                    {request.decisionReason}
                  </p>
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function DocumentDiffTabs({
  current,
  proposed,
}: {
  current: unknown | null;
  proposed: unknown;
}) {
  const [tab, setTab] = useState<'current' | 'proposed'>('proposed');
  const tabsId = useId();
  return (
    <div>
      <div
        aria-label="Snapshot comparison"
        className="grid grid-cols-2 border-b bg-white p-1"
        role="tablist"
      >
        {(['current', 'proposed'] as const).map((value) => {
          const selected = tab === value;
          return (
            <button
              aria-controls={`${tabsId}-${value}-panel`}
              aria-selected={selected}
              className={cn(
                'rounded-md px-3 py-2 text-xs font-semibold capitalize transition-colors',
                selected
                  ? value === 'proposed'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-zinc-100 text-zinc-900'
                  : 'text-zinc-500 hover:bg-zinc-50 hover:text-zinc-800'
              )}
              id={`${tabsId}-${value}-tab`}
              key={value}
              onClick={() => setTab(value)}
              role="tab"
              type="button"
            >
              {value}
            </button>
          );
        })}
      </div>
      <div
        aria-labelledby={`${tabsId}-${tab}-tab`}
        id={`${tabsId}-${tab}-panel`}
        role="tabpanel"
      >
        <DocumentPreview
          proposed={tab === 'proposed'}
          value={tab === 'proposed' ? proposed : current}
        />
      </div>
    </div>
  );
}

function DocumentPreview({
  value,
  proposed = false,
}: {
  value: unknown | null;
  proposed?: boolean;
}) {
  return (
    <div
      className={cn(
        'border-b p-4 last:border-b-0',
        proposed && 'bg-emerald-50/40'
      )}
    >
      {value === null ? (
        <p className="text-sm text-zinc-500">
          Nothing is published yet.
        </p>
      ) : (
        <pre
          className={cn(
            'max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md bg-zinc-950 p-3 text-xs leading-5 text-zinc-100',
            proposed && 'ring-1 ring-emerald-100'
          )}
        >
          {formatDocument(value)}
        </pre>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-zinc-50 p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </div>
  );
}

function DistributorLogo({
  name,
  brandColor,
}: {
  name: string;
  brandColor: string | null;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full text-white shadow-sm"
        style={{ backgroundColor: brandColor ?? '#71717a' }}
      >
        <Building2 aria-hidden="true" className="size-4" />
      </span>
      <span className="font-medium text-zinc-900">{name}</span>
    </div>
  );
}

async function decideConfiguration(
  request: ConfigurationModerationRequest,
  decision: 'approve' | 'reject',
  reason: string
) {
  const response = await fetch(
    `/api/v1/distributors/${request.distributorId}/configuration/moderation/${request.id}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Request-ID': crypto.randomUUID(),
      },
      body: JSON.stringify({ decision, reason }),
    }
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      body?.error?.message ??
        'The configuration decision could not be recorded.'
    );
  }
}

async function decideSite(
  request: SiteModerationRequest,
  decision: 'approve' | 'reject',
  reason: string
) {
  const requestId = crypto.randomUUID();
  const expectedStatus =
    decision === 'approve' ? 'approved' : 'changes_requested';
  try {
    const response = await fetch(
      `/api/v1/sites/${request.siteId}/moderation-submissions/${request.id}/decision`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': requestId,
          'x-request-id': requestId,
        },
        body: JSON.stringify({
          distributorOrganizationId: request.distributorId,
          decision:
            decision === 'approve' ? 'approve' : 'request_changes',
          ...(reason ? { reason } : {}),
        }),
      }
    );
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(
        `${body?.error?.message ?? 'The site decision could not be recorded.'}${
          body?.error?.requestId
            ? ` (request ${body.error.requestId})`
            : ''
        }`
      );
    }
  } catch (error) {
    const response = await fetch(
      `/api/v1/sites/${request.siteId}/moderation-submissions?organizationId=${request.distributorId}&audience=agency`,
      { cache: 'no-store' }
    ).catch(() => null);
    const result =
      response?.ok
        ? ((await response.json()) as {
            items: Array<{ id: string; status: string }>;
          })
        : null;
    if (
      result?.items.some(
        (submission) =>
          submission.id === request.id &&
          submission.status === expectedStatus
      )
    ) {
      return;
    }
    throw error;
  }
}

function requestTitle(request: ModerationRequest) {
  return request.source === 'site'
    ? `Landing page update · Revision ${request.sourceDraftRevision}`
    : `${formatKind(request.configurationKind)} · Version ${request.version}`;
}

function requestType(request: ModerationRequest) {
  return request.source === 'site'
    ? 'Landing page'
    : formatKind(request.configurationKind);
}

function requestField(request: ModerationRequest) {
  return request.source === 'site'
    ? 'Distributor site'
    : `${formatKind(request.configurationKind)} configuration`;
}

function requestSummary(request: ModerationRequest) {
  return request.source === 'site'
    ? 'Review the exact immutable site snapshot before the Distributor publishes it.'
    : `Review the submitted ${formatKind(
        request.configurationKind
      ).toLowerCase()} configuration against the currently published version.`;
}

function submissionDetails(request: ModerationRequest) {
  return request.source === 'site'
    ? `Site draft revision ${request.sourceDraftRevision}. Approval compiles this exact submitted snapshot, not a later working draft.`
    : `Immutable configuration version ${request.version}. The content hash below identifies the exact submitted revision.`;
}

function formatKind(value: string) {
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatDocument(value: unknown) {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}
