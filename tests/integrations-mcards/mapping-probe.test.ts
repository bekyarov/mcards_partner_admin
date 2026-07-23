import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  probeMCardsConnection,
  probeMCardsResource,
} from '../../modules/integrations-mcards/infrastructure/http/mapping-probe';

const distributorId = '11111111-1111-4111-8111-111111111111';
const cardId = '22222222-2222-4222-8222-222222222222';

const base = {
  apiBaseUrl: 'https://staging-us.mcards.com',
  credentialReference: 'env:MCARDS_PROBE_TEST_TOKEN',
  environment: 'uat' as const,
};

beforeEach(() => {
  process.env.MCARDS_PROBE_TEST_TOKEN = 'Bearer test-only';
});

afterEach(() => {
  delete process.env.MCARDS_PROBE_TEST_TOKEN;
  vi.unstubAllGlobals();
});

describe('mCards safe reference probes', () => {
  it('rejects environment/host confusion before any request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = await probeMCardsConnection({
      ...base,
      environment: 'production',
    });
    expect(result).toMatchObject({
      ok: false,
      errorCode: 'host_not_allowed',
      errorCategory: 'configuration',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('classifies missing credentials without exposing their reference', async () => {
    delete process.env.MCARDS_PROBE_TEST_TOKEN;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = await probeMCardsConnection(base);
    expect(result).toMatchObject({
      ok: false,
      errorCode: 'credential_unavailable',
      errorCategory: 'configuration',
    });
    expect(JSON.stringify(result)).not.toContain('MCARDS_PROBE_TEST_TOKEN');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires a card to be returned under the mapped Distributor', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          distributor_cards: [
            {
              uuid: cardId,
              distributor_uuid: '99999999-9999-4999-8999-999999999999',
            },
          ],
          pagination: { page: 1, per_page: 100, count: 1, total_count: 1 },
        })
      )
    );
    const result = await probeMCardsResource({
      ...base,
      resourceType: 'distributor_card',
      externalId: cardId,
      resources: [
        { resourceType: 'distributor', externalId: distributorId },
        {
          resourceType: 'distributor_card',
          externalId: cardId,
          isPrimary: true,
        },
      ],
    });
    expect(result).toMatchObject({
      ok: false,
      errorCode: 'relationship_mismatch',
      errorCategory: 'relationship_mismatch',
    });
  });

  it('classifies provider failures, malformed JSON, and timeouts safely', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 503 }))
    );
    await expect(probeMCardsConnection(base)).resolves.toMatchObject({
      errorCode: 'upstream_http_503',
      errorCategory: 'provider_error',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response('not-json', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );
    await expect(probeMCardsConnection(base)).resolves.toMatchObject({
      errorCode: 'malformed_response',
      errorCategory: 'malformed_response',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('timed out', 'TimeoutError');
      })
    );
    await expect(probeMCardsConnection(base)).resolves.toMatchObject({
      errorCode: 'upstream_timeout',
      errorCategory: 'timeout',
    });
  });
});
