import { and, eq, sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import { findCurrentGoverningPartner } from '@/modules/organizations/infrastructure/db/queries';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import {
  authorizePermission,
  RequestAccessDeniedError,
  type AuthorizationDecision,
  type RequestAccessGrant,
  type RequestContext,
} from '../domain/authorization';
import {
  findCurrentDirectMembership,
  findCurrentPlatformMembership,
  loadActiveSupportElevation,
  loadMembershipAuthorizationGrant,
  loadPlatformAuthorizationGrant,
  membershipScopeIncludesDistributor,
} from '../infrastructure/db/queries';

async function buildDirectGrant(
  transaction: DatabaseTransaction,
  userId: string,
  organizationId: string
): Promise<RequestAccessGrant | null> {
  const membership = await findCurrentDirectMembership(
    transaction,
    userId,
    organizationId
  );

  if (!membership) return null;

  const authorization = await loadMembershipAuthorizationGrant(
    transaction,
    membership.membershipId
  );

  if (!authorization.accessScopeType) return null;

  return {
    path: 'direct',
    membershipId: membership.membershipId,
    membershipOrganizationId: membership.organizationId,
    roleTemplateIds: authorization.roleTemplateIds,
    roleTemplateKeys: authorization.roleTemplateKeys,
    permissionKeys: authorization.permissionKeys,
    maxAssignabilityRank: authorization.maxAssignabilityRank,
    accessScopeType: authorization.accessScopeType,
    governingPartnerOrganizationId: null,
    governanceRelationshipId: null,
  };
}

async function buildInheritedGrant(
  transaction: DatabaseTransaction,
  userId: string,
  distributorOrganizationId: string
): Promise<RequestAccessGrant | null> {
  const governance = await findCurrentGoverningPartner(
    transaction,
    distributorOrganizationId
  );

  if (!governance) return null;

  const membership = await findCurrentDirectMembership(
    transaction,
    userId,
    governance.partnerOrganizationId
  );

  if (!membership) return null;

  const authorization = await loadMembershipAuthorizationGrant(
    transaction,
    membership.membershipId
  );

  const inScope =
    authorization.accessScopeType === 'all_governed' ||
    (authorization.accessScopeType === 'selected_distributors' &&
      (await membershipScopeIncludesDistributor(
        transaction,
        membership.membershipId,
        distributorOrganizationId
      )));

  if (!inScope || !authorization.accessScopeType) return null;

  return {
    path: 'inherited',
    membershipId: membership.membershipId,
    membershipOrganizationId: membership.organizationId,
    roleTemplateIds: authorization.roleTemplateIds,
    roleTemplateKeys: authorization.roleTemplateKeys,
    permissionKeys: authorization.permissionKeys,
    maxAssignabilityRank: authorization.maxAssignabilityRank,
    accessScopeType: authorization.accessScopeType,
    governingPartnerOrganizationId: governance.partnerOrganizationId,
    governanceRelationshipId: governance.relationshipId,
  };
}

async function buildPlatformGrant(
  transaction: DatabaseTransaction,
  userId: string,
  selectedOrganizationId: string
): Promise<RequestAccessGrant | null> {
  const membership = await findCurrentPlatformMembership(transaction, userId);
  if (!membership) return null;
  const authorization = await loadPlatformAuthorizationGrant(
    transaction,
    membership.membershipId
  );
  const elevation = await loadActiveSupportElevation(
    transaction,
    userId,
    selectedOrganizationId
  );
  if (authorization.roleTemplateIds.length === 0) return null;
  return {
    path: 'platform',
    membershipId: membership.membershipId,
    membershipOrganizationId: selectedOrganizationId,
    roleTemplateIds: authorization.roleTemplateIds,
    roleTemplateKeys: elevation
      ? [...authorization.roleTemplateKeys, `support_elevation_${elevation.profile}`]
      : authorization.roleTemplateKeys,
    permissionKeys: [
      ...new Set([
        ...authorization.permissionKeys,
        ...(elevation?.permissionKeys ?? []),
      ]),
    ].sort(),
    maxAssignabilityRank: Math.max(
      authorization.maxAssignabilityRank,
      elevation?.assignabilityRank ?? -1
    ),
    accessScopeType: 'organization_only',
    governingPartnerOrganizationId: null,
    governanceRelationshipId: null,
  };
}

async function setBaseDatabaseContext(
  transaction: DatabaseTransaction,
  input: {
    userId: string;
    selectedOrganizationId: string;
    requestId?: string;
  }
) {
  await transaction.execute(sql`
    select
      set_config('app.user_id', ${input.userId}, true),
      set_config('app.selected_organization_id', ${input.selectedOrganizationId}, true),
      set_config('app.request_id', ${input.requestId ?? ''}, true)
  `);
}

export async function applyAuthorizationDecisionToTransaction(
  transaction: DatabaseTransaction,
  decision: AuthorizationDecision
) {
  await transaction.execute(sql`
    select
      set_config('app.access_path', ${decision.path}, true),
      set_config(
        'app.inherited_partner_organization_id',
        ${decision.governingPartnerOrganizationId ?? ''},
        true
      )
  `);
}

export async function resolveRequestContextInTransaction(
  transaction: DatabaseTransaction,
  input: { userId: string; selectedOrganizationId: string }
): Promise<RequestContext> {
  const activeIdentities = await transaction
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.id, input.userId),
        eq(users.identityStatus, 'active')
      )
    )
    .limit(1);
  if (!activeIdentities[0]) throw new RequestAccessDeniedError();

  const selectedOrganizations = await transaction
    .select({
      id: organizations.id,
      type: organizations.type,
      name: organizations.name,
    })
    .from(organizations)
    .where(
      and(
        eq(organizations.id, input.selectedOrganizationId),
        eq(organizations.status, 'active')
      )
    )
    .limit(1);

  const selectedOrganization = selectedOrganizations[0];
  if (!selectedOrganization) throw new RequestAccessDeniedError();

  const directAccess = await buildDirectGrant(
    transaction,
    input.userId,
    selectedOrganization.id
  );
  const inheritedAccess =
    selectedOrganization.type === 'distributor'
      ? await buildInheritedGrant(
          transaction,
          input.userId,
          selectedOrganization.id
        )
      : null;
  const platformAccess = await buildPlatformGrant(
    transaction,
    input.userId,
    selectedOrganization.id
  );

  if (!directAccess && !inheritedAccess && !platformAccess) {
    throw new RequestAccessDeniedError();
  }

  return {
    userId: input.userId,
    selectedOrganization,
    directAccess,
    inheritedAccess,
    platformAccess,
  };
}

/**
 * Resolves context for navigation/read-model use. Mutations must use
 * withAuthorizedRequest so authorization and the write share one transaction.
 */
export async function resolveRequestContext(
  database: Database,
  input: { userId: string; selectedOrganizationId: string }
): Promise<RequestContext> {
  return database.transaction(
    async (transaction) => {
      await setBaseDatabaseContext(transaction, input);
      return resolveRequestContextInTransaction(transaction, input);
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' }
  );
}

export async function withAuthorizedRequest<T>(
  database: Database,
  input: {
    userId: string;
    selectedOrganizationId: string;
    permissionKey: string;
    requestId: string;
  },
  operation: (args: {
    transaction: DatabaseTransaction;
    context: RequestContext;
    decision: AuthorizationDecision;
  }) => Promise<T>
): Promise<T> {
  return database.transaction(
    async (transaction) => {
      await setBaseDatabaseContext(transaction, input);
      const context = await resolveRequestContextInTransaction(
        transaction,
        input
      );
      const decision = authorizePermission(context, input.permissionKey);
      await applyAuthorizationDecisionToTransaction(transaction, decision);

      return operation({ transaction, context, decision });
    },
    { isolationLevel: 'repeatable read' }
  );
}
