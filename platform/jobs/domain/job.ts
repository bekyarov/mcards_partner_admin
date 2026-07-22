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
