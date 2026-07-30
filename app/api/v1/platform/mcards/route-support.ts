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
  let databaseCode = '';
  let cause: unknown = error;
  for (let depth = 0; depth < 4 && cause; depth += 1) {
    if (typeof cause === 'object' && 'code' in cause) {
      databaseCode = String(cause.code);
      break;
    }
    cause =
      typeof cause === 'object' && 'cause' in cause
        ? cause.cause
        : null;
  }
  const invariant = error instanceof MCardsIntegrationInvariantError;
  const conflict =
    invariant ||
    name.startsWith('Idempotency') ||
    ['23505', '23514'].includes(databaseCode);
  return NextResponse.json(
    {
      error: forbidden
        ? 'request_access_denied'
        : conflict
          ? 'mcards_integration_conflict'
          : 'internal_error',
      ...(invariant ? { message: error.message } : {}),
    },
    { status: forbidden ? 403 : conflict ? 409 : 500 }
  );
}
