import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSession } from '@/lib/auth/get-session';
import {
  listAccessibleWorkspaces,
  selectAccessibleWorkspace,
} from '@/modules/identity-access/application/accessible-workspaces';
import { loadOrganizationUserManagement } from '@/modules/identity-access/application/user-management';

const idSchema = z.uuid();

function requestId(request: Request) {
  const candidate = request.headers.get('x-request-id');
  return idSchema.safeParse(candidate).success ? candidate! : crypto.randomUUID();
}

export async function GET(
  request: Request,
  context: { params: Promise<{ organizationId: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const { organizationId } = await context.params;
  if (!idSchema.safeParse(organizationId).success) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const workspaces = await listAccessibleWorkspaces(db, session.user.id);
  const workspace = selectAccessibleWorkspace(workspaces, { organizationId });
  if (!workspace || workspace.organizationId !== organizationId) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const model = await loadOrganizationUserManagement(db, {
    userId: session.user.id,
    organizationId,
    organizationType: workspace.type,
    requestId: requestId(request),
  });
  return NextResponse.json(model, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
