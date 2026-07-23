import { describe, expect, it } from 'vitest';
import { evaluateReadiness } from '../../platform/health/application/readiness';

describe('readiness evaluation', () => {
  it('is ready when every check is ready', async () => {
    const result = await evaluateReadiness({
      timeoutMs: 100,
      now: () => new Date('2026-07-23T10:00:00.000Z'),
      checks: [
        {
          name: 'database',
          critical: true,
          probe: async () => ({
            status: 'ready' as const,
            code: 'database_reachable',
          }),
        },
      ],
    });
    expect(result.status).toBe('ready');
    expect(result.observedAt).toBe('2026-07-23T10:00:00.000Z');
  });

  it('allows a noncritical degraded worker without hiding it', async () => {
    const result = await evaluateReadiness({
      timeoutMs: 100,
      checks: [
        {
          name: 'worker',
          critical: false,
          probe: async () => ({
            status: 'degraded' as const,
            code: 'worker_stale',
          }),
        },
      ],
    });
    expect(result.status).toBe('degraded');
    expect(result.checks[0]).toMatchObject({
      name: 'worker',
      critical: false,
      status: 'degraded',
      code: 'worker_stale',
    });
  });

  it('fails readiness for a critical failure or timeout', async () => {
    const result = await evaluateReadiness({
      timeoutMs: 5,
      checks: [
        {
          name: 'migrations',
          critical: true,
          probe: async () => ({
            status: 'failed' as const,
            code: 'migrations_pending',
          }),
        },
        {
          name: 'database',
          critical: true,
          probe: () => new Promise(() => {}),
        },
      ],
    });
    expect(result.status).toBe('not_ready');
    expect(result.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'migrations',
          code: 'migrations_pending',
        }),
        expect.objectContaining({
          name: 'database',
          code: 'probe_timeout',
        }),
      ])
    );
  });
});
