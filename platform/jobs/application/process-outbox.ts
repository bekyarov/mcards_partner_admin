import type { Database } from '@/lib/db';
import {
  claimOutboxJobs,
  completeOutboxJob,
  type ClaimedOutboxJob,
} from './worker';
import { NonRetryableJobError } from '../domain/job';

export type OutboxJobHandler = (
  job: ClaimedOutboxJob
) => Promise<
  | { outcome: 'succeeded' | 'cancelled' }
  | {
      outcome: 'failed';
      errorCode: string;
      errorDetail?: string;
      retryable?: boolean;
    }
>;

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
      let result:
        | { outcome: 'succeeded' | 'cancelled' }
        | {
            outcome: 'failed';
            errorCode: string;
            errorDetail?: string;
            retryable?: boolean;
          };
      try {
        result = await handler(job);
      } catch (error) {
        const nonRetryable = error instanceof NonRetryableJobError;
        const errorName = nonRetryable
          ? error.code
          : error instanceof Error
            ? error.name
            : 'UnknownError';
        result = {
          outcome: 'failed',
          errorCode: errorName,
          retryable: !nonRetryable,
        };
      }
      await completeOutboxJob(database, job, result);
      return { id: job.id, outcome: result.outcome };
    })
  );

  return { claimed: jobs.length, results };
}
