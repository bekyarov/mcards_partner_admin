import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  MCardsProviderError,
  assertMappingUsesConnection,
  baselineProviderOperations,
  composeProviderPath,
  createMCardsProviderPorts,
  executeProviderRead,
  explainProviderCapability,
  normalizeCoordinate,
  normalizeDecimalString,
  normalizeMinorUnits,
  normalizePage,
  normalizeProviderDate,
  normalizeProviderUuid,
  registeredProviderOperations,
  registerProviderOperation,
} from '../../modules/integrations-mcards';

const fixtureDirectory = fileURLToPath(
  new URL('../fixtures/mcards/l01/', import.meta.url)
);
const connection = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  environment: 'uat' as const,
  apiBaseUrl: 'https://staging-us.mcards.com',
  credentialReference: 'env:MCARDS_ADAPTER_TEST_TOKEN',
  capabilities: [
    'distributors.read',
    'cards.read',
    'currency.read',
    'payment.read',
    'webhooks.read',
    'admin.read',
    'marketer.read',
  ],
};

async function fixture(name: string) {
  return readFile(`${fixtureDirectory}${name}.json`, 'utf8');
}

beforeEach(() => {
  process.env.MCARDS_ADAPTER_TEST_TOKEN = 'Bearer fixture-only';
});

afterEach(() => {
  delete process.env.MCARDS_ADAPTER_TEST_TOKEN;
  vi.restoreAllMocks();
});

