import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import { loadPlatformJobDiagnostics } from '@/modules/platform-operations';

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  try {
    return NextResponse.json({
      jobs: await loadPlatformJobDiagnostics(db, {
        userId: session.user.id,
        requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
      }),
    });
  } catch (error) {
    const forbidden =
      error instanceof Error && error.name === 'RequestAccessDeniedError';
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : 'internal_error' },
      { status: forbidden ? 403 : 500 }
    );
  }
}
