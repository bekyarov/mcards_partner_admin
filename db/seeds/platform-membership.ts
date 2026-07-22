import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import { appendAuditEvent } from '@/modules/governance-audit';
import {
  platformMembershipRoles,
  platformMemberships,
  roleTemplates,
} from '@/modules/identity-access/infrastructure/db/schema';

/**
 * Explicit deployment/bootstrap operation. This is intentionally not exposed
 * through an unauthenticated request path.
 */
export async function grantPlatformRoleByEmail(
  database: Database,
  input: { email: string; roleKey: 'platform_admin' | 'platform_support' }
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  return database.transaction(async (transaction) => {
    const userRows = await transaction
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${normalizedEmail}`)
      .limit(2);
    if (userRows.length !== 1) {
      throw new Error('Bootstrap platform user must already exist uniquely');
    }
    const roleRows = await transaction
      .select({ id: roleTemplates.id })
      .from(roleTemplates)
      .where(
        and(
          eq(roleTemplates.scopeType, 'platform'),
          eq(roleTemplates.key, input.roleKey),
          isNull(roleTemplates.ownerOrganizationId),
          isNull(roleTemplates.archivedAt)
        )
      )
      .limit(1);
    if (!roleRows[0]) {
      throw new Error('System authorization catalog has not been synchronized');
    }
    const existing = await transaction
      .select({ id: platformMemberships.id })
      .from(platformMemberships)
      .where(
        and(
          eq(platformMemberships.userId, userRows[0].id),
          ne(platformMemberships.status, 'ended')
        )
      )
      .limit(1);
    const membershipId = existing[0]?.id ?? crypto.randomUUID();
    if (!existing[0]) {
      await transaction.insert(platformMemberships).values({
        id: membershipId,
        userId: userRows[0].id,
        status: 'active',
        validFrom: new Date(),
        createdByUserId: userRows[0].id,
        updatedByUserId: userRows[0].id,
      });
    }
    await transaction
      .insert(platformMembershipRoles)
      .values({
        platformMembershipId: membershipId,
        roleTemplateId: roleRows[0].id,
        grantedByUserId: userRows[0].id,
      })
      .onConflictDoNothing();
    await appendAuditEvent(transaction, {
      actorType: 'system',
      accessPath: 'system',
      targetType: 'platform_membership',
      targetId: membershipId,
      action: 'platform_membership.bootstrapped',
      requestId: crypto.randomUUID(),
      afterMetadata: { roleKey: input.roleKey },
    });
    return { membershipId, userId: userRows[0].id, roleKey: input.roleKey };
  });
}
