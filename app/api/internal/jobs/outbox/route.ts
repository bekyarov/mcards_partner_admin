import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { createInvitationDeliveryHandler } from '@/modules/identity-access/application/invitations/deliver-invitation';
import { processOutboxJobs } from '@/platform/jobs';
import { getInvitationTokenService } from '@/platform/security/invitation-token-config';
import { createDistributorTransferExecutionHandler } from '@/modules/organizations/application/execute-transfer-job';

export async function POST(request: Request) {
  const configuredSecret = process.env.JOB_RUNNER_SECRET;
  const suppliedSecret = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (
    !configuredSecret ||
    !suppliedSecret ||
    !constantTimeEqual(configuredSecret, suppliedSecret)
  ) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const workerId = `http:${crypto.randomUUID()}`;
  const result = await processOutboxJobs(db, {
    workerId,
    handlers: new Map([
      [
        'identity.invitation.deliver',
        createInvitationDeliveryHandler(db, getInvitationTokenService()),
      ],
      [
        'organization.distributor.transfer_execute',
        createDistributorTransferExecutionHandler(db),
      ],
    ]),
    limit: 20,
  });
  return NextResponse.json(result);
}

function constantTimeEqual(left: string, right: string) {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    difference |=
      (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}
