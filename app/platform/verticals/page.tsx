import { notFound } from 'next/navigation';
import { PlatformVerticalManagement } from '@/components/admin/platform-vertical-management';
import { requireSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { hasPlatformPermission } from '@/modules/identity-access';
import { loadPlatformVerticalManagement } from '@/modules/organizations';

export default async function PlatformVerticalsPage() {
  const session = await requireSession();
  const [canRead, canManage, canPublish, canRollout] = await Promise.all([
    hasPlatformPermission(db, {
      userId: session.user.id,
      permissionKey: 'platform.verticals.read',
    }),
    hasPlatformPermission(db, {
      userId: session.user.id,
      permissionKey: 'platform.verticals.manage',
    }),
    hasPlatformPermission(db, {
      userId: session.user.id,
      permissionKey: 'platform.verticals.publish',
    }),
    hasPlatformPermission(db, {
      userId: session.user.id,
      permissionKey: 'platform.verticals.rollout',
    }),
  ]);
  if (!canRead) notFound();
  const model = await loadPlatformVerticalManagement(db, {
    userId: session.user.id,
    requestId: crypto.randomUUID(),
  });
  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6">
          <p className="text-sm font-medium text-zinc-500">
            Experience architecture
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            Vertical catalog
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
            Manage versioned Distributor terminology, navigation, experience
            profiles, and recommended defaults. Publication does not change
            existing assignments until an explicit rollout.
          </p>
        </div>
        <PlatformVerticalManagement
          permissions={{ canManage, canPublish, canRollout }}
          verticals={model.verticals}
        />
      </div>
    </main>
  );
}
