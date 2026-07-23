import { notFound, redirect } from 'next/navigation';
import { CreatePartnerForm } from '@/components/admin/create-partner-form';
import { MCardsLogo } from '@/components/shared/mcards-logo';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { hasPlatformPermission } from '@/modules/identity-access';

export default async function NewPartnerOrganizationPage() {
  const session = await getSession();
  if (!session) redirect('/');
  const allowed = await hasPlatformPermission(db, {
    userId: session.user.id,
    permissionKey: 'platform.organizations.manage',
  });
  if (!allowed) notFound();

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-12">
      <div className="mx-auto max-w-xl">
        <MCardsLogo className="mb-8 h-7 w-[138px]" color="currentColor" />
        <section className="rounded-xl border bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold">Create Partner organization</h1>
          <p className="mb-6 mt-2 text-sm leading-6 text-zinc-600">
            This platform operation creates the tenant and sends its initial
            owner a secure, audited invitation.
          </p>
          <CreatePartnerForm />
        </section>
      </div>
    </main>
  );
}