describe('modern mCards adapter contract', () => {
  it('is idempotent across hot reloads but rejects a conflicting operation key', () => {
    const key = `test.hmr.${crypto.randomUUID()}`;
    const operation = {
      key,
      family: 'distributors' as const,
      method: 'GET' as const,
      pathTemplate: '/api/distributors/v1/hmr_test',
      capability: 'distributors.read',
      environments: ['uat'] as const,
      responseSchema: z.object({ ok: z.boolean() }),
    };

    expect(() => registerProviderOperation(operation)).not.toThrow();
    expect(() =>
      registerProviderOperation({
        ...operation,
        responseSchema: z.object({ ok: z.boolean(), refreshed: z.boolean() }),
      })
    ).not.toThrow();
    expect(
      registeredProviderOperations().filter(
        (registered) => registered.key === key
      )
    ).toHaveLength(1);
    expect(() =>
      registerProviderOperation({
        ...operation,
        pathTemplate: '/api/distributors/v1/conflicting_path',
      })
    ).toThrow('duplicate_provider_operation');
  });

  it('has a separate registered read operation for every supported API family', () => {
    expect(
      [...new Set(registeredProviderOperations().map(({ family }) => family))].sort()
    ).toEqual([
        'admin',
        'cards',
        'currency',
        'distributors',
        'marketer',
        'payment',
        'webhooks',
      ]);
    expect(
      registeredProviderOperations().some(({ family }) =>
        (family as string).includes('card_distribution')
      )
    ).toBe(false);
    const ports = createMCardsProviderPorts();
    expect(Object.values(ports).map(({ family }) => family).sort()).toEqual([
      'admin',
      'cards',
      'currency',
      'distributors',
      'marketer',
      'payment',
      'webhooks',
    ]);
  });

  it.each(['success', 'empty', 'pagination'])(
    'validates the %s provider fixture and retains request evidence',
    async (name) => {
      const response = await executeProviderRead({
        context: { connection, correlationId: 'correlation-1' },
        operation: baselineProviderOperations.distributorsCardholders,
        fetch: vi.fn(async () =>
          new Response(await fixture(name), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'X-Request-ID': `provider-${name}`,
              'X-RateLimit-Limit': '100',
              'X-RateLimit-Remaining': '72',
            },
          })
        ),
      });
      expect(response.evidence).toMatchObject({
        operationKey: baselineProviderOperations.distributorsCardholders.key,
        connectionId: connection.id,
        correlationId: 'correlation-1',
        providerRequestId: `provider-${name}`,
        attempts: 1,
        rateLimit: { limit: 100, remaining: 72 },
      });
      expect(response.evidence.succeededAt).not.toBeNull();
    }
  );

  it('rejects malformed success data instead of returning an empty result', async () => {
    await expect(
      executeProviderRead({
        context: { connection, correlationId: 'correlation-malformed' },
        operation: baselineProviderOperations.distributorsCardholders,
        fetch: vi.fn(async () =>
          new Response(await fixture('malformed'), { status: 200 })
        ),
      })
    ).rejects.toMatchObject({
      code: 'malformed_response',
      retryable: false,
    });
  });

  it('bounds retryable failures and preserves provider and rate-limit evidence', async () => {
    const providerFetch = vi.fn(async () =>
      Response.json(
        { error: 'limited' },
        {
          status: 429,
          headers: {
            'Retry-After': '120',
            'X-Request-ID': 'limited-request',
          },
        }
      )
    );
    await expect(
      executeProviderRead({
        context: { connection, correlationId: 'correlation-limited' },
        operation: baselineProviderOperations.distributorsCardholders,
        maximumAttempts: 2,
        fetch: providerFetch,
      })
    ).rejects.toMatchObject({
      code: 'rate_limited',
      statusCode: 429,
      retryable: true,
      evidence: {
        attempts: 2,
        providerRequestId: 'limited-request',
        rateLimit: { retryAfterSeconds: 60 },
      },
    });
    expect(providerFetch).toHaveBeenCalledTimes(2);
  });

  it('bounds timeout retries and returns a typed failure', async () => {
    const providerFetch = vi.fn(async () => {
      throw new DOMException('timeout', 'TimeoutError');
    });
    await expect(
      executeProviderRead({
        context: { connection, correlationId: 'correlation-timeout' },
        operation: baselineProviderOperations.distributorsCardholders,
        maximumAttempts: 3,
        fetch: providerFetch,
      })
    ).rejects.toMatchObject({
      code: 'request_timeout',
      retryable: true,
      evidence: { attempts: 3 },
    });
    expect(providerFetch).toHaveBeenCalledTimes(3);
  });

  it('rejects user-composed origins, path traversal, missing capability, and cross-connection mappings', async () => {
    await expect(
      executeProviderRead({
        context: {
          connection: {
            ...connection,
            apiBaseUrl: 'https://attacker.example',
          },
          correlationId: 'correlation-host',
        },
        operation: baselineProviderOperations.distributorsCardholders,
        fetch: vi.fn(),
      })
    ).rejects.toMatchObject({ code: 'host_not_allowed' });

    expect(() =>
      composeProviderPath(
        {
          ...baselineProviderOperations.cardsDistributorCards,
          pathTemplate: '/api/cards/v1/cards/{card_uuid}',
        },
        { card_uuid: '../foreign' }
      )
    ).toThrow('unsafe_provider_path_parameter');

    expect(
      explainProviderCapability({
        operationKey: baselineProviderOperations.paymentGateways.key,
        environment: 'uat',
        connectionCapabilities: [],
      })
    ).toEqual({
      available: false,
      reason: 'connection_missing_capability:payment.read',
    });

    expect(() =>
      assertMappingUsesConnection(
        connection.id,
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        baselineProviderOperations.cardsDistributorCards.key
      )
    ).toThrow(MCardsProviderError);
  });

  it('normalizes provider boundary values without losing monetary precision', () => {
    expect(
      normalizeProviderUuid('AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA')
    ).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    expect(normalizeProviderDate('2026-07-23T10:00:00+02:00')).toBe(
      '2026-07-23T08:00:00.000Z'
    );
    expect(normalizeCoordinate('45.75', 'latitude')).toBe(45.75);
    expect(normalizeDecimalString('-1000000000000000.000001')).toBe(
      '-1000000000000000.000001'
    );
    expect(normalizeMinorUnits('-900719925474099300')).toBe(
      BigInt('-900719925474099300')
    );
    expect(normalizePage({ page: 2, perPage: 100 })).toEqual({
      page: 2,
      perPage: 100,
    });
    expect(() => normalizePage({ perPage: 101 })).toThrow('invalid_pagination');
  });
});
