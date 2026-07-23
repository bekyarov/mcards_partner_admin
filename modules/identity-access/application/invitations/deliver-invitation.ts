import { and, eq, gt, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '@/lib/db';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import type { OutboxJobHandler } from '@/platform/jobs/application/process-outbox';
import type { InvitationTokenService } from '@/platform/security/invitation-token';
import { renderActionEmail, sendTransactionalEmail } from '@/platform/email';
import { invitations } from '../../infrastructure/db/invitation-schema';
import { roleTemplates } from '../../infrastructure/db/schema';

const payloadSchema = z.object({
  invitationId: z.uuid(),
  tokenVersion: z.number().int().positive(),
});

export function createInvitationDeliveryHandler(
  database: Database,
  tokenService: InvitationTokenService
): OutboxJobHandler {
  return async (job) => {
    const payload = payloadSchema.parse(job.payload);
    if (job.schemaVersion !== 1 || payload.invitationId !== job.aggregateId) {
      throw new Error('Unsupported invitation delivery payload');
    }

    const invitation = await database.transaction(
      async (transaction) => {
        await transaction.execute(sql`
          select set_config(
            'app.worker_invitation_id',
            ${payload.invitationId},
            true
          )
        `);
        const rows = await transaction
          .select({
            id: invitations.id,
            email: invitations.normalizedEmail,
            tokenHash: invitations.tokenHash,
            tokenVersion: invitations.tokenVersion,
            tokenKeyVersion: invitations.tokenKeyVersion,
            expiresAt: invitations.expiresAt,
            organizationName: organizations.name,
            roleName: roleTemplates.name,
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
          .where(
            and(
              eq(invitations.id, payload.invitationId),
              eq(invitations.status, 'pending'),
              gt(invitations.expiresAt, new Date())
            )
          )
          .limit(1);
        return rows[0] ?? null;
      },
      { accessMode: 'read only', isolationLevel: 'repeatable read' }
    );
    if (!invitation || invitation.tokenVersion !== payload.tokenVersion) {
      return { outcome: 'cancelled' };
    }

    const token = await tokenService.materialize(
      invitation.id,
      invitation.tokenVersion,
      invitation.tokenKeyVersion
    );
    if (token.tokenHash !== invitation.tokenHash) {
      throw new Error('Invitation token material does not match stored hash');
    }

    const appUrl = process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL;
    if (!appUrl) throw new Error('Application URL is not configured');
    const invitationUrl = new URL(`/invitations/${token.token}`, appUrl).toString();
    const content = renderActionEmail({
      title: `Join ${invitation.organizationName}`,
      preheader: `You have been invited to ${invitation.organizationName}.`,
      body: `You have been invited to join ${invitation.organizationName} as ${invitation.roleName}. Review and accept the invitation to activate your access.`,
      actionLabel: 'Review invitation',
      actionUrl: invitationUrl,
      footer: `This single-use invitation expires ${invitation.expiresAt.toISOString()}. If you were not expecting it, you can ignore this email.`,
    });
    await sendTransactionalEmail({
      to: invitation.email,
      subject: `You’re invited to ${invitation.organizationName}`,
      ...content,
      idempotencyKey: job.idempotencyKey,
      tags: [
        { name: 'email_type', value: 'organization_invitation' },
        { name: 'invitation_id', value: invitation.id.replaceAll('-', '') },
      ],
    });
    return { outcome: 'succeeded' };
  };
}
