import { notFound, redirect } from 'next/navigation';
import { PlatformIdentityOrganizationManagement } from '@/components/admin/platform-identity-organization-management';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { hasPlatformPermission, loadPlatformUserManagement } from '@/modules/identity-access';
import { loadPlatformOrganizations } from '@/modules/organizations';

export default async function PlatformOperationsPage() {
  const session = await getSession();
  if (!session) redirect('/');
  const allowed = await hasPlatformPermission(db, {
    userId: session.user.id,
    permissionKey: 'platform.users.read',
  });
  if (!allowed) notFound();
  const requestId = crypto.randomUUID();
  const [organizations, model] = await Promise.all([
    loadPlatformOrganizations(db, { userId: session.user.id, requestId }),
    loadPlatformUserManagement(db, { userId: session.user.id, requestId }),
  ]);
  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10">
      <div className="mx-auto max-w-7xl">
        <PlatformIdentityOrganizationManagement organizations={organizations} model={model} />
      </div>
    </main>
  );
}
