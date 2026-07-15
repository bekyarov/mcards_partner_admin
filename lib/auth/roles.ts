import { getSession } from './get-session';
import { isAdmin } from '@/lib/db/schema';

export async function requireAdmin() {
  const session = await getSession();
  if (!session || !isAdmin(session.user)) {
    throw new Error('Forbidden: Admin access required');
  }
  return session;
}
