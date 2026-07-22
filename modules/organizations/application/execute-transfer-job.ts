import { z } from 'zod';
import type { Database } from '@/lib/db';
import type { OutboxJobHandler } from '@/platform/jobs';
import {
  executeScheduledDistributorTransfer,
  markScheduledDistributorTransferFailed,
} from './governance-transfers';

const payloadSchema = z.object({
  transferId: z.uuid(),
  targetPartnerOrganizationId: z.uuid(),
});

export function createDistributorTransferExecutionHandler(
  database: Database
): OutboxJobHandler {
  return async (job) => {
    const payload = payloadSchema.parse(job.payload);
    if (job.schemaVersion !== 1 || payload.transferId !== job.aggregateId) {
      throw new Error('Unsupported Distributor transfer execution payload');
    }
    try {
      const result = await executeScheduledDistributorTransfer(database, {
        ...payload,
        requestId: job.id,
      });
      return {
        outcome: result.status === 'cancelled' ? 'cancelled' : 'succeeded',
      };
    } catch (error) {
      if (job.attemptCount >= job.maxAttempts) {
        await markScheduledDistributorTransferFailed(database, {
          ...payload,
          requestId: job.id,
          errorCode: error instanceof Error ? error.name : 'UnknownError',
        });
      }
      throw error;
    }
  };
}
