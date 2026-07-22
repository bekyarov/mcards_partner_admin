import { describe, expect, it } from 'vitest';
import {
  getMCardsJwtVerificationConfig,
  shouldSkipMCardsVerification,
} from '../../lib/auth/mcards-verification-config';

const completeEnvironment = {
  NODE_ENV: 'production',
  MCARDS_JWKS_URL: 'https://issuer.example/.well-known/jwks.json',
  MCARDS_JWT_ISSUER: 'https://issuer.example/, https://backup.example/',
  MCARDS_JWT_AUDIENCE: 'network-builder, network-builder-admin',
};

describe('getMCardsJwtVerificationConfig', () => {
  it('requires and normalizes the verification boundary', () => {
    const config = getMCardsJwtVerificationConfig(completeEnvironment);

    expect(config.jwksUrl.toString()).toBe(
      'https://issuer.example/.well-known/jwks.json'
    );
    expect(config.issuers).toEqual([
      'https://issuer.example/',
      'https://backup.example/',
    ]);
    expect(config.audiences).toEqual([
      'network-builder',
      'network-builder-admin',
    ]);
  });

  it('rejects a missing issuer', () => {
    expect(() =>
      getMCardsJwtVerificationConfig({
        ...completeEnvironment,
        MCARDS_JWT_ISSUER: undefined,
      })
    ).toThrow('Missing MCARDS_JWT_ISSUER environment variable');
  });

  it('rejects a missing audience', () => {
    expect(() =>
      getMCardsJwtVerificationConfig({
        ...completeEnvironment,
        MCARDS_JWT_AUDIENCE: undefined,
      })
    ).toThrow('Missing MCARDS_JWT_AUDIENCE environment variable');
  });

  it('requires HTTPS for production JWKS', () => {
    expect(() =>
      getMCardsJwtVerificationConfig({
        ...completeEnvironment,
        MCARDS_JWKS_URL: 'http://issuer.example/jwks.json',
      })
    ).toThrow('MCARDS_JWKS_URL must use HTTPS in production');
  });
});

describe('shouldSkipMCardsVerification', () => {
  it('allows the explicit bypass only in development', () => {
    expect(
      shouldSkipMCardsVerification({
        ...completeEnvironment,
        NODE_ENV: 'development',
        MCARDS_SKIP_VERIFICATION: 'true',
      })
    ).toBe(true);

    expect(
      shouldSkipMCardsVerification({
        ...completeEnvironment,
        NODE_ENV: 'production',
        MCARDS_SKIP_VERIFICATION: 'true',
      })
    ).toBe(false);
  });
});
