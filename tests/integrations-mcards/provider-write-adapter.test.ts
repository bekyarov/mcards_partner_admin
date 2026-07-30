import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { executeProviderWrite } from '../../modules/integrations-mcards';
import { mensaDistributorOperations } from '../../modules/integrations-mcards';
import { isServerFeatureEnabled } from '../../platform/config/feature-flags';

const connection = {
  id: '91000000-0000-4000-8000-000000000001',
  environment: 'uat' as const,
  apiBaseUrl: 'https://staging-us.mcards.com',
  credentialReference: 'env:MCARDS_WRITE_TEST_TOKEN',
  capabilities: ['distributors.styling.write'],
};

beforeEach(() => {
  process.env.MCARDS_WRITE_TEST_TOKEN = 'Bearer write-test';
  process.env.MCARDS_HMAC_KEY = 'shared-key';
  process.env.MCARDS_HMAC_SECRET = 'shared-secret';
});

afterEach(() => {
  delete process.env.MCARDS_WRITE_TEST_TOKEN;
  delete process.env.MCARDS_HMAC_KEY;
  delete process.env.MCARDS_HMAC_SECRET;
});

describe('guarded provider write transport', () => {
  it('sends the exact registered method, path, body, and correlation once', async () => {
    const providerFetch = vi.fn(async (request: RequestInfo | URL, init?: RequestInit) => {
      expect(String(request)).toBe(
        'https://staging-us.mcards.com/api/distributors/v1/distributor_cards/92000000-0000-4000-8000-000000000001/styling'
      );
      expect(init?.method).toBe('PATCH');
      const expectedBody = JSON.stringify({
        mcash_title: 'Future Bucks',
        gradient_start: '#112233',
      });
      expect(init?.headers).toMatchObject({
        Authorization: `HMAC_256 shared-key;${createHmac('sha256', 'shared-secret').update(expectedBody).digest('hex')}`,
        'X-Correlation-ID': 'mensa-write-correlation',
        'Content-Type': 'application/json',
      });
      expect(JSON.parse(String(init?.body))).toEqual({
        mcash_title: 'Future Bucks',
        gradient_start: '#112233',
      });
      return new Response(
        JSON.stringify({
          styling: {
            mcash_title: 'Future Bucks',
            gradient_start: '#112233',
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json', 'x-request-id': 'provider-write-1' },
        }
      );
    });
    const result = await executeProviderWrite({
      context: { connection, correlationId: 'mensa-write-correlation' },
      operation: mensaDistributorOperations.patchStyling,
      pathParameters: {
        distributor_card_uuid: '92000000-0000-4000-8000-000000000001',
      },
      request: {
        mcash_title: 'Future Bucks',
        gradient_start: '#112233',
      },
      fetch: providerFetch as typeof fetch,
    });
    expect(providerFetch).toHaveBeenCalledTimes(1);
    expect(result.data.styling.mcash_title).toBe('Future Bucks');
    expect(result.evidence).toMatchObject({
      operationKey:
        'distributors.patch.api.distributors.v1.distributor.cards.distributor.card.uuid.styling',
      attempts: 1,
      providerRequestId: 'provider-write-1',
    });
  });

  it('never retries an ambiguous transport outcome', async () => {
    const providerFetch = vi.fn(async () => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    await expect(
      executeProviderWrite({
        context: { connection, correlationId: 'ambiguous-write' },
        operation: mensaDistributorOperations.patchStyling,
        pathParameters: {
          distributor_card_uuid: '92000000-0000-4000-8000-000000000001',
        },
        request: { mcash_title: 'Future Bucks' },
        fetch: providerFetch as typeof fetch,
      })
    ).rejects.toMatchObject({
      name: 'MCardsProviderError',
      code: 'request_timeout',
      retryable: false,
      evidence: { attempts: 1 },
    });
    expect(providerFetch).toHaveBeenCalledTimes(1);
  });
});

describe('server feature flags', () => {
  it('fails closed and accepts only exact registered names', () => {
    expect(
      isServerFeatureEnabled('mcards.commands.distributor_styling', {})
    ).toBe(false);
    expect(
      isServerFeatureEnabled('mcards.commands.distributor_styling', {
        PARTNER_ADMIN_ENABLED_FLAGS:
          'unknown,mcards.commands.distributor_styling',
      })
    ).toBe(true);
    expect(
      isServerFeatureEnabled('mcards.commands.distributor_features', {
        PARTNER_ADMIN_ENABLED_FLAGS:
          'mcards.commands.distributor_styling',
      })
    ).toBe(false);
  });
});
