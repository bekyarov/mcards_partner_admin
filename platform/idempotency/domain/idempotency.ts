export const idempotencyStates = ['in_progress', 'completed', 'failed'] as const;
export type IdempotencyState = (typeof idempotencyStates)[number];

export class InvalidIdempotencyClaimError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidIdempotencyClaimError';
  }
}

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

export function validateIdempotencyClaim(input: {
  operation: string;
  key: string;
  expiresAt: Date;
  now: Date;
}) {
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(input.operation)) {
    throw new InvalidIdempotencyClaimError(
      'Idempotency operation must use a namespaced stable identifier'
    );
  }
  if (!input.key || input.key.length > 200) {
    throw new InvalidIdempotencyClaimError(
      'Idempotency key must contain between 1 and 200 characters'
    );
  }
  if (
    Number.isNaN(input.expiresAt.getTime())
    || input.expiresAt.getTime() <= input.now.getTime()
  ) {
    throw new InvalidIdempotencyClaimError(
      'Idempotency expiry must be in the future'
    );
  }
}
