import { NextRequest, NextResponse } from 'next/server';
import type { ZodError } from 'zod';

export type ApiErrorDetails = Readonly<Record<string, unknown>>;

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: ApiErrorDetails,
    public readonly responseHeaders?: Readonly<Record<string, string>>
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static unauthorized(message = 'Authentication is required') {
    return new ApiError('unauthorized', message, 401);
  }

  static forbidden(message = 'You do not have access to this resource') {
    return new ApiError('forbidden', message, 403);
  }

  static notFound(message = 'The requested resource was not found') {
    return new ApiError('not_found', message, 404);
  }

  static conflict(code: string, message: string, details?: ApiErrorDetails) {
    return new ApiError(code, message, 409, details);
  }

  static rateLimited(retryAfterSeconds: number) {
    const retryAfter = Math.max(1, Math.ceil(retryAfterSeconds));
    return new ApiError(
      'rate_limited',
      'Too many requests',
      429,
      { retryAfterSeconds: retryAfter },
      { 'retry-after': String(retryAfter) }
    );
  }

  static validation(error: ZodError) {
    return new ApiError(
      'invalid_request',
      'The request contains invalid fields',
      400,
      {
        fields: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          code: issue.code,
          message: issue.message,
        })),
      }
    );
  }
}

type RouteContext = { params: Promise<Record<string, string>> };
type RouteHandler = (
  request: NextRequest,
  context: RouteContext
) => Promise<Response>;

const requestIdPattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const resolvedRequestIds = new WeakMap<Request, string>();

export function requestIdFor(request: Request): string {
  const resolved = resolvedRequestIds.get(request);
  if (resolved) return resolved;
  const supplied = request.headers.get('x-request-id')?.trim();
  const requestId = supplied && requestIdPattern.test(supplied)
    ? supplied
    : crypto.randomUUID();
  resolvedRequestIds.set(request, requestId);
  return requestId;
}

export function apiHandler(handler: RouteHandler): RouteHandler {
  return async (request, context) => {
    const requestId = requestIdFor(request);
    try {
      const response = await handler(request, context);
      response.headers.set('x-request-id', requestId);
      return response;
    } catch (error) {
      return apiErrorResponse(error, requestId);
    }
  };
}

export function apiErrorResponse(
  error: unknown,
  requestId: string
): NextResponse {
  const mapped = mapApiError(error);
  if (mapped.status >= 500) {
    console.error(
      JSON.stringify({
        event: 'api.unhandled_error',
        requestId,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      })
    );
  }

  const response = NextResponse.json(
    {
      error: {
        code: mapped.code,
        message: mapped.message,
        requestId,
        ...(mapped.details ? { details: mapped.details } : {}),
      },
    },
    {
      status: mapped.status,
      headers: {
        'cache-control': 'no-store',
        'x-request-id': requestId,
        ...mapped.responseHeaders,
      },
    }
  );
  return response;
}

function mapApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === '40001' || error.code === '40P01')
  ) {
    return ApiError.conflict(
      'concurrent_update',
      'The resource changed while it was being saved. Retry the request.'
    );
  }
  if (
    error instanceof Error &&
    error.name === 'MCardsProviderError' &&
    'code' in error &&
    'evidence' in error
  ) {
    const providerError = error as Error & {
      code: string;
      statusCode?: number | null;
      evidence: {
        operationKey?: string;
        correlationId?: string;
        providerRequestId?: string | null;
        attemptedAt?: string;
        succeededAt?: string | null;
      };
    };
    const status =
      providerError.code === 'rate_limited'
        ? 503
        : providerError.code === 'provider_not_found'
          ? 404
          : providerError.code.includes('mapping')
            ? 409
            : 502;
    return new ApiError(providerError.code, 'Provider data is unavailable', status, {
      operationKey: providerError.evidence.operationKey,
      correlationId: providerError.evidence.correlationId,
      providerRequestId: providerError.evidence.providerRequestId,
      lastAttemptAt: providerError.evidence.attemptedAt,
      lastSuccessAt: providerError.evidence.succeededAt,
    });
  }
  if (error instanceof Error) {
    if (error.name === 'SessionIdentityUnavailableError') {
      return new ApiError(
        'session_identity_unavailable',
        'Session verification is temporarily unavailable',
        503
      );
    }
    if (error.name === 'RequestAccessDeniedError') {
      return ApiError.forbidden();
    }
    if (error.name.startsWith('Idempotency')) {
      return ApiError.conflict(
        'idempotency_conflict',
        'The idempotency key conflicts with an existing request'
      );
    }
    if (error.name === 'OperationalDataInvariantError') {
      const code =
        'code' in error && typeof error.code === 'string'
          ? error.code
          : 'operational_data_conflict';
      const notFound = code.endsWith('_not_found');
      const invalid = code.startsWith('invalid_');
      return new ApiError(
        code,
        invalid
          ? 'The operational data request is invalid'
          : notFound
            ? 'The operational data resource was not found'
            : 'The operational data request conflicts with current state',
        invalid ? 400 : notFound ? 404 : 409
      );
    }
    if (error.name === 'ConfigurationValidationError') {
      return new ApiError(
        'invalid_configuration',
        'The configuration document is invalid',
        400,
        {
          fields:
            'issues' in error && Array.isArray(error.issues)
              ? error.issues
              : [],
        }
      );
    }
    if (
      error.name === 'ConfigurationInvariantError'
      || error.name === 'EntitlementInvariantError'
      || error.name === 'AgencyFeaturePolicyInvariantError'
      || error.name === 'FeatureCatalogInvariantError'
    ) {
      const code =
        'code' in error && typeof error.code === 'string'
          ? error.code
          : 'configuration_conflict';
      return new ApiError(
        code,
        code.endsWith('_not_found')
          ? 'The configuration resource was not found'
          : 'The configuration request conflicts with current state',
        code.endsWith('_not_found') ? 404 : 409
      );
    }
    if (error.name === 'SiteValidationError') {
      return new ApiError(
        'invalid_site_document',
        'The site document is invalid',
        400,
        {
          fields:
            'issues' in error && Array.isArray(error.issues)
              ? error.issues
              : [],
        }
      );
    }
    if (error.name === 'SiteInvariantError') {
      const code =
        'code' in error && typeof error.code === 'string'
          ? error.code
          : 'site_conflict';
      const serviceUnavailable = new Set([
        'site_asset_scanner_unavailable',
        'site_asset_storage_unavailable',
        'site_binding_adapter_unavailable',
        'site_domain_provider_unavailable',
      ]).has(code);
      const invalid =
        code.endsWith('_invalid') ||
        code === 'site_asset_decode_failed' ||
        code === 'site_asset_integrity_failed';
      return new ApiError(
        code,
        serviceUnavailable
          ? 'A required site service is temporarily unavailable'
          : invalid
            ? 'The site request is invalid'
            : code.endsWith('_not_found')
          ? 'The site resource was not found'
          : 'The site request conflicts with current state',
        serviceUnavailable
          ? 503
          : invalid
            ? 400
            : code.endsWith('_not_found')
              ? 404
              : 409
      );
    }
    if (error.name === 'ProviderCommandInvariantError') {
      const code =
        'code' in error && typeof error.code === 'string'
          ? error.code
          : 'provider_command_conflict';
      const status =
        code === 'provider_command_disabled'
        || code.startsWith('provider_contract_gate_')
        || code.endsWith('_unavailable')
          ? 503
          : code === 'configuration_asset_invalid'
            || code.endsWith('_invalid')
            || code === 'provider_command_reconciliation_invalid'
            ? 400
          : code.endsWith('_not_found')
            ? 404
            : 409;
      return new ApiError(
        code,
        status === 503
          ? 'Provider commands are temporarily unavailable'
          : status === 404
            ? 'The provider command resource was not found'
            : 'The provider command conflicts with current state',
        status
      );
    }
    if (error.name === 'ProviderWritesBlockedError') {
      return ApiError.conflict(
        'provider_writes_blocked',
        'Provider writes are blocked pending governance reconciliation'
      );
    }
    if (error.message === 'Unauthorized') {
      return ApiError.unauthorized();
    }
    if (error.message.includes('Forbidden')) {
      return ApiError.forbidden();
    }
    if (error.name.endsWith('NotFoundError')) {
      return ApiError.notFound();
    }
    if (
      [
        'provider_child_mapping_mismatch',
        'provider_distributor_mapping_mismatch',
        'provider_program_mapping_mismatch',
        'provider_marketer_mapping_mismatch',
      ].includes(error.message)
    ) {
      return ApiError.notFound();
    }
    if (error.message === 'invalid_provider_query') {
      return new ApiError('invalid_request', 'The provider query is invalid', 400);
    }
  }
  if (
    typeof error === 'object'
    && error !== null
    && 'code' in error
    && ['23505', '23514', '23P01'].includes(String(error.code))
  ) {
    return ApiError.conflict(
      'resource_conflict',
      'The requested change conflicts with current state'
    );
  }
  return new ApiError(
    'internal_error',
    'An unexpected error occurred',
    500
  );
}
