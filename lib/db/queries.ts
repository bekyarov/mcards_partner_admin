import { eq } from 'drizzle-orm';
import { db } from './index';
import { users } from './schema';

export async function getUser(userId: string) {
  return db.query.users.findFirst({
    where: eq(users.id, userId),
  });
}

export async function getUserByMCardsId(mcardCardholderId: string) {
  return db.query.users.findFirst({
    where: eq(users.mcardCardholderId, mcardCardholderId),
  });
}
