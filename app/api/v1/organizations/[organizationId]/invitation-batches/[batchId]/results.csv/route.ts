import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/get-session';
import { db } from '@/lib/db';
import {
  InvitationInvariantError,
  listAccessibleWorkspaces,
  loadInvitationBatchHistory,
} from '@/modules/identity-access';

export async function GET(
  request: Request,
  context: {
    params: Promise<{ organizationId: string; batchId: string }>;
  }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { organizationId, batchId } = await context.params;
  if (!z.uuid().safeParse(organizationId).success || !z.uuid().safeParse(batchId).success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
  }
  const workspace = (await listAccessibleWorkspaces(db, session.user.id)).find(
    ({ organizationId: accessibleId }) => accessibleId === organizationId
  );
  if (!workspace) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  try {
    const model = await loadInvitationBatchHistory(db, {
      userId: session.user.id,
      organizationId,
      organizationType: workspace.type,
      batchId,
      requestId: request.headers.get('x-request-id') ?? crypto.randomUUID(),
    });
    const header = [
      'row_number',
      'email',
      'role',
      'access_scope',
      'selected_distributors',
      'preflight_status',
      'decision',
      'result_status',
      'invitation_status',
      'invitation_expires_at',
      'delivery_status',
      'delivery_attempts',
      'error_code',
      'delivery_error_code',
    ];
    const lines = [
      header.map(csvCell).join(','),
      ...model.rows.map((row) =>
        [
          row.rowNumber,
          row.email,
          row.roleName,
          row.accessScopeType,
          row.distributorNames.join('; '),
          row.preflightStatus,
          row.decision,
          row.resultStatus,
          row.invitationStatus,
          row.invitationExpiresAt,
          row.deliveryStatus,
          row.deliveryAttemptCount,
          row.errorCode,
          row.deliveryErrorCode,
        ]
          .map(csvCell)
          .join(',')
      ),
    ];
    return new NextResponse(`\uFEFF${lines.join('\r\n')}\r\n`, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Disposition': `attachment; filename="invitation-batch-${batchId}-results.csv"`,
        'Content-Type': 'text/csv; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    const forbidden = error instanceof Error && error.name === 'RequestAccessDeniedError';
    const notFound = error instanceof InvitationInvariantError;
    return NextResponse.json(
      { error: forbidden ? 'request_access_denied' : notFound ? 'not_found' : 'internal_error' },
      { status: forbidden ? 403 : notFound ? 404 : 500 }
    );
  }
}

function csvCell(value: string | number | null) {
  let text = value === null ? '' : String(value);
  text = text.replace(/[\r\n]+/g, ' ');
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
