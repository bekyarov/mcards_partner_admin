import { cache } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import {
  isDatabaseConnectivityError,
  SessionIdentityUnavailableError,
} from '@/lib/auth/session-errors';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';

const loadSession = cache(async () => {
  let session: Awaited<ReturnType<typeof auth.api.getSession>>;
  try {
    session = await auth.api.getSession({
      headers: await headers(),
    });
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      throw new SessionIdentityUnavailableError(error);
    }
    throw error;
  }
  if (!session) return null;
  let identity: Array<{ status: string }>;
  try {
    identity = await db
      .select({ status: users.identityStatus })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1);
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      throw new SessionIdentityUnavailableError(error);
    }
    throw error;
  }
  return identity[0]?.status === 'active' ? session : null;
});

export async function getSession() {
  return loadSession();
}

export async function requireSession() {
  const session = await getSession();
  if (!session) {
    redirect('/?error=Please+sign+in+to+continue.');
  }
  return session;
}
