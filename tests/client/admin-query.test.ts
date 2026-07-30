import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AdminApiError,
  adminQueryKeys,
  fetchPrivateJson,
  prefetchAdminNavigation,
} from '@/lib/client/admin-query';
import { createAppQueryClient } from '@/lib/client/query-client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('admin query cache', () => {
  it('uses bounded, memory-only freshness defaults without multiplying API retries', () => {
    const client = createAppQueryClient();
    const queries = client.getDefaultOptions().queries;

    expect(queries?.staleTime).toBe(30_000);
    expect(queries?.gcTime).toBe(300_000);
    expect(queries?.refetchOnWindowFocus).toBe(true);
    expect(
      queries?.retry instanceof Function
        ? queries.retry(
            0,
            new AdminApiError({
              status: 503,
              message: 'Provider unavailable',
            })
          )
        : null
    ).toBe(false);
  });

  it('keeps identical Agency portfolio prefetches in one organization-scoped entry', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          source: 'local_provider_projection',
          distributors: [],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = createAppQueryClient();
    const organizationId = '4d9ca813-cbe7-455f-98a8-e656fea5b68f';

    await prefetchAdminNavigation(client, {
      href: '/networks/admin/transactions',
      organizationId,
      organizationType: 'partner',
    });
    await prefetchAdminNavigation(client, {
      href: '/networks/admin/analytics',
      organizationId,
      organizationType: 'partner',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      client.getQueryData(adminQueryKeys.partnerPortfolio(organizationId))
    ).toMatchObject({ source: 'local_provider_projection' });
  });

  it('forces private no-store fetches and preserves structured API errors', async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.cache).toBe('no-store');
      expect(init?.credentials).toBe('same-origin');
      return new Response(
        JSON.stringify({
          error: { code: 'mapping_unavailable', message: 'Mapping missing' },
        }),
        { status: 409, headers: { 'content-type': 'application/json' } }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchPrivateJson('/api/private')).rejects.toMatchObject({
      name: 'AdminApiError',
      status: 409,
      code: 'mapping_unavailable',
      message: 'Mapping missing',
    });
  });
});
