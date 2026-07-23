export const outboxJobStatuses = [
  'pending',
  'processing',
  'succeeded',
  'dead_letter',
  'cancelled',
] as const;
export type OutboxJobStatus = (typeof outboxJobStatuses)[number];

export const jobAttemptOutcomes = [
  'succeeded',
  'cancelled',
  'retry_scheduled',
  'dead_letter',
] as const;
export type JobAttemptOutcome = (typeof jobAttemptOutcomes)[number];

export class OutboxIdempotencyConflictError extends Error {
  constructor(idempotencyKey: string) {
    super(`Outbox idempotency key ${idempotencyKey} was reused for different work`);
    this.name = 'OutboxIdempotencyConflictError';
  }
}

export class OutboxLeaseLostError extends Error {
  constructor(jobId: string) {
    super(`Outbox lease was lost before job ${jobId} could be completed`);
    this.name = 'OutboxLeaseLostError';
  }
}

export class NonRetryableJobError extends Error {
  constructor(
    public readonly code: string,
    message = code
  ) {
    super(message);
    this.name = 'NonRetryableJobError';
  }
}

export function outboxRetryDelaySeconds(attemptCount: number) {
  const normalizedAttempt = Math.max(1, Math.trunc(attemptCount));
  return Math.min(15 * 2 ** (normalizedAttempt - 1), 60 * 60);
}
