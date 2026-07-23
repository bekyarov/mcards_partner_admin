import { redirect } from 'next/navigation';
import { AmberOperationsDashboard } from '@/components/admin/amber-operations-dashboard';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadAmberOperationsDashboard } from '@/modules/platform-operations';

export default async function PlatformOperationsPage() {
  const session = await getSession();
  if (!session) redirect('/');
  const model = await loadAmberOperationsDashboard(db, {
    userId: session.user.id,
    requestId: crypto.randomUUID(),
  });
  return (
    <main className="px-4 py-10">
      <div className="mx-auto max-w-7xl">
        <p className="text-sm font-medium text-teal-700">Amber control plane</p>
        <h1 className="mt-1 text-3xl font-semibold">Operations dashboard</h1>
        <p className="mb-8 mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
          Mapping health, jobs, access reviews, invitations, transfers, audit,
          and launch readiness from locally authorized production records.
        </p>
        <AmberOperationsDashboard model={model} />
      </div>
    </main>
  );
}
