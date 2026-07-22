import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  canonicalSha256,
  CanonicalValueError,
} from '../../platform/idempotency/canonical';

describe('canonical request encoding', () => {
  it('sorts object keys recursively while preserving array order', () => {
    expect(
      canonicalJson({ z: 1, nested: { b: true, a: 'first' }, rows: [2, 1] })
    ).toBe('{"nested":{"a":"first","b":true},"rows":[2,1],"z":1}');
  });

  it('produces the same hash for semantically equivalent key order', async () => {
    await expect(canonicalSha256({ b: 2, a: 1 })).resolves.toBe(
      await canonicalSha256({ a: 1, b: 2 })
    );
  });

  it('rejects values that cannot be represented safely', () => {
    expect(() => canonicalJson({ value: Number.NaN })).toThrow(
      CanonicalValueError
    );
    expect(() => canonicalJson({ at: new Date() })).toThrow(CanonicalValueError);
  });
});
