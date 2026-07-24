export function AdminRouteLoading() {
  return (
    <div aria-label="Loading dashboard page" aria-live="polite" role="status">
      <div className="mb-6 space-y-3">
        <div className="h-9 w-56 animate-pulse rounded-md bg-zinc-200" />
        <div className="h-4 w-full max-w-2xl animate-pulse rounded bg-zinc-200" />
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            className="h-28 animate-pulse rounded-lg border border-[var(--app-border)] bg-[var(--app-card-bg)]"
            key={index}
          />
        ))}
      </div>
      <div className="mt-6 h-72 animate-pulse rounded-lg border border-[var(--app-border)] bg-[var(--app-card-bg)]" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
