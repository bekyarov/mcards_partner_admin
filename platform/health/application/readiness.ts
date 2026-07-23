export type ReadinessCheck = {
  name: string;
  status: 'ready' | 'degraded' | 'failed';
  critical: boolean;
  durationMs: number;
  code: string;
};

export type ReadinessProbe = () => Promise<{
  status: 'ready' | 'degraded' | 'failed';
  code: string;
}>;

export async function evaluateReadiness(input: {
  checks: ReadonlyArray<{
    name: string;
    critical: boolean;
    probe: ReadinessProbe;
  }>;
  timeoutMs: number;
  now?: () => Date;
}) {
  const observedAt = (input.now ?? (() => new Date()))();
  const checks = await Promise.all(
    input.checks.map(async (check): Promise<ReadinessCheck> => {
      const startedAt = performance.now();
      try {
        const result = await withTimeout(check.probe(), input.timeoutMs);
        return {
          name: check.name,
          critical: check.critical,
          status: result.status,
          code: result.code,
          durationMs: Math.round(performance.now() - startedAt),
        };
      } catch (error) {
        return {
          name: check.name,
          critical: check.critical,
          status: 'failed',
          code:
            error instanceof ReadinessTimeoutError
              ? 'probe_timeout'
              : 'probe_failed',
          durationMs: Math.round(performance.now() - startedAt),
        };
      }
    })
  );

  const criticalFailure = checks.some(
    (check) => check.critical && check.status !== 'ready'
  );
  const degraded = checks.some((check) => check.status !== 'ready');
  return {
    status: criticalFailure ? 'not_ready' : degraded ? 'degraded' : 'ready',
    observedAt: observedAt.toISOString(),
    checks,
  } as const;
}

class ReadinessTimeoutError extends Error {
  constructor() {
    super('Readiness probe timed out');
    this.name = 'ReadinessTimeoutError';
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new ReadinessTimeoutError()),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
