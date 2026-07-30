import { describe, expect, it } from 'vitest';
import {
  assertMappingResourceSet,
  normalizeCredentialReference,
  normalizeMCardsBaseUrl,
} from '../../modules/integrations-mcards/domain/integration';

describe('mCards integration invariants', () => {
  it('accepts only an HTTPS origin as the API base URL', () => {
    expect(normalizeMCardsBaseUrl('https://uat-us.mcards.com/')).toBe(
      'https://uat-us.mcards.com'
    );
    for (const value of [
      'http://uat-us.mcards.com',
      'https://user:secret@uat-us.mcards.com',
      'https://uat-us.mcards.com/api',
      'https://uat-us.mcards.com?secret=value',
    ]) {
      expect(() => normalizeMCardsBaseUrl(value)).toThrow();
    }
  });

  it('stores only constrained server environment references', () => {
    expect(normalizeCredentialReference(' env:MCARDS_UAT_API_KEY ')).toBe(
      'env:MCARDS_UAT_API_KEY'
    );
    expect(() => normalizeCredentialReference('secret-value')).toThrow();
    expect(() => normalizeCredentialReference('env:DATABASE_URL')).toThrow();
  });

  it('requires one Distributor and a primary card whenever cards are mapped', () => {
    expect(() =>
      assertMappingResourceSet([
        {
          resourceType: 'distributor',
          externalId: '11111111-1111-4111-8111-111111111111',
        },
        {
          resourceType: 'distributor_card',
          externalId: '22222222-2222-4222-8222-222222222222',
          isPrimary: true,
        },
      ])
    ).not.toThrow();
    expect(() =>
      assertMappingResourceSet([
        {
          resourceType: 'distributor',
          externalId: '11111111-1111-4111-8111-111111111111',
        },
      ])
    ).not.toThrow();
    expect(() =>
      assertMappingResourceSet([
        {
          resourceType: 'distributor',
          externalId: '11111111-1111-4111-8111-111111111111',
        },
        {
          resourceType: 'distributor_card',
          externalId: '22222222-2222-4222-8222-222222222222',
        },
      ])
    ).toThrow(/primary card/i);
    expect(() =>
      assertMappingResourceSet([
        {
          resourceType: 'distributor',
          externalId: '11111111-1111-4111-8111-111111111111',
        },
        {
          resourceType: 'distributor_card',
          externalId: '22222222-2222-4222-8222-222222222222',
          isPrimary: true,
        },
        {
          resourceType: 'distributor_card',
          externalId: '22222222-2222-4222-8222-222222222222',
        },
      ])
    ).toThrow(/duplicate/i);
    expect(() =>
      assertMappingResourceSet([
        {
          resourceType: 'distributor',
          externalId: '11111111-1111-4111-8111-111111111111',
        },
        {
          resourceType: 'distributor_card',
          externalId: '22222222-2222-4222-8222-222222222222',
          isPrimary: true,
        },
        {
          resourceType: 'gateway',
          externalId: '33333333-3333-4333-8333-333333333333',
        },
        {
          resourceType: 'gateway',
          externalId: '44444444-4444-4444-8444-444444444444',
        },
      ])
    ).toThrow(/at most one gateway/i);
  });
});
