import { redirect } from 'next/navigation';
import { WorkspaceChooser } from '@/components/auth/workspace-chooser';
import { MCardsLogo } from '@/components/shared/mcards-logo';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { listAccessibleWorkspaces } from '@/modules/identity-access/application/accessible-workspaces';
import { hasPlatformPermission } from '@/modules/identity-access/application/platform-authorization';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default async function WorkspacesPage({
  searchParams,
}: {
  searchParams: Promise<{ portal?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect('/');

  const params = await searchParams;
  const requestedType =
    params.portal === 'distributor' ? 'distributor' : 'partner';
  const allWorkspaces = await listAccessibleWorkspaces(db, session.user.id);
  const requestedWorkspaces = allWorkspaces.filter(
    ({ type }) => type === requestedType
  );
  const workspaces =
    requestedWorkspaces.length > 0 ? requestedWorkspaces : allWorkspaces;
  const canCreatePartner = await hasPlatformPermission(db, {
    userId: session.user.id,
    permissionKey: 'platform.organizations.manage',
  });
  const canUseSupportAccess = await hasPlatformPermission(db, {
    userId: session.user.id,
    permissionKey: 'platform.support.request_elevation',
  });
  const canOverrideTransfers = await hasPlatformPermission(db, {
    userId: session.user.id,
    permissionKey: 'platform.governance.override_transfer',
  });
  const canManageMCards = await hasPlatformPermission(db, {
    userId: session.user.id,
    permissionKey: 'platform.integrations.read',
  });

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <MCardsLogo className="mb-8 h-7 w-[138px]" color="currentColor" />
        <section className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold text-zinc-950">
            Choose a workspace
          </h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            Your role and permissions are evaluated independently in each
            organization.
          </p>
          <div className="mt-6">
            {workspaces.length > 0 ? (
              <WorkspaceChooser workspaces={workspaces} />
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                Your account does not have an active organization membership.
                Ask an administrator to invite you or restore your access.
              </div>
            )}
          </div>
          {canCreatePartner ? (
            <Button asChild className="mt-5" variant="outline">
              <Link href="/platform">Platform operations</Link>
            </Button>
          ) : null}
          {canUseSupportAccess ? (
            <Button asChild className="ml-2 mt-5" variant="outline">
              <Link href="/platform/access">Support elevation</Link>
            </Button>
          ) : null}
          {canOverrideTransfers ? (
            <Button asChild className="ml-2 mt-5" variant="outline">
              <Link href="/platform/transfers">Transfer control</Link>
            </Button>
          ) : null}
          {canManageMCards ? (
            <Button asChild className="ml-2 mt-5" variant="outline">
              <Link href="/platform/mcards">mCards operations</Link>
            </Button>
          ) : null}
        </section>
      </div>
    </main>
  );
}
