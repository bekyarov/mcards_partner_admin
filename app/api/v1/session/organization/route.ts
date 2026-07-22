import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSession } from '@/lib/auth/get-session';
import {
  listAccessibleWorkspaces,
  selectAccessibleWorkspace,
} from '@/modules/identity-access/application/accessible-workspaces';
import {
  organizationAdminPath,
  selectedOrganizationCookieNames,
} from '@/modules/identity-access/application/organization-selection';

const selectionSchema = z.object({
  organizationId: z.uuid(),
  organizationType: z.enum(['partner', 'distributor']),
});

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = selectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }

  const workspaces = await listAccessibleWorkspaces(db, session.user.id);
  const selectedWorkspace = selectAccessibleWorkspace(workspaces, {
    organizationId: parsed.data.organizationId,
    type: parsed.data.organizationType,
  });
  if (
    !selectedWorkspace ||
    selectedWorkspace.organizationId !== parsed.data.organizationId
  ) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const redirectTo = organizationAdminPath(
    selectedWorkspace.type,
    selectedWorkspace.organizationId
  );
  const response = NextResponse.json({ selectedWorkspace, redirectTo });
  response.cookies.set(
    selectedOrganizationCookieNames[selectedWorkspace.type],
    selectedWorkspace.organizationId,
    {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    }
  );
  return response;
}
