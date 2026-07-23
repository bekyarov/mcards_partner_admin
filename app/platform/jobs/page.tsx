import { redirect } from 'next/navigation';
import { PlatformJobManager } from '@/components/admin/platform-job-manager';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadPlatformJobDiagnostics } from '@/modules/platform-operations';

export default async function PlatformJobsPage() {
  const session = await getSession();
  if (!session) redirect('/');
  const jobs = await loadPlatformJobDiagnostics(db, {
    userId: session.user.id,
    requestId: crypto.randomUUID(),
  });
  return (
    <main className="px-4 py-10">
      <div className="mx-auto max-w-6xl">
        <p className="text-sm font-medium text-teal-700">Platform operations</p>
        <h1 className="mt-1 text-3xl font-semibold">Background jobs</h1>
        <p className="mb-8 mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Inspect attempts, recover expired leases, and retry dead-letter work
          without erasing history.
        </p>
        <PlatformJobManager jobs={jobs} />
      </div>
    </main>
  );
}
