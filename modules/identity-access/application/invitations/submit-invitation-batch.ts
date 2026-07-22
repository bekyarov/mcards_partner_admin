import { and, asc, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import type { InvitationTokenService } from '@/platform/security/invitation-token';
import {
  authorizePermission,
  type AuthorizationDecision,
} from '../../domain/authorization';
import { InvitationInvariantError } from '../../domain/invitation';
import { areCurrentGovernedDistributors } from '../../infrastructure/db/governance-scope';
import {
  invitationBatchRows,
  invitationBatches,
  invitationScopeDistributors,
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

const metadataSchema = z.object({
  roleTemplateId: z.uuid(),
  accessScopeType: z.enum([
    'organization_only',
    'all_governed',
    'selected_distributors',
  ]),
  distributorOrganizationIds: z.array(z.uuid()).max(200),
  expiresAt: z.iso.datetime(),
});

type BatchDecision = {
  clientRowId: string;
  decision: 'invite' | 'keep' | 'resend' | 'replace' | 'skip';
};

export async function submitInvitationBatch(
  database: Database,
  tokenService: InvitationTokenService,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    preflightId: string;
    rows: readonly BatchDecision[];
    idempotencyKey: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.members.invite`,
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'invitation_batch.submit',
        key: input.idempotencyKey,
        request: { preflightId: input.preflightId, rows: input.rows },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new InvitationInvariantError('Batch submission is incomplete');
        }
        return claim.responseEnvelope!;
      }

      const batchRows = await transaction
        .select({
          id: invitationBatches.id,
          status: invitationBatches.status,
          requestedByUserId: invitationBatches.requestedByUserId,
          preflightExpiresAt: invitationBatches.preflightExpiresAt,
          metadata: invitationBatches.metadata,
        })
        .from(invitationBatches)
        .where(
          and(
            eq(invitationBatches.id, input.preflightId),
            eq(invitationBatches.organizationId, input.organizationId)
          )
        )
        .limit(1)
        .for('update');
      const batch = batchRows[0];
      const metadata = metadataSchema.safeParse(batch?.metadata);
      if (
        !batch ||
        batch.status !== 'preflighted' ||
        batch.requestedByUserId !== input.userId ||
        !batch.preflightExpiresAt ||
        batch.preflightExpiresAt.getTime() <= Date.now() ||
        !metadata.success
      ) {
        throw new InvitationInvariantError('Preflight is unavailable or expired');
      }

      const persistedRows = await transaction
        .select({
          id: invitationBatchRows.id,
          clientRowId: invitationBatchRows.clientRowId,
          normalizedEmail: invitationBatchRows.normalizedEmail,
          preflightStatus: invitationBatchRows.preflightStatus,
          expiresAt: invitationBatchRows.expiresAt,
        })
        .from(invitationBatchRows)
        .where(eq(invitationBatchRows.batchId, batch.id))
        .orderBy(asc(invitationBatchRows.rowNumber))
        .for('update');
      const decisions = new Map(input.rows.map((row) => [row.clientRowId, row.decision]));
      if (
        decisions.size !== input.rows.length ||
        input.rows.some(({ clientRowId }) =>
          !persistedRows.some((row) => row.clientRowId === clientRowId)
        )
      ) {
        throw new InvitationInvariantError('Batch decisions are malformed');
      }

      const roles = await transaction
        .select({
          key: roleTemplates.key,
          rank: roleTemplates.assignabilityRank,
          scopeType: roleTemplates.scopeType,
          ownerOrganizationId: roleTemplates.ownerOrganizationId,
        })
        .from(roleTemplates)
        .where(
          and(
            eq(roleTemplates.id, metadata.data.roleTemplateId),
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
        throw new InvitationInvariantError('Batch role is no longer assignable');
      }
      let effectiveDecision: AuthorizationDecision = decision;
      if (role.key.endsWith('_owner')) {
        effectiveDecision = authorizePermission(
          context,
          `${input.organizationType}.members.assign_owner`
        );
        await applyAuthorizationDecisionToTransaction(transaction, effectiveDecision);
      }
      if (role.rank > effectiveDecision.assignabilityRank) {
        throw new InvitationInvariantError('Batch role exceeds the requester ceiling');
      }
      if (
        (input.organizationType === 'distributor' &&
          metadata.data.accessScopeType !== 'organization_only') ||
        (role.key === 'partner_owner' &&
          metadata.data.accessScopeType !== 'all_governed') ||
        (metadata.data.accessScopeType === 'selected_distributors' &&
          !(await areCurrentGovernedDistributors(
            transaction,
            input.organizationId,
            metadata.data.distributorOrganizationIds
          )))
      ) {
        throw new InvitationInvariantError('Batch scope is no longer assignable');
      }

      await transaction
        .update(invitationBatches)
        .set({ status: 'submitting', submittedAt: sql`current_timestamp` })
        .where(eq(invitationBatches.id, batch.id));

      let created = 0;
      let resent = 0;
      let skipped = 0;
      let failed = 0;
      for (const row of persistedRows) {
        const requestedDecision = decisions.get(row.clientRowId);
        const allowed = allowedDecisions(row.preflightStatus);
        const rowDecision = requestedDecision ?? defaultDecision(row.preflightStatus);
        if (!allowed.includes(rowDecision) || !row.normalizedEmail) {
          await markRow(transaction, row.id, 'skipped', rowDecision, 'excluded');
          skipped += 1;
          continue;
        }
        if (rowDecision === 'skip' || rowDecision === 'keep') {
          await markRow(transaction, row.id, 'skipped', rowDecision);
          skipped += 1;
          continue;
        }

        await transaction.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`${input.organizationId}:${row.normalizedEmail}`}, 0))`
        );
        const existingUsers = await transaction
          .select({ id: users.id })
          .from(users)
          .where(sql`lower(${users.email}) = ${row.normalizedEmail}`)
          .limit(1);
        const invitedUserId = existingUsers[0]?.id ?? null;
        const memberships = invitedUserId
          ? await transaction
              .select({ id: organizationMemberships.id })
              .from(organizationMemberships)
              .where(
                and(
                  eq(organizationMemberships.userId, invitedUserId),
                  eq(organizationMemberships.organizationId, input.organizationId),
                  ne(organizationMemberships.status, 'ended')
                )
              )
              .limit(1)
          : [];
        if (memberships[0]) {
          await markRow(transaction, row.id, 'skipped', 'skip', 'existing_member');
          skipped += 1;
          continue;
        }
        const pendingRows = await transaction
          .select({
            id: invitations.id,
            tokenVersion: invitations.tokenVersion,
          })
          .from(invitations)
          .where(
            and(
              eq(invitations.organizationId, input.organizationId),
              eq(invitations.normalizedEmail, row.normalizedEmail),
              eq(invitations.status, 'pending'),
              gt(invitations.expiresAt, sql`current_timestamp`)
            )
          )
          .limit(1)
          .for('update');
        const pending = pendingRows[0];

        if (rowDecision === 'resend') {
          if (!pending) {
            await markRow(transaction, row.id, 'failed', rowDecision, 'pending_invitation_missing');
            failed += 1;
            continue;
          }
          const tokenVersion = pending.tokenVersion + 1;
          const token = await tokenService.issue(pending.id, tokenVersion);
          await transaction
            .update(invitations)
            .set({
              tokenHash: token.tokenHash,
              tokenVersion,
              tokenKeyVersion: token.keyVersion,
              expiresAt: row.expiresAt!,
              updatedAt: sql`current_timestamp`,
              updatedByUserId: input.userId,
            })
            .where(eq(invitations.id, pending.id));
          await appendAuditEvent(transaction, {
            ...auditActorFromAuthorization(input.userId, effectiveDecision),
            selectedOrganizationId: input.organizationId,
            targetType: 'invitation',
            targetId: pending.id,
            action: 'invitation.resent',
            requestId: input.requestId,
            beforeMetadata: { tokenVersion: pending.tokenVersion },
            afterMetadata: {
              tokenVersion,
              batchId: batch.id,
              expiresAt: row.expiresAt!.toISOString(),
            },
          });
          await enqueueDelivery(transaction, input.organizationId, pending.id, tokenVersion);
          await markRow(transaction, row.id, 'resent', rowDecision);
          resent += 1;
          continue;
        }

        if (rowDecision === 'replace' && pending) {
          await transaction
            .update(invitations)
            .set({
              status: 'revoked',
              revokedAt: sql`current_timestamp`,
              revokedByUserId: input.userId,
              updatedAt: sql`current_timestamp`,
              updatedByUserId: input.userId,
            })
            .where(eq(invitations.id, pending.id));
          await appendAuditEvent(transaction, {
            ...auditActorFromAuthorization(input.userId, effectiveDecision),
            selectedOrganizationId: input.organizationId,
            targetType: 'invitation',
            targetId: pending.id,
            action: 'invitation.revoked_for_replacement',
            requestId: input.requestId,
            beforeMetadata: { status: 'pending' },
            afterMetadata: { status: 'revoked', batchId: batch.id },
          });
        } else if (pending) {
          await markRow(transaction, row.id, 'failed', rowDecision, 'pending_invitation');
          failed += 1;
          continue;
        }

        const invitationId = crypto.randomUUID();
        const tokenVersion = 1;
        const token = await tokenService.issue(invitationId, tokenVersion);
        await transaction.insert(invitations).values({
          id: invitationId,
          batchId: batch.id,
          organizationId: input.organizationId,
          normalizedEmail: row.normalizedEmail,
          invitedUserId,
          roleTemplateId: metadata.data.roleTemplateId,
          accessScopeType: metadata.data.accessScopeType,
          tokenHash: token.tokenHash,
          tokenVersion,
          tokenKeyVersion: token.keyVersion,
          expiresAt: row.expiresAt!,
          invitedByUserId: input.userId,
          supersededInvitationId:
            rowDecision === 'replace' ? pending?.id ?? null : null,
          createdByUserId: input.userId,
          updatedByUserId: input.userId,
        });
        if (metadata.data.accessScopeType === 'selected_distributors') {
          await transaction.insert(invitationScopeDistributors).values(
            metadata.data.distributorOrganizationIds.map(
              (distributorOrganizationId) => ({
                invitationId,
                distributorOrganizationId,
              })
            )
          );
        }
        await appendAuditEvent(transaction, {
          ...auditActorFromAuthorization(input.userId, effectiveDecision),
          selectedOrganizationId: input.organizationId,
          targetType: 'invitation',
          targetId: invitationId,
          action: 'invitation.created',
          requestId: input.requestId,
          afterMetadata: { batchId: batch.id, roleTemplateId: metadata.data.roleTemplateId },
        });
        await enqueueDelivery(transaction, input.organizationId, invitationId, tokenVersion);
        await transaction
          .update(invitationBatchRows)
          .set({
            decision: rowDecision,
            resultStatus: 'created',
            invitationId,
            updatedAt: sql`current_timestamp`,
          })
          .where(eq(invitationBatchRows.id, row.id));
        created += 1;
      }

      const status = failed === 0 ? 'completed' : created + resent > 0 ? 'partially_completed' : 'failed';
      await transaction
        .update(invitationBatches)
        .set({
          status,
          createdCount: created + resent,
          skippedCount: skipped,
          failedCount: failed,
          completedAt: sql`current_timestamp`,
          updatedAt: sql`current_timestamp`,
          updatedByUserId: input.userId,
        })
        .where(eq(invitationBatches.id, batch.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, effectiveDecision),
        selectedOrganizationId: input.organizationId,
        targetType: 'invitation_batch',
        targetId: batch.id,
        action: 'invitation_batch.completed',
        requestId: input.requestId,
        afterMetadata: { created, resent, skipped, failed, status },
      });
      const response = {
        batchId: batch.id,
        status,
        summary: { created, resent, skipped, failed },
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'invitation_batch',
        resourceId: batch.id,
      });
      return response;
    }
  );
}

