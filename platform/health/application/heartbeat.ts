import { sql } from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import {
  serviceHeartbeats,
  type ServiceHeartbeatDetails,
} from '../infrastructure/db/schema';

export async function recordServiceHeartbeat(
  database: DatabaseExecutor,
  input: {
    serviceName: string;
    instanceId: string;
    state: 'starting' | 'healthy' | 'degraded' | 'stopping';
    details?: ServiceHeartbeatDetails;
  }
) {
  await database
    .insert(serviceHeartbeats)
    .values({
      serviceName: input.serviceName,
      instanceId: input.instanceId,
      state: input.state,
      details: input.details ?? {},
    })
    .onConflictDoUpdate({
      target: serviceHeartbeats.serviceName,
      set: {
        instanceId: input.instanceId,
        state: input.state,
        details: input.details ?? {},
        lastSeenAt: sql`current_timestamp`,
        updatedAt: sql`current_timestamp`,
      },
    });
}
