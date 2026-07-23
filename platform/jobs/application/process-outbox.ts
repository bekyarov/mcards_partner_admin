import type { Database } from '@/lib/db';
import {
  claimOutboxJobs,
  completeOutboxJob,
  type ClaimedOutboxJob,
} from './worker';

export type OutboxJobHandler = (
  job: ClaimedOutboxJob
) => Promise<{ outcome: 'succeeded' | 'cancelled' }>;

export async function processOutboxJobs(
  database: Database,
  input: {
    workerId: string;
    handlers: ReadonlyMap<string, OutboxJobHandler>;
    aggregateIds?: readonly string[];
    limit?: number;
  }
) {
  const jobs = await claimOutboxJobs(database, {
    workerId: input.workerId,
    types: [...input.handlers.keys()],
    aggregateIds: input.aggregateIds,
    limit: input.limit,
  });

  const results = await Promise.all(
    jobs.map(async (job) => {
      const handler = input.handlers.get(job.type)!;
      try {
        const result = await handler(job);
        await completeOutboxJob(database, job, result);
        return { id: job.id, outcome: result.outcome };
      } catch (error) {
        const errorName = error instanceof Error ? error.name : 'UnknownError';
        await completeOutboxJob(database, job, {
          outcome: 'failed',
          errorCode: errorName,
          errorDetail: error instanceof Error ? error.message : undefined,
        });
        return { id: job.id, outcome: 'failed' as const };
      }
    })
  );

  return { claimed: jobs.length, results };
}
