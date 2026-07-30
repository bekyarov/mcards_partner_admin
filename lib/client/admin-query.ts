import {
  queryOptions,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';

export const adminQueryFreshness = {
  operational: 30_000,
  analytics: 60_000,
  configuration: 120_000,
} as const;

export const adminQueryKeys = {
  all: ['admin'] as const,
  distributor: (organizationId: string) =>
    ['admin', 'distributor', organizationId] as const,
  distributorOperation: (organizationId: string, surface: string) =>
    [
      'admin',
      'distributor',
      organizationId,
      'operations',
      surface,
    ] as const,
  distributorOverview: (organizationId: string) =>
    ['admin', 'distributor', organizationId, 'overview'] as const,
  distributorAnalytics: (organizationId: string) =>
    ['admin', 'distributor', organizationId, 'analytics'] as const,
  distributorGatedIntents: (organizationId: string) =>
    ['admin', 'distributor', organizationId, 'gated-intents'] as const,
  distributorCardholder: (organizationId: string, cardholderId: string) =>
    [
      'admin',
      'distributor',
      organizationId,
      'cardholders',
      cardholderId,
    ] as const,
  partner: (organizationId: string) =>
    ['admin', 'partner', organizationId] as const,
  partnerPortfolio: (organizationId: string) =>
    ['admin', 'partner', organizationId, 'portfolio'] as const,
  partnerDistribution: (organizationId: string) =>
    ['admin', 'partner', organizationId, 'provider-distribution'] as const,
  invitationBatch: (organizationId: string, batchId: string) =>
    [
      'admin',
      'organization',
      organizationId,
      'invitation-batch',
      batchId,
    ] as const,
  site: (organizationId: string, siteType: string) =>
    ['admin', 'site', organizationId, siteType] as const,
  siteResource: (
    organizationId: string,
    siteType: string,
    siteId: string,
    resource: string
  ) =>
    [
      'admin',
      'site',
      organizationId,
      siteType,
      siteId,
      resource,
    ] as const,
} as const;

type ApiErrorPayload = {
  error?: string | { code?: string; message?: string };
  message?: string;
};

export class AdminApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(input: {
    status: number;
    code?: string | null;
    message: string;
  }) {
    super(input.message);
    this.name = 'AdminApiError';
    this.status = input.status;
    this.code = input.code ?? null;
  }
}

function errorDetails(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== 'object') {
    return { code: null, message: fallback };
  }
  const value = payload as ApiErrorPayload;
  if (typeof value.error === 'string') {
    return { code: value.error, message: value.message ?? value.error };
  }
  return {
    code: value.error?.code ?? null,
    message:
      value.error?.message ??
      value.error?.code ??
      value.message ??
      fallback,
  };
}

