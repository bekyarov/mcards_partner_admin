import { headers } from 'next/headers';
import { eq } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';

export async function getSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (!session) return null;
  const identity = await db
    .select({ status: users.identityStatus })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  return identity[0]?.status === 'active' ? session : null;
}

export async function requireSession() {
  const session = await getSession();
  if (!session) {
    throw new Error('Unauthorized');
  }
  return session;
}
