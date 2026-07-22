import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { users } from '@/lib/db/schema/auth';
import { appendAuditEvent } from '@/modules/governance-audit';
import {
  membershipAccessScopes,
  membershipRoles,
  organizationMemberships,
  roleTemplates,
} from '@/modules/identity-access/infrastructure/db/schema';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';

/**
 * Reviewed compatibility import for deployments that used users.role.
 * Organization selection is explicit; this never infers tenant ownership from
 * a global role, and runtime authorization never reads the legacy column.
 */
export async function migrateLegacyOrganizationMemberships(
  database: Database,
  assignments: ReadonlyArray<{
    email: string;
    organizationId: string;
    expectedLegacyRole: 'partner_admin' | 'network_admin';
  }>
) {
  const results = [];
  for (const assignment of assignments) {
    results.push(
      await database.transaction(async (transaction) => {
        const normalizedEmail = assignment.email.trim().toLowerCase();
        const rows = await transaction
          .select({
            userId: users.id,
            legacyRole: users.role,
            organizationType: organizations.type,
          })
          .from(users)
          .innerJoin(
            organizations,
            eq(organizations.id, assignment.organizationId)
          )
          .where(sql`lower(${users.email}) = ${normalizedEmail}`)
          .limit(2);
        if (
          rows.length !== 1 ||
          rows[0].legacyRole !== assignment.expectedLegacyRole ||
          (assignment.expectedLegacyRole === 'partner_admin' &&
            rows[0].organizationType !== 'partner') ||
          (assignment.expectedLegacyRole === 'network_admin' &&
            rows[0].organizationType !== 'distributor')
        ) {
          throw new Error(`Legacy assignment for ${normalizedEmail} is invalid`);
        }
        const roleKey =
          rows[0].organizationType === 'partner'
            ? 'partner_admin'
            : 'distributor_admin';
        const roleRows = await transaction
          .select({ id: roleTemplates.id })
          .from(roleTemplates)
          .where(
            and(
              eq(roleTemplates.scopeType, rows[0].organizationType),
              eq(roleTemplates.key, roleKey),
              isNull(roleTemplates.ownerOrganizationId),
              isNull(roleTemplates.archivedAt)
            )
          )
          .limit(1);
        if (!roleRows[0]) throw new Error('Authorization catalog is missing');
        await transaction.execute(sql`
          select
            set_config('app.user_id', ${rows[0].userId}, true),
            set_config('app.selected_organization_id', ${assignment.organizationId}, true),
            set_config('app.access_path', 'system', true)
        `);
        const existing = await transaction
          .select({ id: organizationMemberships.id })
          .from(organizationMemberships)
          .where(
            and(
              eq(organizationMemberships.userId, rows[0].userId),
              eq(
                organizationMemberships.organizationId,
                assignment.organizationId
              ),
              ne(organizationMemberships.status, 'ended')
            )
          )
          .limit(1);
        const membershipId = existing[0]?.id ?? crypto.randomUUID();
        if (!existing[0]) {
          await transaction.insert(organizationMemberships).values({
            id: membershipId,
            userId: rows[0].userId,
            organizationId: assignment.organizationId,
            status: 'active',
            validFrom: new Date(),
            createdByUserId: rows[0].userId,
            updatedByUserId: rows[0].userId,
          });
          await transaction.insert(membershipAccessScopes).values({
            membershipId,
            scopeType:
              rows[0].organizationType === 'partner'
                ? 'all_governed'
                : 'organization_only',
            grantedByUserId: rows[0].userId,
          });
        }
        await transaction
          .insert(membershipRoles)
          .values({
            membershipId,
            roleTemplateId: roleRows[0].id,
            grantedByUserId: rows[0].userId,
          })
          .onConflictDoNothing();
        await appendAuditEvent(transaction, {
          actorType: 'system',
          accessPath: 'system',
          selectedOrganizationId: assignment.organizationId,
          targetType: 'membership',
          targetId: membershipId,
          action: 'membership.legacy_role_migrated',
          requestId: crypto.randomUUID(),
          afterMetadata: {
            expectedLegacyRole: assignment.expectedLegacyRole,
            roleKey,
          },
        });
        return { email: normalizedEmail, membershipId, roleKey };
      })
    );
  }
  return results;
}
