import { sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  RequestAccessDeniedError,
  type AuthorizationDecision,
} from '../domain/authorization';
import {
  findCurrentPlatformMembership,
  loadPlatformAuthorizationGrant,
} from '../infrastructure/db/queries';

export async function authorizePlatformPermission(
  transaction: DatabaseTransaction,
  input: { userId: string; permissionKey: string; requestId: string }
): Promise<AuthorizationDecision> {
  await transaction.execute(sql`
    select
      set_config('app.user_id', ${input.userId}, true),
      set_config('app.selected_organization_id', '', true),
      set_config('app.request_id', ${input.requestId}, true),
      set_config('app.access_path', 'platform', true)
  `);
  const membership = await findCurrentPlatformMembership(
    transaction,
    input.userId
  );
  if (!membership) throw new RequestAccessDeniedError();
  const grant = await loadPlatformAuthorizationGrant(
    transaction,
    membership.membershipId
  );
  if (!grant.permissionKeys.includes(input.permissionKey)) {
    throw new RequestAccessDeniedError(
      `Platform permission ${input.permissionKey} is not granted`
    );
  }
  return {
    allowed: true,
    permissionKey: input.permissionKey,
    path: 'platform',
    membershipId: membership.membershipId,
    membershipOrganizationId: '',
    governingPartnerOrganizationId: null,
    governanceRelationshipId: null,
    assignabilityRank: grant.maxAssignabilityRank,
  };
}

export async function withAuthorizedPlatformRequest<T>(
  database: Database,
  input: { userId: string; permissionKey: string; requestId: string },
  operation: (args: {
    transaction: DatabaseTransaction;
    decision: AuthorizationDecision;
  }) => Promise<T>
) {
  return database.transaction(async (transaction) => {
    const decision = await authorizePlatformPermission(transaction, input);
    return operation({ transaction, decision });
  }, { isolationLevel: 'repeatable read' });
}

export async function hasPlatformPermission(
  database: Database,
  input: { userId: string; permissionKey: string }
) {
  try {
    await database.transaction(
      (transaction) =>
        authorizePlatformPermission(transaction, {
          ...input,
          requestId: crypto.randomUUID(),
        }),
      { accessMode: 'read only', isolationLevel: 'repeatable read' }
    );
    return true;
  } catch (error) {
    if (error instanceof RequestAccessDeniedError) return false;
    throw error;
  }
}
