import { describe, expect, it } from 'vitest';
import {
  InvalidIdempotencyClaimError,
  validateIdempotencyClaim,
} from '../../platform/idempotency/domain/idempotency';

describe('idempotency claim contract', () => {
  const now = new Date('2026-07-23T10:00:00.000Z');

  it('accepts a future, namespaced claim', () => {
    expect(() =>
      validateIdempotencyClaim({
        operation: 'organizations.create',
        key: 'request-123',
        expiresAt: new Date('2026-07-24T10:00:00.000Z'),
        now,
      })
    ).not.toThrow();
  });

  it.each([
    { operation: 'create', key: 'request', expiresAt: new Date('2026-07-24') },
    { operation: 'organizations.create', key: '', expiresAt: new Date('2026-07-24') },
    { operation: 'organizations.create', key: 'request', expiresAt: now },
  ])('rejects unsafe claim fields', (input) => {
    expect(() => validateIdempotencyClaim({ ...input, now })).toThrow(
      InvalidIdempotencyClaimError
    );
  });
});
