import { describe, expect, it } from 'vitest';
import { resolveAuthEnabled } from '../../lib/auth/config';

describe('resolveAuthEnabled', () => {
  it('enables authentication by default', () => {
    expect(resolveAuthEnabled({ NODE_ENV: 'development' })).toBe(true);
  });

  it('allows an explicit bypass outside production', () => {
    expect(
      resolveAuthEnabled({
        NODE_ENV: 'development',
        AUTH_BYPASS_ENABLED: 'true',
      })
    ).toBe(false);
  });

  it('rejects a production bypass', () => {
    expect(() =>
      resolveAuthEnabled({
        NODE_ENV: 'production',
        AUTH_BYPASS_ENABLED: 'true',
      })
    ).toThrow('AUTH_BYPASS_ENABLED cannot be used in production');
  });

  it('does not interpret arbitrary truthy strings as a bypass', () => {
    expect(
      resolveAuthEnabled({
        NODE_ENV: 'development',
        AUTH_BYPASS_ENABLED: 'yes',
      })
    ).toBe(true);
  });
});
