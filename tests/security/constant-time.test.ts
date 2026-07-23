import { describe, expect, it } from 'vitest';
import { constantTimeEqual } from '../../platform/security/constant-time';

describe('constant-time secret comparison', () => {
  it('accepts equal values and rejects different values of any length', () => {
    expect(constantTimeEqual('same-secret', 'same-secret')).toBe(true);
    expect(constantTimeEqual('same-secret', 'different-secret')).toBe(false);
    expect(constantTimeEqual('short', 'a-much-longer-secret')).toBe(false);
    expect(constantTimeEqual('', '')).toBe(true);
  });
});
