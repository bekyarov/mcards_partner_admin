import { redirect } from 'next/navigation';
import { SupportElevationManager } from '@/components/admin/support-elevation-manager';
import { MCardsLogo } from '@/components/shared/mcards-logo';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadSupportElevationManagement } from '@/modules/identity-access';

export default async function PlatformAccessPage() {
  const session = await getSession();
  if (!session) redirect('/');
  const model = await loadSupportElevationManagement(db, {
    userId: session.user.id,
    requestId: crypto.randomUUID(),
  });
  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10">
      <div className="mx-auto max-w-5xl">
        <MCardsLogo className="mb-8 h-7 w-[138px]" color="currentColor" />
        <SupportElevationManager model={model} />
      </div>
    </main>
  );
}
