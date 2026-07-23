import type {
  MCardsEnvironment,
  MCardsResourceType,
} from '../../domain/integration';

export type MCardsProbeResult = {
  resourceType: MCardsResourceType;
  externalId: string;
  ok: boolean;
  statusCode: number | null;
  requestId: string | null;
  errorCode: string | null;
};

export type MCardsMappingProbe = (input: {
  apiBaseUrl: string;
  credentialReference: string;
  environment: MCardsEnvironment;
  resourceType: MCardsResourceType;
  externalId: string;
}) => Promise<MCardsProbeResult>;

function allowedHosts(environment: MCardsEnvironment): Set<string> {
  const key =
    environment === 'production'
      ? 'MCARDS_PRODUCTION_ALLOWED_API_HOSTS'
      : 'MCARDS_UAT_ALLOWED_API_HOSTS';
  const configured = process.env[key]?.split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  return new Set(
    configured?.length
      ? configured
      : environment === 'production'
        ? ['mcards.com']
        : ['uat-us.mcards.com']
  );
}

function resolveCredential(reference: string): string {
  if (!reference.startsWith('env:')) {
    throw new Error('unsupported_credential_reference');
  }
  const value = process.env[reference.slice(4)];
  if (!value) throw new Error('credential_unavailable');
  return value;
}

function resourcePath(resourceType: MCardsResourceType, externalId: string) {
  switch (resourceType) {
    case 'distributor':
      return `/api/distributors/v1/distributors/${externalId}`;
    case 'distributor_card':
      return `/api/distributors/v1/distributor_cards/${externalId}`;
    case 'currency':
      return `/api/currency/currencies/${externalId}`;
  }
}

function safeRequestId(response: Response): string | null {
  const value =
    response.headers.get('x-request-id') ??
    response.headers.get('x-correlation-id');
  return value?.slice(0, 160) ?? null;
}

export const probeMCardsResource: MCardsMappingProbe = async (input) => {
  const baseUrl = new URL(input.apiBaseUrl);
  if (
    baseUrl.protocol !== 'https:' ||
    !allowedHosts(input.environment).has(baseUrl.hostname)
  ) {
    return {
      resourceType: input.resourceType,
      externalId: input.externalId,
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
      resourceType: input.resourceType,
      externalId: input.externalId,
      ok: false,
      statusCode: null,
      requestId: null,
      errorCode: error instanceof Error ? error.message : 'credential_unavailable',
    };
  }

  const url = new URL(
    resourcePath(input.resourceType, input.externalId),
    `${input.apiBaseUrl}/`
  );
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: credential },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    return {
      resourceType: input.resourceType,
      externalId: input.externalId,
      ok: response.ok,
      statusCode: response.status,
      requestId: safeRequestId(response),
      errorCode: response.ok ? null : `upstream_http_${response.status}`,
    };
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError');
    return {
      resourceType: input.resourceType,
      externalId: input.externalId,
      ok: false,
      statusCode: null,
      requestId: null,
      errorCode: timedOut ? 'upstream_timeout' : 'upstream_unavailable',
    };
  }
};
