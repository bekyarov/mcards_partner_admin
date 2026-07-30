import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MCardsLogo } from '@/components/shared/mcards-logo';
import { Button } from '@/components/ui/button';
import { requireSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { hasPlatformPermission } from '@/modules/identity-access';

const navigation = [
  {
    label: 'Operations',
    href: '/platform/operations',
    permission: 'platform.audit.read',
  },
  {
    label: 'Organizations',
    href: '/platform',
    permission: 'platform.users.read',
  },
  {
    label: 'Verticals',
    href: '/platform/verticals',
    permission: 'platform.verticals.read',
  },
  {
    label: 'mCards',
    href: '/platform/mcards',
    permission: 'platform.integrations.read',
  },
  {
    label: 'Transfers',
    href: '/platform/transfers',
    permission: 'platform.governance.read',
  },
  {
    label: 'Access',
    href: '/platform/access',
    permission: 'platform.support.request_elevation',
  },
] as const;

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  const decisions = await Promise.all(
    navigation.map(async (item) => ({
      ...item,
      allowed: await hasPlatformPermission(db, {
        userId: session.user.id,
        permissionKey: item.permission,
      }),
    }))
  );
  const visible = decisions.filter(({ allowed }) => allowed);
  if (!visible.length) redirect('/workspaces');
  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
          <MCardsLogo className="mr-3 h-6 w-[120px]" color="currentColor" />
          <nav aria-label="Platform operations" className="flex flex-wrap gap-1">
            {visible.map((item) => (
              <Button asChild key={item.href} size="sm" variant="ghost">
                <Link href={item.href}>{item.label}</Link>
              </Button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm text-zinc-500">
            <span className="hidden sm:inline">{session.user.email}</span>
            <Button asChild size="sm" variant="outline">
              <Link href="/workspaces">Workspaces</Link>
            </Button>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
