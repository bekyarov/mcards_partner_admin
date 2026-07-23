import { loadAllowedProviderHosts } from '@/platform/config/environment';
import type {
  MCardsEnvironment,
  MCardsResourceType,
  MappingValidationErrorCategory,
} from '../../domain/integration';

export type MCardsProbeResult = {
  resourceType: MCardsResourceType;
  externalId: string;
  ok: boolean;
  statusCode: number | null;
  requestId: string | null;
  errorCode: string | null;
  errorCategory: MappingValidationErrorCategory | null;
  operatorGuidance: string | null;
};

export type MCardsMappingProbe = (input: {
  apiBaseUrl: string;
  credentialReference: string;
  environment: MCardsEnvironment;
  resourceType: MCardsResourceType;
  externalId: string;
  resources?: readonly {
    resourceType: MCardsResourceType;
    externalId: string;
    isPrimary?: boolean;
  }[];
}) => Promise<MCardsProbeResult>;

type SafeFetchResult =
  | {
      ok: true;
      statusCode: number;
      requestId: string | null;
      body: unknown;
    }
  | {
      ok: false;
      statusCode: number | null;
      requestId: string | null;
      errorCode: string;
    };

function allowedHosts(environment: MCardsEnvironment): ReadonlySet<string> {
  return loadAllowedProviderHosts(process.env, environment);
}

export function isAllowedMCardsOrigin(
  apiBaseUrl: string,
  environment: MCardsEnvironment
) {
  let url: URL;
  try {
    url = new URL(apiBaseUrl);
  } catch {
    return false;
  }
  return (
    url.protocol === 'https:' &&
    url.origin === apiBaseUrl &&
    allowedHosts(environment).has(url.hostname.toLowerCase())
  );
}

function resolveCredential(reference: string): string {
  if (!/^env:MCARDS_[A-Z0-9_]{1,120}$/.test(reference)) {
    throw new Error('unsupported_credential_reference');
  }
  const value = process.env[reference.slice(4)]?.trim();
  if (!value) throw new Error('credential_unavailable');
  return value;
}

export function credentialReferenceIsConfigured(reference: string) {
  try {
    resolveCredential(reference);
    return true;
  } catch {
    return false;
  }
}

function safeRequestId(response: Response): string | null {
  const value =
    response.headers.get('x-request-id') ??
    response.headers.get('x-correlation-id');
  return value?.slice(0, 160) ?? null;
}

function categoryFor(errorCode: string): MappingValidationErrorCategory {
  if (
    errorCode === 'host_not_allowed' ||
    errorCode === 'credential_unavailable' ||
    errorCode === 'unsupported_credential_reference'
  ) {
    return 'configuration';
  }
  if (errorCode === 'upstream_http_401') return 'authentication';
  if (errorCode === 'upstream_http_403') return 'authorization';
  if (errorCode === 'upstream_http_404') return 'not_found';
  if (errorCode === 'relationship_mismatch') return 'relationship_mismatch';
  if (errorCode === 'upstream_timeout') return 'timeout';
  if (errorCode === 'upstream_unavailable') return 'unavailable';
  if (errorCode === 'malformed_response') return 'malformed_response';
  if (/^upstream_http_/.test(errorCode)) return 'provider_error';
  return 'unexpected';
}

export function operatorGuidanceFor(errorCode: string): string {
  const category = categoryFor(errorCode);
  switch (category) {
    case 'configuration':
      return 'Verify the connection environment, approved host, and server credential reference.';
    case 'authentication':
      return 'Rotate or correct the server credential reference, then run a connection health check.';
    case 'authorization':
      return 'Confirm the credential has the documented read role for this reference probe.';
    case 'not_found':
      return 'Confirm the provider UUID and environment; do not create a local replacement mapping.';
    case 'relationship_mismatch':
      return 'Confirm the resource belongs to the mapped Distributor hierarchy before retrying.';
    case 'timeout':
    case 'unavailable':
      return 'Check provider health and retry after connectivity recovers.';
    case 'malformed_response':
      return 'Compare the provider response with the pinned contract before retrying.';
    case 'provider_error':
      return 'Use the provider correlation ID to investigate the upstream failure.';
    default:
      return 'Inspect safe validation evidence and retry only after the cause is understood.';
  }
}

