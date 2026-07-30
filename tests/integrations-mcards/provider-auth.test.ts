import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  providerCredentialIsConfigured,
  providerFamilyForPath,
  resolveProviderAuthorization,
} from '../../modules/integrations-mcards/infrastructure/http/provider-auth';

function signature(secret: string, body = '') {
  return createHmac('sha256', secret).update(body).digest('hex');
}

describe('mCards provider HMAC authentication', () => {
  it('signs reads with the shared HMAC credentials', () => {
    const authorization = resolveProviderAuthorization({
      family: 'distributors',
      credentialReference: 'env:MCARDS_HMAC_KEY',
      environment: {
        MCARDS_HMAC_KEY: 'shared-key',
        MCARDS_HMAC_SECRET: 'shared-secret',
      },
    });

    expect(authorization).toBe(
      `HMAC_256 shared-key;${signature('shared-secret')}`
    );
  });

  it('signs the exact write body and prefers a complete API-specific pair', () => {
    const body = JSON.stringify({ mcash_title: 'Future Bucks' });
    const authorization = resolveProviderAuthorization({
      family: 'distributors',
      body,
      credentialReference: 'env:MCARDS_HMAC_KEY',
      environment: {
        MCARDS_HMAC_KEY: 'shared-key',
        MCARDS_HMAC_SECRET: 'shared-secret',
        MCARDS_DISTRIBUTORS_HMAC_KEY: 'distributors-key',
        MCARDS_DISTRIBUTORS_HMAC_SECRET: 'distributors-secret',
      },
    });

    expect(authorization).toBe(
      `HMAC_256 distributors-key;${signature('distributors-secret', body)}`
    );
  });

  it('fails closed when an API-specific or referenced HMAC pair is incomplete', () => {
    expect(() =>
      resolveProviderAuthorization({
        family: 'currency',
        credentialReference: 'env:MCARDS_HMAC_KEY',
        environment: {
          MCARDS_HMAC_KEY: 'shared-key',
          MCARDS_HMAC_SECRET: 'shared-secret',
          MCARDS_CURRENCY_HMAC_KEY: 'currency-key',
        },
      })
    ).toThrow('credential_unavailable');

    expect(
      providerCredentialIsConfigured('env:MCARDS_HMAC_KEY_NEXT', {
        MCARDS_HMAC_KEY_NEXT: 'next-key',
      })
    ).toBe(false);
  });

  it('supports versioned HMAC references and legacy prebuilt headers', () => {
    expect(
      providerCredentialIsConfigured('env:MCARDS_HMAC_KEY_NEXT', {
        MCARDS_HMAC_KEY_NEXT: 'next-key',
        MCARDS_HMAC_SECRET_NEXT: 'next-secret',
      })
    ).toBe(true);

    expect(
      resolveProviderAuthorization({
        family: 'payment',
        credentialReference: 'env:MCARDS_LEGACY_TOKEN',
        environment: {
          MCARDS_LEGACY_TOKEN: 'Bearer legacy',
        },
      })
    ).toBe('Bearer legacy');
  });

  it('maps every modern provider route prefix to its API family', () => {
    expect(providerFamilyForPath('/api/distributors/v1/distributors')).toBe(
      'distributors'
    );
    expect(providerFamilyForPath('/api/cards/v1/distributor_cards')).toBe(
      'cards'
    );
    expect(providerFamilyForPath('/api/currency/currencies')).toBe('currency');
    expect(providerFamilyForPath('/api/payments/payment_gateways')).toBe(
      'payment'
    );
    expect(providerFamilyForPath('/api/webhook/supported_event_types')).toBe(
      'webhooks'
    );
    expect(providerFamilyForPath('/api/admin_api/v1/features')).toBe('admin');
    expect(providerFamilyForPath('/api/marketer_api/v1/features')).toBe(
      'marketer'
    );
  });
});
