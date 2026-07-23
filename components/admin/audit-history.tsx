type Model = {
  events: {
    id: string;
    actorType: string;
    actorUserId: string | null;
    accessPath: string;
    action: string;
    targetType: string;
    targetId: string;
    requestId: string;
    occurredAt: string;
  }[];
};

export function AuditHistory({ model }: { model: Model }) {
  return (
    <section className="overflow-hidden rounded-lg border bg-white shadow-sm">
      <div className="border-b px-5 py-4">
        <h2 className="font-semibold">Privileged activity</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Append-only local evidence with actor, access path, target, and
          correlation ID. Sensitive before/after payloads are not projected here.
        </p>
      </div>
      <div className="divide-y">
        {model.events.map((event) => (
          <article
            className="grid gap-2 px-5 py-4 text-sm lg:grid-cols-[180px_minmax(0,1fr)_minmax(0,1fr)]"
            key={event.id}
          >
            <time className="text-zinc-500" dateTime={event.occurredAt}>
              {new Date(event.occurredAt).toLocaleString()}
            </time>
            <div>
              <p className="font-medium">{event.action}</p>
              <p className="text-xs text-zinc-500">
                {event.actorType} · {event.accessPath}
              </p>
            </div>
            <div className="min-w-0 text-xs text-zinc-500">
              <p className="truncate">
                {event.targetType}:{event.targetId}
              </p>
              <p className="truncate">request {event.requestId}</p>
            </div>
          </article>
        ))}
        {!model.events.length ? (
          <p className="px-5 py-10 text-center text-sm text-zinc-500">
            No privileged activity recorded for this organization.
          </p>
        ) : null}
      </div>
    </section>
  );
}
