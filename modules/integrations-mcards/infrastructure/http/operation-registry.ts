import {
  mCardsApiFamilies,
  type MCardsApiFamily,
  type ProviderOperation,
  type ProviderWriteOperation,
} from '../../domain/provider-adapter';
import type { MCardsEnvironment } from '../../domain/integration';

type AnyOperation = ProviderOperation<unknown>;
type AnyWriteOperation = ProviderWriteOperation<unknown, unknown>;

const operations = new Map<string, AnyOperation>();
const writeOperations = new Map<string, AnyWriteOperation>();

function sameOperationContract(
  left: AnyOperation | AnyWriteOperation,
  right: AnyOperation | AnyWriteOperation
) {
  return (
    left.family === right.family &&
    left.method === right.method &&
    left.pathTemplate === right.pathTemplate &&
    left.capability === right.capability &&
    [...left.environments].sort().join(',') ===
      [...right.environments].sort().join(',') &&
    (left.method === 'GET' ||
      (right.method !== 'GET' &&
        left.requestEncoding === right.requestEncoding &&
        [...left.successStatuses].sort().join(',') ===
          [...right.successStatuses].sort().join(',')))
  );
}

export function registerProviderOperation<T>(
  operation: ProviderOperation<T>
): ProviderOperation<T> {
  if (!mCardsApiFamilies.includes(operation.family)) {
    throw new Error('unsupported_api_family');
  }
  if (
    operation.method !== 'GET' ||
    !operation.pathTemplate.startsWith('/') ||
    operation.pathTemplate.startsWith('//') ||
    operation.pathTemplate.includes('://') ||
    operation.pathTemplate.includes('?') ||
    operation.pathTemplate.includes('#')
  ) {
    throw new Error('unsafe_provider_operation');
  }
  const existing = operations.get(operation.key);
  if (
    writeOperations.has(operation.key) ||
    (existing && !sameOperationContract(existing, operation))
  ) {
    throw new Error('duplicate_provider_operation');
  }
  // Turbopack can retain this registry while re-evaluating operation modules.
  // Replacing an identical contract is safe and adopts refreshed Zod schemas.
  operations.set(operation.key, operation as AnyOperation);
  return operation;
}

export function registerProviderWriteOperation<TRequest, TResponse>(
  operation: ProviderWriteOperation<TRequest, TResponse>
): ProviderWriteOperation<TRequest, TResponse> {
  if (!mCardsApiFamilies.includes(operation.family)) {
    throw new Error('unsupported_api_family');
  }
  if (
    !['POST', 'PATCH', 'PUT', 'DELETE'].includes(operation.method)
    || !operation.pathTemplate.startsWith('/')
    || operation.pathTemplate.startsWith('//')
    || operation.pathTemplate.includes('://')
    || operation.pathTemplate.includes('?')
    || operation.pathTemplate.includes('#')
    || operation.successStatuses.length === 0
  ) {
    throw new Error('unsafe_provider_write_operation');
  }
  const existing = writeOperations.get(operation.key);
  if (
    operations.has(operation.key) ||
    (existing && !sameOperationContract(existing, operation))
  ) {
    throw new Error('duplicate_provider_operation');
  }
  // See the GET registration note above regarding development hot reload.
  writeOperations.set(operation.key, operation as AnyWriteOperation);
  return operation;
}

export function registeredProviderWriteOperations() {
  return [...writeOperations.values()];
}

export function providerOperation(key: string): AnyOperation | null {
  return operations.get(key) ?? null;
}

export function providerWriteOperation(
  key: string
): AnyWriteOperation | null {
  return writeOperations.get(key) ?? null;
}

export function registeredProviderOperations(): readonly AnyOperation[] {
  return [...operations.values()];
}

export function explainProviderCapability(input: {
  operationKey: string;
  environment: MCardsEnvironment;
  connectionCapabilities: readonly string[];
}):
  | { available: true; family: MCardsApiFamily }
  | { available: false; reason: string } {
  const operation =
    providerOperation(input.operationKey)
    ?? providerWriteOperation(input.operationKey);
  if (!operation) return { available: false, reason: 'operation_not_registered' };
  if (!operation.environments.includes(input.environment)) {
    return {
      available: false,
      reason: `operation_not_available_in_${input.environment}`,
    };
  }
  if (
    !input.connectionCapabilities.includes('*') &&
    !input.connectionCapabilities.includes(operation.capability)
  ) {
    return {
      available: false,
      reason: `connection_missing_capability:${operation.capability}`,
    };
  }
  return { available: true, family: operation.family };
}

export function composeProviderPath(
  operation: Pick<AnyOperation | AnyWriteOperation, 'pathTemplate'>,
  pathParameters: Readonly<Record<string, string>>,
  query: Readonly<Record<string, string | number | boolean | null | undefined>> = {}
) {
  const expected = [...operation.pathTemplate.matchAll(/\{([^}]+)\}/g)].map(
    (match) => match[1]
  );
  if (
    expected.some((key) => !(key in pathParameters)) ||
    Object.keys(pathParameters).some((key) => !expected.includes(key))
  ) {
    throw new Error('invalid_provider_path_parameters');
  }
  let path = operation.pathTemplate;
  for (const key of expected) {
    const value = pathParameters[key];
    if (!value || value.includes('/') || value.includes('?') || value.includes('#')) {
      throw new Error('unsafe_provider_path_parameter');
    }
    path = path.replace(`{${key}}`, encodeURIComponent(value));
  }
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== null && value !== undefined) search.set(key, String(value));
  }
  return search.size ? `${path}?${search}` : path;
}
