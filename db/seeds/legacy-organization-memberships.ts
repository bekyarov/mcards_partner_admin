import type { Database } from '@/lib/db';

/**
 * The reviewed legacy-role import closed with migration 0016, which removes
 * `identity.users.role`. Keeping an explicit failure here is safer than
 * silently recreating authorization from a global identity attribute.
 */
export async function migrateLegacyOrganizationMemberships(
  _database: Database,
  _assignments: ReadonlyArray<{
    email: string;
    organizationId: string;
    expectedLegacyRole: 'partner_admin' | 'network_admin';
  }>
): Promise<never> {
  void _database;
  void _assignments;
  throw new Error(
    'Legacy global-role migration is closed; create reviewed organization memberships instead'
  );
}
