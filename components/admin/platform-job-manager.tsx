'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { loadPlatformJobDiagnostics } from '@/modules/platform-operations';

type Jobs = Awaited<ReturnType<typeof loadPlatformJobDiagnostics>>;

async function command(url: string, body: unknown) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
      'X-Request-ID': crypto.randomUUID(),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error('job_operation_failed');
}

export function PlatformJobManager({ jobs }: { jobs: Jobs }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reason, setReason] = useState(
    'Operator verified the failure cause and idempotency boundary.'
  );
  function run(label: string, operation: () => Promise<void>) {
    startTransition(async () => {
      try {
        await operation();
        toast.success(label);
        router.refresh();
      } catch {
        toast.error(`${label} failed`);
      }
    });
  }
  return (
    <div className="grid gap-6">
      <section className="rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="font-semibold">Recovery controls</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Reasons are immutable audit evidence. Retry only after checking
          downstream idempotency and authoritative read-back.
        </p>
        <div className="mt-4 flex flex-col gap-3 md:flex-row">
          <Input
            aria-label="Recovery reason"
            onChange={(event) => setReason(event.target.value)}
            value={reason}
          />
          <Button
            disabled={pending || reason.trim().length < 8}
            onClick={() =>
              run('Expired leases recovered', () =>
                command('/api/v1/platform/jobs/recovery', { reason })
              )
            }
            variant="outline"
          >
            Recover expired leases
          </Button>
        </div>
      </section>
      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="border-b px-5 py-4">
          <h2 className="font-semibold">Recent jobs</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Payload values are intentionally omitted from this console.
          </p>
        </div>
        <div className="divide-y">
          {jobs.map((job) => (
            <div
              className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1.2fr)_120px_160px_auto] lg:items-center"
              key={job.id}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{job.type}</p>
                <p className="truncate text-xs text-zinc-500">
                  {job.aggregateType}:{job.aggregateId}
                </p>
              </div>
              <span className="text-sm capitalize">{job.status.replace('_', ' ')}</span>
              <div className="text-xs text-zinc-500">
                <p>
                  Attempts {job.attemptCount}/{job.maxAttempts}
                </p>
                <p>{job.lastErrorCode ?? 'No error'}</p>
              </div>
              {job.status === 'dead_letter' ? (
                <Button
                  disabled={pending || reason.trim().length < 8}
                  onClick={() =>
                    run('Job queued for retry', () =>
                      command(`/api/v1/platform/jobs/${job.id}/retry`, {
                        reason,
                        additionalAttempts: 3,
                      })
                    )
                  }
                  size="sm"
                  variant="outline"
                >
                  Retry
                </Button>
              ) : null}
            </div>
          ))}
          {!jobs.length ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500">
              No jobs recorded.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
