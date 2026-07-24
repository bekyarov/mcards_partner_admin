import { cache } from 'react';
import { cookies } from 'next/headers';
import { db } from '@/lib/db';
import { requireSession } from '@/lib/auth/get-session';
import {
  listAccessibleWorkspaces,
  selectAccessibleWorkspace,
} from '@/modules/identity-access/application/accessible-workspaces';
import { selectedOrganizationCookieNames } from '@/modules/identity-access/application/organization-selection';
import type { OrganizationType } from '@/modules/organizations/domain/organization';

const loadPortalWorkspace = cache(async (
  organizationType: OrganizationType,
  routeOrganizationId: string | null
) => {
  const session = await requireSession();
  const workspaces = await listAccessibleWorkspaces(db, session.user.id);
  const cookieStore = await cookies();
  const rememberedOrganizationId = cookieStore.get(
    selectedOrganizationCookieNames[organizationType]
  )?.value;
  const selectedWorkspace = selectAccessibleWorkspace(workspaces, {
    type: organizationType,
    organizationId: routeOrganizationId ?? rememberedOrganizationId,
  });

  return { session, workspaces, selectedWorkspace };
});

export async function requirePortalWorkspace(
  organizationType: OrganizationType,
  routeOrganizationId?: string | null
) {
  return loadPortalWorkspace(organizationType, routeOrganizationId ?? null);
}
