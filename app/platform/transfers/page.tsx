import { redirect } from 'next/navigation';
import { PlatformTransferManager } from '@/components/admin/platform-transfer-manager';
import { MCardsLogo } from '@/components/shared/mcards-logo';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadPlatformTransferManagement } from '@/modules/organizations';

export default async function PlatformTransfersPage() {
  const session = await getSession();
  if (!session) redirect('/');
  const model = await loadPlatformTransferManagement(db, {
    userId: session.user.id,
    requestId: crypto.randomUUID(),
  });
  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10">
      <div className="mx-auto max-w-6xl">
        <MCardsLogo className="mb-8 h-7 w-[138px]" color="currentColor" />
        <PlatformTransferManager model={model} />
      </div>
    </main>
  );
}
