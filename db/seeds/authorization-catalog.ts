import { inArray } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  permissionCatalog,
  systemRoleCatalog,
} from '@/modules/identity-access/domain/catalog';
import {
  permissions,
  roleTemplatePermissions,
  roleTemplates,
} from '@/modules/identity-access/infrastructure/db/schema';

/**
 * Synchronizes the platform-owned authorization catalog. Run with migration
 * credentials during deployment, never from an ordinary request path.
 */
export async function syncSystemAuthorizationCatalog(database: Database) {
  return database.transaction(async (transaction) => {
    for (const permission of permissionCatalog) {
      await transaction
        .insert(permissions)
        .values({
          key: permission.key,
          description: permission.key,
          riskLevel: permission.risk,
        })
        .onConflictDoUpdate({
          target: permissions.key,
          set: {
            description: permission.key,
            riskLevel: permission.risk,
          },
        });
    }

    for (const role of systemRoleCatalog) {
      await transaction
        .insert(roleTemplates)
        .values({
          id: role.id,
          scopeType: role.scopeType,
          key: role.key,
          name: role.name,
          description: role.description,
          assignabilityRank: role.assignabilityRank,
          ownerOrganizationId: null,
        })
        .onConflictDoUpdate({
          target: roleTemplates.id,
          set: {
            name: role.name,
            description: role.description,
            assignabilityRank: role.assignabilityRank,
            archivedAt: null,
          },
        });
    }

    const systemRoleIds = systemRoleCatalog.map(({ id }) => id);
    await transaction
      .delete(roleTemplatePermissions)
      .where(inArray(roleTemplatePermissions.roleTemplateId, systemRoleIds));

    await transaction.insert(roleTemplatePermissions).values(
      systemRoleCatalog.flatMap((role) =>
        role.permissionKeys.map((permissionKey) => ({
          roleTemplateId: role.id,
          permissionKey,
        }))
      )
    );

    return { synchronizedSystemRoleCount: systemRoleCatalog.length };
  });
}
