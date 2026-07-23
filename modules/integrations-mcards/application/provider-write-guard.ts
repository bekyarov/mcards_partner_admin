import { and, eq, ne } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import { distributorTransfers } from '@/modules/organizations/infrastructure/db/schema';

export class ProviderWritesBlockedError extends Error {
  constructor(
    message = 'Provider writes are blocked while governance reconciliation is unresolved'
  ) {
    super(message);
    this.name = 'ProviderWritesBlockedError';
  }
}

export async function assertProviderWritesAllowed(
  database: Database | DatabaseTransaction,
  distributorOrganizationId: string
) {
  const unresolved = await database
    .select({ id: distributorTransfers.id })
    .from(distributorTransfers)
    .where(
      and(
        eq(
          distributorTransfers.distributorOrganizationId,
          distributorOrganizationId
        ),
        eq(distributorTransfers.status, 'completed'),
        ne(distributorTransfers.reconciliationStatus, 'resolved'),
        eq(distributorTransfers.providerWritesBlocked, true)
      )
    )
    .limit(1);
  if (unresolved[0]) throw new ProviderWritesBlockedError();
}
