type AuthEnvironment = {
  NODE_ENV?: string;
  AUTH_BYPASS_ENABLED?: string;
};

/**
 * Authentication is fail-closed by default. A local prototype may opt out
 * explicitly, but a deployed production process can never honor the bypass.
 */
export function resolveAuthEnabled(environment: AuthEnvironment): boolean {
  const bypassRequested = environment.AUTH_BYPASS_ENABLED === 'true';

  if (environment.NODE_ENV === 'production' && bypassRequested) {
    throw new Error('AUTH_BYPASS_ENABLED cannot be used in production');
  }

  return !bypassRequested;
}

export const AUTH_ENABLED = resolveAuthEnabled(process.env);
