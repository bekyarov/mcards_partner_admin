import { and, eq, gt, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import type { AccessScopeType } from '../../domain/access';
import {
  authorizePermission,
  type AuthorizationDecision,
} from '../../domain/authorization';
import {
  InvitationInvariantError,
  isInvitationScopeShapeValid,
  isValidInvitationEmail,
  normalizeInvitationEmail,
  type InvitationRowPreflightStatus,
} from '../../domain/invitation';
import { areCurrentGovernedDistributors } from '../../infrastructure/db/governance-scope';
import {
  invitationBatchRowDistributors,
  invitationBatchRows,
  invitationBatches,
  invitations,
} from '../../infrastructure/db/invitation-schema';
import {
  organizationMemberships,
  roleTemplates,
} from '../../infrastructure/db/schema';
import {
  applyAuthorizationDecisionToTransaction,
  withAuthorizedRequest,
} from '../request-context';

export type InvitationBatchPreflightRow = {
  clientRowId: string;
  normalizedEmail: string | null;
  status: InvitationRowPreflightStatus;
  existingInvitationId: string | null;
  allowedDecisions: Array<'invite' | 'keep' | 'resend' | 'replace' | 'skip'>;
};

export async function preflightInvitationBatch(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    roleTemplateId: string;
    accessScopeType: AccessScopeType;
    distributorOrganizationIds: readonly string[];
    expiresInDays: number;
    rows: ReadonlyArray<{ clientRowId: string; email: string }>;
    requestId: string;
  }
) {
  if (input.rows.length === 0 || input.rows.length > 200) {
    throw new InvitationInvariantError('Batch must contain between 1 and 200 rows');
  }
  if (
    !Number.isInteger(input.expiresInDays) ||
    input.expiresInDays < 1 ||
    input.expiresInDays > 30 ||
    !isInvitationScopeShapeValid({
      type: input.accessScopeType,
      distributorOrganizationIds: input.distributorOrganizationIds,
    })
  ) {
    throw new InvitationInvariantError('Batch defaults are invalid');
  }

  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.invite`,
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== input.organizationType) {
        throw new InvitationInvariantError('Organization type changed');
      }
      const roles = await transaction
        .select({
          key: roleTemplates.key,
          scopeType: roleTemplates.scopeType,
          ownerOrganizationId: roleTemplates.ownerOrganizationId,
          rank: roleTemplates.assignabilityRank,
        })
        .from(roleTemplates)
        .where(
          and(
            eq(roleTemplates.id, input.roleTemplateId),
            isNull(roleTemplates.archivedAt)
          )
        )
        .limit(1);
      const role = roles[0];
      if (
        !role ||
        role.scopeType !== input.organizationType ||
        role.ownerOrganizationId !== null
      ) {
        throw new InvitationInvariantError('Role is not assignable');
      }

      let effectiveDecision: AuthorizationDecision = decision;
      if (role.key.endsWith('_owner')) {
        effectiveDecision = authorizePermission(
          context,
          `${input.organizationType}.members.assign_owner`
        );
        await applyAuthorizationDecisionToTransaction(
          transaction,
          effectiveDecision
        );
      }
      if (role.rank > effectiveDecision.assignabilityRank) {
        throw new InvitationInvariantError('Role exceeds the requester ceiling');
      }
      if (
        (input.organizationType === 'distributor' &&
          input.accessScopeType !== 'organization_only') ||
        (role.key === 'partner_owner' &&
          input.accessScopeType !== 'all_governed')
      ) {
        throw new InvitationInvariantError('Role and access scope are incompatible');
      }
      if (
        input.accessScopeType === 'selected_distributors' &&
        !(await areCurrentGovernedDistributors(
          transaction,
          input.organizationId,
          input.distributorOrganizationIds
        ))
      ) {
        throw new InvitationInvariantError('Distributor scope is no longer valid');
      }

      const normalizedRows = input.rows.map((row, index) => ({
        ...row,
        rowNumber: index + 1,
        normalizedEmail: normalizeInvitationEmail(row.email),
      }));
      const validEmails = [
        ...new Set(
          normalizedRows
            .filter(({ normalizedEmail }) =>
              isValidInvitationEmail(normalizedEmail)
            )
            .map(({ normalizedEmail }) => normalizedEmail)
        ),
      ];

      await transaction
        .update(invitations)
        .set({
          status: 'expired',
          expiredAt: sql`current_timestamp`,
          updatedAt: sql`current_timestamp`,
        })
        .where(
          and(
            eq(invitations.organizationId, input.organizationId),
            eq(invitations.status, 'pending'),
            sql`${invitations.expiresAt} <= current_timestamp`
          )
        );

      const existingUsers =
        validEmails.length === 0
          ? []
          : await transaction
              .select({ id: users.id, email: users.email })
              .from(users)
              .where(inArray(sql<string>`lower(${users.email})`, validEmails));
      const userByEmail = new Map(
        existingUsers.map((user) => [user.email.trim().toLowerCase(), user.id])
      );
      const existingMemberships =
        existingUsers.length === 0
          ? []
          : await transaction
              .select({ userId: organizationMemberships.userId })
              .from(organizationMemberships)
              .where(
                and(
                  eq(
                    organizationMemberships.organizationId,
                    input.organizationId
                  ),
                  inArray(
                    organizationMemberships.userId,
                    existingUsers.map(({ id }) => id)
                  ),
                  ne(organizationMemberships.status, 'ended')
                )
              );
      const memberUserIds = new Set(
        existingMemberships.map(({ userId }) => userId)
      );
      const pendingInvitations =
        validEmails.length === 0
          ? []
          : await transaction
              .select({
                id: invitations.id,
                email: invitations.normalizedEmail,
              })
              .from(invitations)
              .where(
                and(
                  eq(invitations.organizationId, input.organizationId),
                  eq(invitations.status, 'pending'),
                  gt(invitations.expiresAt, sql`current_timestamp`),
                  inArray(invitations.normalizedEmail, validEmails)
                )
              );
      const pendingByEmail = new Map(
        pendingInvitations.map(({ email, id }) => [email, id])
      );

      const seenEmails = new Set<string>();
      const rows: InvitationBatchPreflightRow[] = normalizedRows.map((row) => {
        if (!isValidInvitationEmail(row.normalizedEmail)) {
          return {
            clientRowId: row.clientRowId,
            normalizedEmail: null,
            status: 'invalid',
            existingInvitationId: null,
            allowedDecisions: ['skip'],
          };
        }
        if (seenEmails.has(row.normalizedEmail)) {
          return {
            clientRowId: row.clientRowId,
            normalizedEmail: row.normalizedEmail,
            status: 'duplicate_in_batch',
            existingInvitationId: null,
            allowedDecisions: ['skip'],
          };
        }
        seenEmails.add(row.normalizedEmail);
        const existingUserId = userByEmail.get(row.normalizedEmail);
        if (existingUserId && memberUserIds.has(existingUserId)) {
          return {
            clientRowId: row.clientRowId,
            normalizedEmail: row.normalizedEmail,
            status: 'existing_member',
            existingInvitationId: null,
            allowedDecisions: ['skip'],
          };
        }
        const pendingInvitationId = pendingByEmail.get(row.normalizedEmail);
        if (pendingInvitationId) {
          return {
            clientRowId: row.clientRowId,
            normalizedEmail: row.normalizedEmail,
            status: 'pending_invitation',
            existingInvitationId: pendingInvitationId,
            allowedDecisions: ['keep', 'resend', 'replace'],
          };
        }
        return {
          clientRowId: row.clientRowId,
          normalizedEmail: row.normalizedEmail,
          status: existingUserId ? 'ready_existing_user' : 'ready_new_user',
          existingInvitationId: null,
          allowedDecisions: ['invite'],
        };
      });

      const batchId = crypto.randomUUID();
      const expiresAt = new Date(
        Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000
      );
      const preflightExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await transaction.insert(invitationBatches).values({
        id: batchId,
        organizationId: input.organizationId,
        requestedByUserId: input.userId,
        status: 'preflighted',
        source: 'paste',
        idempotencyKey: `preflight:${batchId}`,
        totalRows: rows.length,
        preflightExpiresAt,
        metadata: {
          roleTemplateId: input.roleTemplateId,
          accessScopeType: input.accessScopeType,
          distributorOrganizationIds: input.distributorOrganizationIds,
          expiresAt: expiresAt.toISOString(),
        },
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      const persistedRows = normalizedRows.map((row, index) => ({
        id: crypto.randomUUID(),
        batchId,
        rowNumber: row.rowNumber,
        clientRowId: row.clientRowId,
        rawEmail: row.email,
        normalizedEmail: rows[index].normalizedEmail,
        resolvedUserId: rows[index].normalizedEmail
          ? userByEmail.get(rows[index].normalizedEmail!) ?? null
          : null,
        roleTemplateId: input.roleTemplateId,
        accessScopeType: input.accessScopeType,
        expiresAt,
        preflightStatus: rows[index].status,
        metadata: {
          existingInvitationId: rows[index].existingInvitationId,
        },
      }));
      await transaction.insert(invitationBatchRows).values(persistedRows);
      if (
        input.accessScopeType === 'selected_distributors' &&
        input.distributorOrganizationIds.length > 0
      ) {
        await transaction.insert(invitationBatchRowDistributors).values(
          persistedRows.flatMap(({ id }) =>
            input.distributorOrganizationIds.map(
              (distributorOrganizationId) => ({
                batchRowId: id,
                distributorOrganizationId,
              })
            )
          )
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, effectiveDecision),
        selectedOrganizationId: input.organizationId,
        targetType: 'invitation_batch',
        targetId: batchId,
        action: 'invitation_batch.preflighted',
        requestId: input.requestId,
        afterMetadata: {
          totalRows: rows.length,
          readyRows: rows.filter(({ status }) => status.startsWith('ready_')).length,
        },
      });

      return {
        preflightId: batchId,
        expiresAt: preflightExpiresAt.toISOString(),
        summary: summarize(rows),
        rows,
      };
    }
  );
}

function summarize(rows: readonly InvitationBatchPreflightRow[]) {
  return {
    total: rows.length,
    ready: rows.filter(({ status }) => status.startsWith('ready_')).length,
    needsDecision: rows.filter(({ status }) => status === 'pending_invitation').length,
    invalid: rows.filter(({ status }) =>
      ['invalid', 'unauthorized', 'relationship_invalid', 'duplicate_in_batch'].includes(status)
    ).length,
    existingMembers: rows.filter(({ status }) => status === 'existing_member').length,
  };
}
