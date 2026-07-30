export default function ExactSitePreviewLoading() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-slate-950">
      <section className="w-full max-w-[420px] rounded-[18px] border border-slate-200 bg-white p-7 text-center shadow-[0_18px_48px_rgba(15,23,42,0.08)]">
        <div
          aria-hidden="true"
          className="mx-auto mb-[18px] size-[30px] animate-spin rounded-full border-[3px] border-slate-200 border-t-slate-950 motion-reduce:animate-none"
        />
        <h1 className="text-xl font-semibold leading-tight">
          Loading your preview
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-500">
          Rendering the exact saved revision.
        </p>
      </section>
    </main>
  );
}
