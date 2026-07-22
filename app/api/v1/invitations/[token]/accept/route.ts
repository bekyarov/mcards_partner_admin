import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession } from '@/lib/auth/get-session';
import {
  acceptInvitation,
  InvitationClaimError,
} from '@/modules/identity-access/application/invitations/accept-invitation';
import {
  organizationAdminPath,
  selectedOrganizationCookieNames,
} from '@/modules/identity-access/application/organization-selection';

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { token } = await context.params;
  if (!/^[0-9a-f]{64}$/.test(token)) {
    return NextResponse.json({ error: 'invitation_unavailable' }, { status: 404 });
  }

  try {
    const result = await acceptInvitation(db, {
      userId: session.user.id,
      token,
      requestId: crypto.randomUUID(),
    });
    const redirectTo = organizationAdminPath(
      result.organizationType,
      result.organizationId
    );
    const response = NextResponse.json({ ...result, redirectTo });
    response.cookies.set(
      selectedOrganizationCookieNames[result.organizationType],
      result.organizationId,
      {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
      }
    );
    return response;
  } catch (error) {
    if (error instanceof InvitationClaimError) {
      return NextResponse.json(
        { error: 'invitation_unavailable' },
        { status: 409 }
      );
    }
    console.error('[invitation.accept] unexpected failure', {
      requestId: request.headers.get('x-request-id') ?? undefined,
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}
