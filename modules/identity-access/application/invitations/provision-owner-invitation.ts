import { and, eq, isNull, sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import { enqueueOutboxJob } from '@/platform/jobs';
import type { InvitationTokenService } from '@/platform/security/invitation-token';
import {
  InvitationInvariantError,
  isValidInvitationEmail,
  normalizeInvitationEmail,
} from '../../domain/invitation';
import { invitations } from '../../infrastructure/db/invitation-schema';
import { roleTemplates } from '../../infrastructure/db/schema';

export async function provisionOwnerInvitation(
  transaction: DatabaseTransaction,
  tokenService: InvitationTokenService,
  input: {
    organizationId: string;
    organizationType: 'partner' | 'distributor';
    email: string;
    actorUserId: string;
    expiresAt: Date;
  }
) {
  const normalizedEmail = normalizeInvitationEmail(input.email);
  if (!isValidInvitationEmail(normalizedEmail)) {
    throw new InvitationInvariantError('Initial owner email is invalid');
  }
  const ownerKey = `${input.organizationType}_owner`;
  const ownerRoles = await transaction
    .select({ id: roleTemplates.id })
    .from(roleTemplates)
    .where(
      and(
        eq(roleTemplates.scopeType, input.organizationType),
        eq(roleTemplates.key, ownerKey),
        isNull(roleTemplates.ownerOrganizationId),
        isNull(roleTemplates.archivedAt)
      )
    )
    .limit(1);
  if (!ownerRoles[0]) {
    throw new InvitationInvariantError('Authorization catalog is not synchronized');
  }

  const existingUsers = await transaction
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizedEmail}`)
    .limit(1);
  const invitationId = crypto.randomUUID();
  const tokenVersion = 1;
  const token = await tokenService.issue(invitationId, tokenVersion);
  await transaction.insert(invitations).values({
    id: invitationId,
    organizationId: input.organizationId,
    normalizedEmail,
    invitedUserId: existingUsers[0]?.id ?? null,
    roleTemplateId: ownerRoles[0].id,
    accessScopeType:
      input.organizationType === 'partner' ? 'all_governed' : 'organization_only',
    tokenHash: token.tokenHash,
    tokenVersion,
    tokenKeyVersion: token.keyVersion,
    expiresAt: input.expiresAt,
    invitedByUserId: input.actorUserId,
    createdByUserId: input.actorUserId,
    updatedByUserId: input.actorUserId,
  });
  await enqueueOutboxJob(transaction, {
    type: 'identity.invitation.deliver',
    schemaVersion: 1,
    aggregateType: 'invitation',
    aggregateId: invitationId,
    organizationId: input.organizationId,
    payload: { invitationId, tokenVersion },
    idempotencyKey: `invitation:${invitationId}:delivery:${tokenVersion}`,
  });
  return invitationId;
}
