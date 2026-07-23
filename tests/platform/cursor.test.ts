import { describe, expect, it } from 'vitest';
import {
  decodeKeysetCursor,
  encodeKeysetCursor,
  InvalidCursorError,
  normalizedPageSize,
} from '../../platform/api/cursor';

describe('keyset pagination cursor', () => {
  const id = '51437f66-6b72-4e3a-9dea-9107ab3cfca7';

  it('round trips a versioned timestamp and UUID', () => {
    const encoded = encodeKeysetCursor({
      timestamp: new Date('2026-07-23T10:00:00.000Z'),
      id,
    });
    expect(encoded).not.toContain('2026-07-23');
    expect(decodeKeysetCursor(encoded)).toEqual({
      v: 1,
      at: '2026-07-23T10:00:00.000Z',
      id,
    });
  });

  it('rejects malformed, oversized, and unsupported cursors', () => {
    for (const cursor of [
      'not-json',
      'a'.repeat(513),
      Buffer.from(JSON.stringify({ v: 2, at: 'bad', id })).toString(
        'base64url'
      ),
    ]) {
      expect(() => decodeKeysetCursor(cursor)).toThrow(InvalidCursorError);
    }
  });

  it('normalizes bounded page sizes', () => {
    expect(normalizedPageSize(null)).toBe(25);
    expect(normalizedPageSize('10')).toBe(10);
    expect(normalizedPageSize(500)).toBe(100);
    expect(() => normalizedPageSize('1.5')).toThrow(InvalidCursorError);
  });
});
