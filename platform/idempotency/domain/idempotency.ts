export const idempotencyStates = ['in_progress', 'completed', 'failed'] as const;
export type IdempotencyState = (typeof idempotencyStates)[number];

export class IdempotencyKeyConflictError extends Error {
  constructor(key: string) {
    super(`Idempotency key ${key} was reused with a different request`);
    this.name = 'IdempotencyKeyConflictError';
  }
}

export class IdempotencyRequestInProgressError extends Error {
  constructor(key: string) {
    super(`Idempotent request ${key} is already in progress`);
    this.name = 'IdempotencyRequestInProgressError';
  }
}