function failure(
  resourceType: MCardsResourceType,
  externalId: string,
  errorCode: string,
  statusCode: number | null = null,
  requestId: string | null = null
): MCardsProbeResult {
  return {
    resourceType,
    externalId,
    ok: false,
    statusCode,
    requestId,
    errorCode,
    errorCategory: categoryFor(errorCode),
    operatorGuidance: operatorGuidanceFor(errorCode),
  };
}

async function safeFetchJson(
  input: {
    apiBaseUrl: string;
    credentialReference: string;
    environment: MCardsEnvironment;
  },
  path: string
): Promise<SafeFetchResult> {
  if (!isAllowedMCardsOrigin(input.apiBaseUrl, input.environment)) {
    return {
      ok: false,
      statusCode: null,
      requestId: null,
      errorCode: 'host_not_allowed',
    };
  }
  let credential: string;
  try {
    credential = resolveCredential(input.credentialReference);
  } catch (error) {
    return {
      ok: false,
      statusCode: null,
      requestId: null,
      errorCode:
        error instanceof Error ? error.message : 'credential_unavailable',
    };
  }
  try {
    const response = await fetch(new URL(path, `${input.apiBaseUrl}/`), {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: credential },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const requestId = safeRequestId(response);
    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status,
        requestId,
        errorCode: `upstream_http_${response.status}`,
      };
    }
    try {
      return {
        ok: true,
        statusCode: response.status,
        requestId,
        body: await response.json(),
      };
    } catch {
      return {
        ok: false,
        statusCode: response.status,
        requestId,
        errorCode: 'malformed_response',
      };
    }
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError');
    return {
      ok: false,
      statusCode: null,
      requestId: null,
      errorCode: timedOut ? 'upstream_timeout' : 'upstream_unavailable',
    };
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function arrayAt(value: unknown, key: string): Record<string, unknown>[] {
  const candidate = record(value)?.[key];
  return Array.isArray(candidate)
    ? candidate.map(record).filter((item): item is Record<string, unknown> => Boolean(item))
    : [];
}

function stringAt(value: unknown, ...keys: string[]): string | null {
  let current: unknown = value;
  for (const key of keys) current = record(current)?.[key];
  return typeof current === 'string' ? current.toLowerCase() : null;
}

function mapped(
  input: Parameters<MCardsMappingProbe>[0],
  resourceType: MCardsResourceType
) {
  return input.resources?.filter((item) => item.resourceType === resourceType) ?? [];
}

function identityMatches(
  body: unknown,
  externalId: string,
  ...paths: string[][]
) {
  const expected = externalId.toLowerCase();
  return paths.some((path) => stringAt(body, ...path) === expected);
}

async function probeResource(
  input: Parameters<MCardsMappingProbe>[0]
): Promise<SafeFetchResult & { relationshipOk?: boolean }> {
  const distributorId = mapped(input, 'distributor')[0]?.externalId;
  const cardIds = mapped(input, 'distributor_card').map(({ externalId }) =>
    externalId.toLowerCase()
  );
  switch (input.resourceType) {
    case 'distributor':
      return safeFetchJson(
        input,
        `/api/distributors/v1/distributors/${input.externalId}`
      );
    case 'marketer': {
      const result = await safeFetchJson(
        input,
        `/api/distributors/v1/marketers/${input.externalId}`
      );
      if (!result.ok || !distributorId) return result;
      const distributor = await safeFetchJson(
        input,
        `/api/admin_api/v1/distributors?marketer_uuid=${encodeURIComponent(input.externalId)}&per_page=100`
      );
      if (!distributor.ok) return distributor;
      return {
        ...result,
        relationshipOk: arrayAt(distributor.body, 'distributors').some(
          (item) =>
            stringAt(item, 'uuid') === distributorId.toLowerCase() ||
            stringAt(item, 'distributor_uuid') === distributorId.toLowerCase()
        ),
      };
    }
    case 'distributor_card': {
      if (!distributorId) {
        return {
          ok: false,
          statusCode: null,
          requestId: null,
          errorCode: 'relationship_mismatch',
        };
      }
      const result = await safeFetchJson(
        input,
        `/api/admin_api/v1/distributor_cards?distributor_uuid=${encodeURIComponent(distributorId)}&per_page=100`
      );
      if (!result.ok) return result;
      return {
        ...result,
        relationshipOk: arrayAt(result.body, 'distributor_cards').some(
          (item) =>
            (stringAt(item, 'uuid') ??
              stringAt(item, 'distributor_card_uuid')) ===
              input.externalId.toLowerCase() &&
            (!stringAt(item, 'distributor_uuid') ||
              stringAt(item, 'distributor_uuid') === distributorId.toLowerCase())
        ),
      };
    }
    case 'currency': {
      const result = await safeFetchJson(
        input,
        `/api/currency/currencies/${input.externalId}`
      );
      if (!result.ok || cardIds.length === 0) return result;
      const association = await safeFetchJson(
        input,
        `/api/currency/currencies/${input.externalId}/distributor_cards?per_page=100`
      );
      if (!association.ok) return association;
      return {
        ...result,
        relationshipOk: arrayAt(association.body, 'distributor_cards').some(
          (item) =>
            cardIds.includes(
              stringAt(item, 'distributor_card_uuid') ?? ''
            )
        ),
      };
    }
    case 'currency_provider':
      return safeFetchJson(
        input,
        `/api/currency/currency_providers/${input.externalId}`
      );
    case 'gateway': {
      const result = await safeFetchJson(
        input,
        `/api/payments/payment_gateways/${input.externalId}`
      );
      if (!result.ok || cardIds.length === 0) return result;
      const gateway =
        record(result.body)?.payment_gateway ?? result.body;
      return {
        ...result,
        relationshipOk: arrayAt(
          gateway,
          'payment_gateway_syndicated_distributor_cards'
        ).some((item) =>
          cardIds.includes(stringAt(item, 'distributor_card_uuid') ?? '')
        ),
      };
    }
  }
}

function identityPaths(resourceType: MCardsResourceType): string[][] {
  switch (resourceType) {
    case 'distributor':
      return [['distributor_uuid'], ['distributor', 'distributor_uuid']];
    case 'marketer':
      return [['marketer_uuid'], ['marketer', 'marketer_uuid']];
    case 'currency':
      return [['currency_uuid'], ['currency', 'currency_uuid']];
    case 'currency_provider':
      return [
        ['currency_provider_uuid'],
        ['currency_provider', 'currency_provider_uuid'],
      ];
    case 'gateway':
      return [
        ['payment_gateway_uuid'],
        ['payment_gateway', 'payment_gateway_uuid'],
      ];
    case 'distributor_card':
      return [];
  }
}

export const probeMCardsResource: MCardsMappingProbe = async (input) => {
  const result = await probeResource(input);
  if (!result.ok) {
    return failure(
      input.resourceType,
      input.externalId,
      result.errorCode,
      result.statusCode,
      result.requestId
    );
  }
  const paths = identityPaths(input.resourceType);
  const identityOk =
    paths.length === 0 || identityMatches(result.body, input.externalId, ...paths);
  if (!identityOk || result.relationshipOk === false) {
    return failure(
      input.resourceType,
      input.externalId,
      'relationship_mismatch',
      result.statusCode,
      result.requestId
    );
  }
  return {
    resourceType: input.resourceType,
    externalId: input.externalId,
    ok: true,
    statusCode: result.statusCode,
    requestId: result.requestId,
    errorCode: null,
    errorCategory: null,
    operatorGuidance: null,
  };
};

export async function probeMCardsConnection(input: {
  apiBaseUrl: string;
  credentialReference: string;
  environment: MCardsEnvironment;
}) {
  const result = await safeFetchJson(
    input,
    '/api/distributors/v1/distributors?page=1&per_page=1'
  );
  if (result.ok) {
    return {
      ok: true as const,
      statusCode: result.statusCode,
      requestId: result.requestId,
      errorCode: null,
      errorCategory: null,
      operatorGuidance: null,
    };
  }
  return {
    ok: false as const,
    statusCode: result.statusCode,
    requestId: result.requestId,
    errorCode: result.errorCode,
    errorCategory: categoryFor(result.errorCode),
    operatorGuidance: operatorGuidanceFor(result.errorCode),
  };
}
