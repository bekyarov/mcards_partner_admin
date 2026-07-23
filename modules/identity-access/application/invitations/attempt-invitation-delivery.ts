import type { Database } from '@/lib/db';
import { processOutboxJobs } from '@/platform/jobs';
import type { InvitationTokenService } from '@/platform/security/invitation-token';
import { createInvitationDeliveryHandler } from './deliver-invitation';

export type ImmediateInvitationDeliveryStatus =
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'queued';

export async function attemptInvitationDelivery(
  database: Database,
  tokenService: InvitationTokenService,
  invitationIds: readonly string[]
): Promise<{ status: ImmediateInvitationDeliveryStatus }> {
  if (invitationIds.length === 0) return { status: 'queued' };

  try {
    const result = await processOutboxJobs(database, {
      workerId: `request:${crypto.randomUUID()}`,
      handlers: new Map([
        [
          'identity.invitation.deliver',
          createInvitationDeliveryHandler(database, tokenService),
        ],
      ]),
      aggregateIds: invitationIds,
      // Drain stale token versions too. Their handlers cancel safely, allowing
      // the newest version for each invitation to reach the provider now.
      limit: 100,
    });
    const outcomes = result.results.map(({ outcome }) => outcome);
    if (outcomes.includes('succeeded')) return { status: 'succeeded' };
    if (outcomes.includes('failed')) return { status: 'failed' };
    if (outcomes.includes('cancelled')) return { status: 'cancelled' };
    return { status: 'queued' };
  } catch {
    // The committed outbox job remains available to the asynchronous worker.
    return { status: 'queued' };
  }
}
