import { NextRequest, NextResponse } from 'next/server';
import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiErrorResponse,
  apiHandler,
  requestIdFor,
} from '../../lib/api/handler';
import { SessionIdentityUnavailableError } from '../../lib/auth/session-errors';

describe('API handler contract', () => {
  it('accepts a safe caller request ID and replaces an invalid one', () => {
    expect(
      requestIdFor(
        new Request('https://app.example.test', {
          headers: { 'x-request-id': 'request_01.H7:worker' },
        })
      )
    ).toBe('request_01.H7:worker');
    expect(
      requestIdFor(
        new Request('https://app.example.test', {
          headers: { 'x-request-id': 'unsafe request id' },
        })
      )
    ).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('adds the correlation ID to successful responses', async () => {
    let operationRequestId = '';
    const handler = apiHandler(async (request) => {
      operationRequestId = requestIdFor(request);
      return NextResponse.json({ ok: true });
    });
    const response = await handler(
      new NextRequest('https://app.example.test/api/test'),
      { params: Promise.resolve({}) }
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBe(operationRequestId);
    expect(operationRequestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns structured field-level validation errors', async () => {
    const error = new ApiError(
      'invalid_request',
      'The request contains invalid fields',
      400,
      { fields: [{ path: 'name', code: 'too_small' }] }
    );
    const response = apiErrorResponse(error, 'request-456');
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'invalid_request',
        message: 'The request contains invalid fields',
        requestId: 'request-456',
        details: { fields: [{ path: 'name', code: 'too_small' }] },
      },
    });
  });

  it('does not expose unexpected error details', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = apiErrorResponse(
      new Error('database password leaked here'),
      'request-789'
    );
    expect(response.status).toBe(500);
    const payload = await response.json();
    expect(payload).toEqual({
      error: {
        code: 'internal_error',
        message: 'An unexpected error occurred',
        requestId: 'request-789',
      },
    });
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain('password');
    consoleError.mockRestore();
  });

  it('maps temporary session database failures to a safe 503 response', async () => {
    const response = apiErrorResponse(
      new SessionIdentityUnavailableError({
        code: 'CONNECT_TIMEOUT',
        address: 'private-database-host',
      }),
      'request-session-unavailable'
    );
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'session_identity_unavailable',
        message: 'Session verification is temporarily unavailable',
        requestId: 'request-session-unavailable',
      },
    });
  });

  it.each(['40001', '40P01'])(
    'maps retryable database concurrency error %s to a conflict',
    async (code) => {
      const error = Object.assign(new Error('database detail'), { code });
      const response = apiErrorResponse(error, 'request-concurrent-save');
      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toEqual({
        error: {
          code: 'concurrent_update',
          message:
            'The resource changed while it was being saved. Retry the request.',
          requestId: 'request-concurrent-save',
        },
      });
    }
  );

  it.each([
    [ApiError.unauthorized(), 401, 'unauthorized'],
    [ApiError.forbidden(), 403, 'forbidden'],
    [ApiError.notFound(), 404, 'not_found'],
    [ApiError.conflict('version_conflict', 'Conflict'), 409, 'version_conflict'],
    [ApiError.rateLimited(2.2), 429, 'rate_limited'],
  ])('maps expected failures to stable envelopes', async (error, status, code) => {
    const response = apiErrorResponse(error, 'request-matrix');
    expect(response.status).toBe(status);
    expect((await response.json()).error.code).toBe(code);
    if (status === 429) {
      expect(response.headers.get('retry-after')).toBe('3');
    }
  });
});