export async function fetchPrivateJson<T>(
  url: string,
  init: RequestInit = {},
  fallback = 'Request failed'
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  const response = await fetch(url, {
    ...init,
    headers,
    cache: 'no-store',
    credentials: 'same-origin',
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const details = errorDetails(payload, fallback);
    throw new AdminApiError({
      status: response.status,
      code: details.code,
      message: details.message,
    });
  }
  return payload as T;
}

export function privateQueryOptions<T>(input: {
  queryKey: QueryKey;
  url: string;
  staleTime?: number;
  fallback?: string;
  enabled?: boolean;
}) {
  return queryOptions({
    queryKey: input.queryKey,
    queryFn: ({ signal }) =>
      fetchPrivateJson<T>(
        input.url,
        {
          signal,
          headers: { 'X-Request-ID': crypto.randomUUID() },
        },
        input.fallback
      ),
    staleTime: input.staleTime ?? adminQueryFreshness.operational,
    enabled: input.enabled,
  });
}

export function distributorOperationQueryOptions<T>(
  organizationId: string,
  surface: string,
  url: string
) {
  return privateQueryOptions<T>({
    queryKey: adminQueryKeys.distributorOperation(organizationId, surface),
    url,
    fallback: 'Provider read failed',
  });
}

export function distributorAnalyticsQueryOptions<T>(organizationId: string) {
  return privateQueryOptions<T>({
    queryKey: adminQueryKeys.distributorAnalytics(organizationId),
    url: `/api/v1/distributors/${organizationId}/analytics`,
    staleTime: adminQueryFreshness.analytics,
    fallback: 'Analytics failed',
  });
}

export function partnerPortfolioQueryOptions<T>(organizationId: string) {
  return privateQueryOptions<T>({
    queryKey: adminQueryKeys.partnerPortfolio(organizationId),
    url: `/api/v1/organizations/${organizationId}/portfolio`,
    staleTime: adminQueryFreshness.analytics,
    fallback: 'Portfolio failed',
  });
}

export type PartnerDistributionQueryResult<
  TDiagnostics = unknown,
  TIntent = unknown,
> = {
  diagnostics: TDiagnostics;
  intents: TIntent[];
};

export function partnerDistributionQueryOptions<
  TDiagnostics = unknown,
  TIntent = unknown,
>(organizationId: string) {
  const root = `/api/v1/organizations/${organizationId}/provider-distribution`;
  return queryOptions({
    queryKey: adminQueryKeys.partnerDistribution(organizationId),
    queryFn: async ({ signal }): Promise<
      PartnerDistributionQueryResult<TDiagnostics, TIntent>
    > => {
      const [diagnostics, intentPayload] = await Promise.all([
        fetchPrivateJson<TDiagnostics>(
          root,
          {
            signal,
            headers: { 'X-Request-ID': crypto.randomUUID() },
          },
          'Provider diagnostics failed'
        ),
        fetchPrivateJson<{ intents?: TIntent[] }>(
          `${root}/intents`,
          {
            signal,
            headers: { 'X-Request-ID': crypto.randomUUID() },
          },
          'Provider intents failed'
        ),
      ]);
      return {
        diagnostics,
        intents: intentPayload.intents ?? [],
      };
    },
    staleTime: adminQueryFreshness.analytics,
  });
}

function distributorOperationPath(
  organizationId: string,
  surface: 'cardholders' | 'transactions' | 'campaigns'
) {
  const root = `/api/v1/distributors/${organizationId}/operations`;
  if (surface === 'cardholders') return `${root}/cardholders?perPage=40`;
  if (surface === 'campaigns') {
    return `${root}/activity/campaigns?perPage=40`;
  }
  return `${root}/activity/transactions?perPage=40`;
}

export async function prefetchAdminNavigation(
  queryClient: QueryClient,
  input: {
    href: string;
    organizationId: string;
    organizationType: 'partner' | 'distributor';
  }
) {
  const { href, organizationId, organizationType } = input;
  if (organizationType === 'partner') {
    if (
      href === '/networks/admin/transactions' ||
      href === '/networks/admin/analytics'
    ) {
      await queryClient.prefetchQuery(
        partnerPortfolioQueryOptions(organizationId)
      );
    } else if (href === '/networks/admin/provider') {
      await queryClient.prefetchQuery(
        partnerDistributionQueryOptions(organizationId)
      );
    }
    return;
  }

  const root = `/networks/${organizationId}/admin`;
  if (href === `${root}/cardholders`) {
    await queryClient.prefetchQuery(
      distributorOperationQueryOptions(
        organizationId,
        'cardholders',
        distributorOperationPath(organizationId, 'cardholders')
      )
    );
  } else if (href === `${root}/transactions`) {
    await queryClient.prefetchQuery(
      distributorOperationQueryOptions(
        organizationId,
        'transactions',
        distributorOperationPath(organizationId, 'transactions')
      )
    );
  } else if (href === `${root}/campaigns`) {
    await queryClient.prefetchQuery(
      distributorOperationQueryOptions(
        organizationId,
        'campaigns',
        distributorOperationPath(organizationId, 'campaigns')
      )
    );
  } else if (href === `${root}/analytics`) {
    await queryClient.prefetchQuery(
      distributorAnalyticsQueryOptions(organizationId)
    );
  }
}
