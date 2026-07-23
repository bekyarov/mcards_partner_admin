import { NextResponse } from 'next/server';
import { z } from 'zod';
import { MCardsIntegrationInvariantError } from '@/modules/integrations-mcards';

export function rejectInvalidOrigin(request: Request) {
  const origin = request.headers.get('origin');
  return !origin || origin !== new URL(request.url).origin
    ? NextResponse.json({ error: 'invalid_origin' }, { status: 403 })
    : null;
}

export function idempotencyKey(request: Request) {
  const value = request.headers.get('idempotency-key');
  return z.uuid().safeParse(value).success ? value! : null;
}

export function integrationErrorResponse(error: unknown) {
  const name = error instanceof Error ? error.name : '';
  const forbidden = name === 'RequestAccessDeniedError';
  const conflict =
    error instanceof MCardsIntegrationInvariantError ||
    name.startsWith('Idempotency') ||
    (typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      ['23505', '23514'].includes(String(error.code)));
  return NextResponse.json(
    {
      error: forbidden
        ? 'request_access_denied'
        : conflict
          ? 'mcards_integration_conflict'
          : 'internal_error',
    },
    { status: forbidden ? 403 : conflict ? 409 : 500 }
  );
}
