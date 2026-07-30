import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PlatformMCardsManagement } from '@/components/admin/platform-mcards-management';
import { PlatformProviderTopology } from '@/components/admin/platform-provider-topology';
import { PlatformAdminFeatureConsole } from '@/components/admin/platform-admin-feature-console';
import { PlatformGatedProviderIntents } from '@/components/admin/platform-gated-provider-intents';
import { PlatformSyncConsole } from '@/components/admin/platform-sync-console';
import { PlatformWebhookControl } from '@/components/admin/platform-webhook-control';
import { MCardsLogo } from '@/components/shared/mcards-logo';
import { Button } from '@/components/ui/button';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  ensureEnvironmentUatConnection,
  loadPlatformMCardsManagement,
} from '@/modules/integrations-mcards';
import { hasPlatformPermission } from '@/modules/identity-access';

export default async function PlatformMCardsPage() {
  const session = await getSession();
  if (!session) redirect('/');
  const allowed = await hasPlatformPermission(db, {
    userId: session.user.id,
    permissionKey: 'platform.integrations.read',
  });
  if (!allowed) notFound();
  const canManage = await hasPlatformPermission(db, {
    userId: session.user.id,
    permissionKey: 'platform.integrations.manage',
  });
  if (canManage) {
    await ensureEnvironmentUatConnection(db, {
      userId: session.user.id,
      requestId: crypto.randomUUID(),
    });
  }
  const model = await loadPlatformMCardsManagement(db, {
    userId: session.user.id,
    requestId: crypto.randomUUID(),
  });
  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <MCardsLogo className="h-7 w-[138px]" color="currentColor" />
          <Button asChild variant="outline"><Link href="/workspaces">Workspaces</Link></Button>
        </div>
        <div className="mb-8">
          <p className="text-sm font-medium text-zinc-500">Platform operations</p>
          <h1 className="mt-1 text-3xl font-semibold text-zinc-950">mCards mappings and go-live</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">Configure server-only connections, map manually provisioned resources, validate them, and enable local Distributor access.</p>
        </div>
        <PlatformMCardsManagement model={model} />
        <PlatformProviderTopology model={model} />
        <PlatformAdminFeatureConsole model={model} />
        <PlatformGatedProviderIntents />
        <PlatformWebhookControl canManage={canManage} model={model} />
        <PlatformSyncConsole model={model} />
      </div>
    </main>
  );
}
