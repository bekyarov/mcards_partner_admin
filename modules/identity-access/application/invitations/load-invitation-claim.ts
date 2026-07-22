import { eq, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import { effectiveInvitationStatus, hashInvitationToken } from '../../domain/invitation';
import { invitations } from '../../infrastructure/db/invitation-schema';
import { roleTemplates } from '../../infrastructure/db/schema';

export type InvitationClaimModel = {
  organization: {
    id: string;
    name: string;
    type: OrganizationType;
  };
  invitedEmail: string;
  role: {
    key: string;
    name: string;
  };
  accessScopeType: 'organization_only' | 'all_governed' | 'selected_distributors';
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
  claimedByCurrentUser: boolean;
};

/**
 * Loads only the information required to render the bearer-token claim page.
 * Acceptance still re-validates every invariant in a serializable transaction.
 */
export async function loadInvitationClaim(
  database: Database,
  input: { token: string; currentUserId?: string }
): Promise<InvitationClaimModel | null> {
  if (!/^[0-9a-f]{64}$/.test(input.token)) return null;

  const tokenHash = await hashInvitationToken(input.token);
  const invitation = await database.transaction(
    async (transaction) => {
      await transaction.execute(sql`
        select
          set_config('app.user_id', ${input.currentUserId ?? ''}, true),
          set_config('app.selected_organization_id', '', true),
          set_config('app.invitation_token_hash', ${tokenHash}, true)
      `);
      const rows = await transaction
        .select({
          organizationId: organizations.id,
          organizationName: organizations.name,
          organizationType: organizations.type,
          invitedEmail: invitations.normalizedEmail,
          invitedUserId: invitations.invitedUserId,
          roleKey: roleTemplates.key,
          roleName: roleTemplates.name,
          accessScopeType: invitations.accessScopeType,
          status: invitations.status,
          expiresAt: invitations.expiresAt,
        })
        .from(invitations)
        .innerJoin(
          organizations,
          eq(organizations.id, invitations.organizationId)
        )
        .innerJoin(
          roleTemplates,
          eq(roleTemplates.id, invitations.roleTemplateId)
        )
        .where(eq(invitations.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ?? null;
    },
    { accessMode: 'read only', isolationLevel: 'repeatable read' }
  );
  if (!invitation) return null;

  return {
    organization: {
      id: invitation.organizationId,
      name: invitation.organizationName,
      type: invitation.organizationType,
    },
    invitedEmail: invitation.invitedEmail,
    role: { key: invitation.roleKey, name: invitation.roleName },
    accessScopeType: invitation.accessScopeType,
    status: effectiveInvitationStatus(invitation, new Date()),
    expiresAt: invitation.expiresAt.toISOString(),
    claimedByCurrentUser:
      invitation.status === 'accepted' &&
      invitation.invitedUserId === input.currentUserId,
  };
}
