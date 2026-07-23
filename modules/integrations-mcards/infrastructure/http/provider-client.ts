import { randomUUID } from 'node:crypto';
import { isAllowedMCardsOrigin } from './mapping-probe';
import {
  MCardsProviderError,
  type ProviderOperation,
  type ProviderRateLimit,
  type ProviderRequestContext,
  type ProviderRequestEvidence,
  type ProviderResponse,
} from '../../domain/provider-adapter';
import { composeProviderPath, explainProviderCapability } from './operation-registry';

type ProviderFetch = typeof fetch;

function credential(reference: string) {
  if (!/^env:MCARDS_[A-Z0-9_]{1,120}$/.test(reference)) return null;
  return process.env[reference.slice(4)]?.trim() || null;
}

function boundedInteger(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function rateLimit(response: Response): ProviderRateLimit {
  const retryAfter = boundedInteger(response.headers.get('retry-after'));
  const reset = response.headers.get('x-ratelimit-reset');
  const resetNumber = boundedInteger(reset);
  return {
    limit: boundedInteger(response.headers.get('x-ratelimit-limit')),
    remaining: boundedInteger(response.headers.get('x-ratelimit-remaining')),
    resetAt: resetNumber
      ? new Date(resetNumber < 10_000_000_000 ? resetNumber * 1000 : resetNumber)
          .toISOString()
      : null,
    retryAfterSeconds: retryAfter === null ? null : Math.min(retryAfter, 60),
  };
}

const emptyRateLimit: ProviderRateLimit = {
  limit: null,
  remaining: null,
  resetAt: null,
  retryAfterSeconds: null,
};

function safeCode(status: number) {
  if (status === 401) return 'provider_authentication' as const;
  if (status === 403) return 'provider_authorization' as const;
  if (status === 404) return 'provider_not_found' as const;
  if (status === 429) return 'rate_limited' as const;
  return 'provider_error' as const;
}

export async function executeProviderRead<T>(input: {
  context: ProviderRequestContext;
  operation: ProviderOperation<T>;
  pathParameters?: Readonly<Record<string, string>>;
  query?: Readonly<Record<string, string | number | boolean | null | undefined>>;
  timeoutMs?: number;
  maximumAttempts?: number;
  fetch?: ProviderFetch;
}): Promise<ProviderResponse<T>> {
  const attemptedAt = new Date().toISOString();
  const correlationId = input.context.correlationId || randomUUID();
  const baseEvidence = {
    operationKey: input.operation.key,
    connectionId: input.context.connection.id,
    environment: input.context.connection.environment,
    correlationId,
    attemptedAt,
  };
  const fail = (
    code: ConstructorParameters<typeof MCardsProviderError>[0]['code'],
    message: string,
    additions: Partial<ProviderRequestEvidence> & {
      statusCode?: number | null;
      retryable?: boolean;
    } = {}
  ): never => {
    throw new MCardsProviderError({
      code,
      message,
      statusCode: additions.statusCode,
      retryable: additions.retryable,
      evidence: {
        ...baseEvidence,
        providerRequestId: null,
        succeededAt: null,
        attempts: 0,
        rateLimit: emptyRateLimit,
        ...additions,
      },
    });
  };

  const capability = explainProviderCapability({
    operationKey: input.operation.key,
    environment: input.context.connection.environment,
    connectionCapabilities: input.context.connection.capabilities,
  });
  if (!capability.available) {
    fail('operation_unavailable', capability.reason);
  }
  if (
    !isAllowedMCardsOrigin(
      input.context.connection.apiBaseUrl,
      input.context.connection.environment
    )
  ) {
    fail('host_not_allowed', 'The connection host is not approved.');
  }
  const token = credential(input.context.connection.credentialReference);
  const authorization =
    token ??
    fail('credential_unavailable', 'The server credential is unavailable.');

  const path = composeProviderPath(
    input.operation,
    input.pathParameters ?? {},
    input.query
  );
  const requestUrl = new URL(path, `${input.context.connection.apiBaseUrl}/`);
  if (requestUrl.origin !== input.context.connection.apiBaseUrl) {
    fail('host_not_allowed', 'The operation attempted to change provider origin.');
  }

  const maximumAttempts = Math.max(1, Math.min(input.maximumAttempts ?? 2, 3));
  const providerFetch = input.fetch ?? fetch;
  let lastResponse: Response | null = null;
  for (let attempt = 1; attempt <= maximumAttempts; attempt += 1) {
    try {
      const response = await providerFetch(requestUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: authorization,
          'X-Correlation-ID': correlationId,
        },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(Math.min(input.timeoutMs ?? 10_000, 30_000)),
      });
      lastResponse = response;
      const evidence: ProviderRequestEvidence = {
        ...baseEvidence,
        providerRequestId:
          response.headers.get('x-request-id')?.slice(0, 160) ??
          response.headers.get('x-correlation-id')?.slice(0, 160) ??
          null,
        succeededAt: null,
        attempts: attempt,
        rateLimit: rateLimit(response),
      };
      if (!response.ok) {
        const retryable = response.status === 429 || response.status >= 500;
        if (retryable && attempt < maximumAttempts) continue;
        fail(safeCode(response.status), `Provider returned HTTP ${response.status}.`, {
          ...evidence,
          statusCode: response.status,
          retryable,
        });
      }
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        fail('malformed_response', 'Provider response was not valid JSON.', {
          ...evidence,
          statusCode: response.status,
        });
      }
      const parsed = input.operation.responseSchema.safeParse(body);
      if (!parsed.success) {
        fail('malformed_response', 'Provider response did not match the pinned contract.', {
          ...evidence,
          statusCode: response.status,
        });
      }
      return {
        data: parsed.data as T,
        evidence: { ...evidence, succeededAt: new Date().toISOString() },
      };
    } catch (error) {
      if (error instanceof MCardsProviderError) throw error;
      const timedOut =
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError');
      if (attempt < maximumAttempts) continue;
      fail(timedOut ? 'request_timeout' : 'provider_error', 'Provider request failed.', {
        providerRequestId: null,
        succeededAt: null,
        attempts: attempt,
        rateLimit: lastResponse ? rateLimit(lastResponse) : emptyRateLimit,
        retryable: true,
      });
    }
  }
  return fail('provider_error', 'Provider request failed.');
}
