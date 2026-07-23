import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BriefcaseBusiness,
  Cable,
  ClipboardCheck,
  History,
  Mail,
  Rocket,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { loadAmberOperationsDashboard } from '@/modules/platform-operations';

type Model = Awaited<ReturnType<typeof loadAmberOperationsDashboard>>;

const panels: {
  key: keyof Model['counts'];
  label: string;
  href: string;
  icon: typeof Activity;
}[] = [
  { key: 'connections', label: 'Connection health', href: '/platform/mcards', icon: Cable },
  { key: 'mappings', label: 'Mapping state', href: '/platform/mcards', icon: Activity },
  { key: 'launches', label: 'Launch readiness', href: '/platform/mcards', icon: Rocket },
  { key: 'jobs', label: 'Background jobs', href: '/platform/jobs', icon: BriefcaseBusiness },
  { key: 'accessReviews', label: 'Access reviews', href: '/platform', icon: ClipboardCheck },
  { key: 'invitations', label: 'Invitations', href: '/platform', icon: Mail },
  { key: 'transfers', label: 'Transfers', href: '/platform/transfers', icon: History },
];

export function AmberOperationsDashboard({ model }: { model: Model }) {
  return (
    <div className="grid gap-8">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {panels
          .filter(({ key }) => key !== 'jobs' || model.canManageJobs)
          .map(({ key, label, href, icon: Icon }) => {
            const values = model.counts[key];
            const total = values.reduce((sum, item) => sum + item.count, 0);
            return (
              <article className="rounded-xl border bg-white p-5 shadow-sm" key={key}>
                <div className="flex items-start justify-between gap-3">
                  <span className="grid size-9 place-items-center rounded-lg bg-zinc-100">
                    <Icon className="size-4" />
                  </span>
                  <Button asChild size="icon-sm" variant="ghost">
                    <Link aria-label={`Open ${label}`} href={href}>
                      <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                </div>
                <p className="mt-4 text-sm text-zinc-500">{label}</p>
                <p className="mt-1 text-2xl font-semibold">{total}</p>
                <p className="mt-2 text-xs leading-5 text-zinc-500">
                  {values.length
                    ? values
                        .map(({ status, count }) => `${status}: ${count}`)
                        .join(' · ')
                    : 'No records'}
                </p>
              </article>
            );
          })}
      </section>

      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="border-b px-5 py-4">
          <h2 className="font-semibold">Recent privileged audit activity</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Append-only local evidence. Provider logs do not replace this record.
          </p>
        </div>
        <div className="divide-y">
          {model.recentAudit.map((event) => (
            <div
              className="grid gap-2 px-5 py-3 text-sm md:grid-cols-[170px_minmax(0,1fr)_minmax(0,1fr)]"
              key={event.id}
            >
              <time className="text-zinc-500" dateTime={event.occurredAt}>
                {new Date(event.occurredAt).toLocaleString()}
              </time>
              <div>
                <p className="font-medium">{event.action}</p>
                <p className="text-xs text-zinc-500">{event.actorType}</p>
              </div>
              <div className="min-w-0 text-xs text-zinc-500">
                <p className="truncate">
                  {event.targetType}:{event.targetId}
                </p>
                <p className="truncate">request {event.requestId}</p>
              </div>
            </div>
          ))}
          {!model.recentAudit.length ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500">
              No audit events recorded.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
