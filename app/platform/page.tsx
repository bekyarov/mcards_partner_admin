import { notFound, redirect } from 'next/navigation';
import { PlatformIdentityOrganizationManagement } from '@/components/admin/platform-identity-organization-management';
import { PlatformDistributorConnections } from '@/components/admin/platform-distributor-connections';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { hasPlatformPermission, loadPlatformUserManagement } from '@/modules/identity-access';
import {
  ensureEnvironmentUatConnection,
  loadPlatformMCardsManagement,
} from '@/modules/integrations-mcards';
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
  const [
    organizations,
    model,
    canReadIntegrations,
    canManageIntegrations,
  ] =
    await Promise.all([
      loadPlatformOrganizations(db, { userId: session.user.id, requestId }),
      loadPlatformUserManagement(db, { userId: session.user.id, requestId }),
      hasPlatformPermission(db, {
        userId: session.user.id,
        permissionKey: 'platform.integrations.read',
      }),
      hasPlatformPermission(db, {
        userId: session.user.id,
        permissionKey: 'platform.integrations.manage',
      }),
    ]);
  if (canManageIntegrations) {
    await ensureEnvironmentUatConnection(db, {
      userId: session.user.id,
      requestId: crypto.randomUUID(),
    });
  }
  const mCardsModel = canReadIntegrations
    ? await loadPlatformMCardsManagement(db, {
        userId: session.user.id,
        requestId: crypto.randomUUID(),
      })
    : null;
  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10">
      <div className="mx-auto max-w-7xl">
        <PlatformIdentityOrganizationManagement
          distributorConnections={
            mCardsModel ? (
              <PlatformDistributorConnections
                canManage={canManageIntegrations}
                connections={mCardsModel.connections
                  .filter(
                    (connection) =>
                      connection.environment === 'uat' &&
                      connection.status === 'active'
                  )
                  .map(({ id, name, apiBaseUrl }) => ({
                    id,
                    name,
                    apiBaseUrl,
                  }))}
                distributors={organizations
                  .filter(
                    (organization) => organization.type === 'distributor'
                  )
                  .map(({ id, name, status }) => ({ id, name, status }))}
              />
            ) : null
          }
          organizations={organizations}
          model={model}
        />
      </div>
    </main>
  );
}
