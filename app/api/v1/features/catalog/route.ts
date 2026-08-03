import { NextResponse } from 'next/server';
import { ApiError, apiHandler, requestIdFor } from '@/lib/api/handler';
import { requirePortalWorkspace } from '@/lib/auth/workspaces';
import { db } from '@/lib/db';
import {
  isFeatureCatalogPurpose,
  loadFeatureCatalog,
} from '@/modules/program-config';

export const GET = apiHandler(async (request) => {
  const purpose = request.nextUrl.searchParams.get('purpose');
  if (!isFeatureCatalogPurpose(purpose)) {
    throw new ApiError(
      'invalid_request',
      'A valid feature catalog purpose is required',
      400
    );
  }
  const organizationType = purpose.startsWith('agency_')
    ? 'partner'
    : 'distributor';
  const { session, selectedWorkspace } = await requirePortalWorkspace(
    organizationType
  );
  if (!selectedWorkspace) {
    throw new ApiError('workspace_required', 'Workspace is required', 409);
  }
  const result = await loadFeatureCatalog(db, {
    userId: session.user.id,
    selectedOrganizationId: selectedWorkspace.organizationId,
    purpose,
    requestId: requestIdFor(request),
  });
  return NextResponse.json(result, {
    headers: { 'cache-control': 'private, no-store' },
  });
});
