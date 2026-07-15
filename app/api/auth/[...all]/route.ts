import type { NextRequest } from 'next/server';
import { AUTH_ENABLED } from '@/lib/auth/config';

function authDisabled() {
  return Response.json({ error: 'Authentication is disabled' }, { status: 404 });
}

async function authHandlers() {
  const [{ auth }, { toNextJsHandler }] = await Promise.all([
    import('@/lib/auth'),
    import('better-auth/next-js'),
  ]);
  return toNextJsHandler(auth);
}

export async function GET(request: NextRequest) {
  if (!AUTH_ENABLED) return authDisabled();
  return (await authHandlers()).GET(request);
}

export async function POST(request: NextRequest) {
  if (!AUTH_ENABLED) return authDisabled();
  return (await authHandlers()).POST(request);
}
