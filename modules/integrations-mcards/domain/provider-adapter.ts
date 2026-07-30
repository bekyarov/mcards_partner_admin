import { z } from 'zod';
import type { MCardsEnvironment } from './integration';

export const mCardsApiFamilies = [
  'distributors',
  'cards',
  'currency',
  'payment',
  'webhooks',
  'admin',
  'marketer',
] as const;

export type MCardsApiFamily = (typeof mCardsApiFamilies)[number];

export const providerErrorCodes = [
  'operation_unavailable',
  'connection_unavailable',
  'mapping_unavailable',
  'mapping_connection_mismatch',
  'host_not_allowed',
  'credential_unavailable',
  'request_timeout',
  'rate_limited',
  'provider_authentication',
  'provider_authorization',
  'provider_not_found',
  'provider_error',
  'malformed_response',
] as const;

export type ProviderErrorCode = (typeof providerErrorCodes)[number];

export type ProviderRateLimit = {
  limit: number | null;
  remaining: number | null;
  resetAt: string | null;
  retryAfterSeconds: number | null;
};

export type ProviderRequestEvidence = {
  operationKey: string;
  connectionId: string;
  environment: MCardsEnvironment;
  correlationId: string;
  providerRequestId: string | null;
  attemptedAt: string;
  succeededAt: string | null;
  attempts: number;
  rateLimit: ProviderRateLimit;
};

export class MCardsProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly statusCode: number | null;
  readonly retryable: boolean;
  readonly evidence: ProviderRequestEvidence;

  constructor(input: {
    code: ProviderErrorCode;
    message: string;
    statusCode?: number | null;
    retryable?: boolean;
    evidence: ProviderRequestEvidence;
  }) {
    super(input.message);
    this.name = 'MCardsProviderError';
    this.code = input.code;
    this.statusCode = input.statusCode ?? null;
    this.retryable = input.retryable ?? false;
    this.evidence = input.evidence;
  }
}

export type ProviderOperation<T> = {
  key: string;
  family: MCardsApiFamily;
  method: 'GET';
  pathTemplate: string;
  capability: string;
  environments: readonly MCardsEnvironment[];
  responseSchema: z.ZodType<T>;
};

export type ProviderWriteOperation<TRequest, TResponse> = {
  key: string;
  family: MCardsApiFamily;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  pathTemplate: string;
  capability: string;
  environments: readonly MCardsEnvironment[];
  requestSchema: z.ZodType<TRequest>;
  responseSchema: z.ZodType<TResponse>;
  requestEncoding: 'json' | 'multipart' | 'none';
  successStatuses: readonly number[];
};

export type ProviderConnection = {
  id: string;
  environment: MCardsEnvironment;
  apiBaseUrl: string;
  credentialReference: string;
  capabilities: readonly string[];
};

export type ProviderRequestContext = {
  connection: ProviderConnection;
  correlationId: string;
};

export type ProviderResponse<T> = {
  data: T;
  evidence: ProviderRequestEvidence;
};

export const providerRecordSchema = z.record(z.string(), z.unknown());
export const providerRecordListSchema = z.union([
  z.array(providerRecordSchema),
  z.object({ data: z.array(providerRecordSchema) }).passthrough(),
]);