function allowedDecisions(status: string): BatchDecision['decision'][] {
  if (status === 'ready_new_user' || status === 'ready_existing_user') return ['invite', 'skip'];
  if (status === 'pending_invitation') return ['keep', 'resend', 'replace', 'skip'];
  return ['skip'];
}

function defaultDecision(status: string): BatchDecision['decision'] {
  if (status === 'ready_new_user' || status === 'ready_existing_user') return 'invite';
  return 'skip';
}

async function markRow(
  transaction: Parameters<Parameters<Database['transaction']>[0]>[0],
  id: string,
  resultStatus: 'resent' | 'skipped' | 'failed',
  decision: BatchDecision['decision'],
  errorCode?: string
) {
  await transaction
    .update(invitationBatchRows)
    .set({
      decision,
      resultStatus,
      errorCode: errorCode ?? null,
      updatedAt: sql`current_timestamp`,
    })
    .where(eq(invitationBatchRows.id, id));
}

async function enqueueDelivery(
  transaction: Parameters<Parameters<Database['transaction']>[0]>[0],
  organizationId: string,
  invitationId: string,
  tokenVersion: number
) {
  await enqueueOutboxJob(transaction, {
    type: 'identity.invitation.deliver',
    schemaVersion: 1,
    aggregateType: 'invitation',
    aggregateId: invitationId,
    organizationId,
    payload: { invitationId, tokenVersion },
    idempotencyKey: `invitation:${invitationId}:delivery:${tokenVersion}`,
  });
}
