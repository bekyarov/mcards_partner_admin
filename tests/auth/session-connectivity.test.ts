import { describe, expect, it } from 'vitest';
import { isDatabaseConnectivityError } from '../../lib/auth/session-errors';

describe('session database connectivity errors', () => {
  it.each([
    'CONNECT_TIMEOUT',
    'ECONNREFUSED',
    'ECONNRESET',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'ENOTFOUND',
    'EAI_AGAIN',
  ])('recognizes %s as a temporary connectivity failure', (code) => {
    expect(isDatabaseConnectivityError({ code })).toBe(true);
  });

  it('walks wrapped query errors without classifying ordinary SQL failures', () => {
    expect(
      isDatabaseConnectivityError({
        message: 'Failed query',
        cause: { cause: { code: 'CONNECT_TIMEOUT' } },
      })
    ).toBe(true);
    expect(isDatabaseConnectivityError({ code: '23505' })).toBe(false);
  });
});
