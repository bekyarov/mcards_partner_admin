import { describe, expect, it } from 'vitest';
import { databaseTimestamp } from '../../platform/db/timestamp';

describe('databaseTimestamp', () => {
  it('preserves timestamps already decoded as Date instances', () => {
    const timestamp = new Date('2026-07-22T16:00:00.000Z');
    expect(databaseTimestamp(timestamp)).toBe(timestamp);
  });

  it('normalizes raw PostgreSQL timestamp strings', () => {
    expect(databaseTimestamp('2026-07-22 16:00:00+00').toISOString()).toBe(
      '2026-07-22T16:00:00.000Z'
    );
  });

  it('rejects malformed database values', () => {
    expect(() => databaseTimestamp('not-a-timestamp')).toThrow(
      'Database returned an invalid timestamp'
    );
  });
});
