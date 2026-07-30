const databaseConnectivityCodes = new Set([
  'CONNECT_TIMEOUT',
  'CONNECTION_CLOSED',
  'CONNECTION_DESTROYED',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
]);

export class SessionIdentityUnavailableError extends Error {
  readonly code = 'session_identity_unavailable';

  constructor(cause: unknown) {
    super('Session identity verification is temporarily unavailable', {
      cause,
    });
    this.name = 'SessionIdentityUnavailableError';
  }
}

function errorCode(error: unknown) {
  return typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
    ? error.code
    : null;
}

export function isDatabaseConnectivityError(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    const code = errorCode(current);
    if (code && databaseConnectivityCodes.has(code)) return true;
    current =
      typeof current === 'object' && current !== null && 'cause' in current
        ? current.cause
        : null;
  }
  return false;
}
