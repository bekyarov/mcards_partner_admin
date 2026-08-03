import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { createInvitationDeliveryHandler } from '@/modules/identity-access/application/invitations/deliver-invitation';
import { processOutboxJobs } from '@/platform/jobs';
import { getInvitationTokenService } from '@/platform/security/invitation-token-config';
import { createDistributorTransferExecutionHandler } from '@/modules/organizations/application/execute-transfer-job';
import {
  EnvironmentConfigurationError,
  loadJobRunnerConfig,
} from '@/platform/config/environment';
import { constantTimeEqual } from '@/platform/security/constant-time';
import { recordServiceHeartbeat } from '@/platform/health';
import { runInvitationMaintenance } from '@/modules/identity-access/application/identity-maintenance';
import { createAgencyFeaturePolicyChangedHandler } from '@/modules/integrations-mcards';
import {
  createOperationalExportHandler,
  createTransactionSyncHandler,
  expireOperationalExports,
} from '@/modules/operational-data';
import {
  createSiteCacheInvalidationHandler,
  createSiteDomainReconciliationHandler,
  createSiteModerationNotificationHandler,
  createSiteThumbnailCaptureHandler,
  createVercelSiteDomainProvider,
} from '@/modules/sites';

export async function POST(request: Request) {
  let configuredSecret: string;
  try {
    configuredSecret = loadJobRunnerConfig(process.env).secret;
  } catch (error) {
    if (error instanceof EnvironmentConfigurationError) {
      return NextResponse.json(
        { error: 'job_runner_unavailable' },
        { status: 503 }
      );
    }
    throw error;
  }
  const suppliedSecret = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (
    !suppliedSecret ||
    !constantTimeEqual(configuredSecret, suppliedSecret)
  ) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const workerId = `http:${crypto.randomUUID()}`;
  await recordServiceHeartbeat(db, {
    serviceName: 'jobs.outbox_http',
    instanceId: workerId,
    state: 'starting',
  });
  try {
    const maintenance = await runInvitationMaintenance(db);
    const expiredExports = await expireOperationalExports(db);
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
        [
          'mcards.transactions.sync',
          createTransactionSyncHandler(db),
        ],
        [
          'agency.feature_policy.changed',
          createAgencyFeaturePolicyChangedHandler(db),
        ],
        [
          'analytics.operational_export.generate',
          createOperationalExportHandler(db),
        ],
        [
          'sites.publication.invalidate',
          createSiteCacheInvalidationHandler(),
        ],
        [
          'sites.domain.reconcile',
          createSiteDomainReconciliationHandler(db, () =>
            createVercelSiteDomainProvider()
          ),
        ],
        [
          'sites.moderation.notification',
          createSiteModerationNotificationHandler(),
        ],
      ]),
      limit: 20,
    });
    // Browser captures are intentionally claimed separately so the generic
    // outbox concurrency cannot launch a large number of Chromium processes.
    const thumbnailResult = await processOutboxJobs(db, {
      workerId,
      handlers: new Map([
        [
          'sites.thumbnail.capture',
          createSiteThumbnailCaptureHandler(db),
        ],
      ]),
      limit: 2,
    });
    const claimed = result.claimed + thumbnailResult.claimed;
    await recordServiceHeartbeat(db, {
      serviceName: 'jobs.outbox_http',
      instanceId: workerId,
      state: 'healthy',
      details: { claimed },
    });
    return NextResponse.json({
      claimed,
      results: [...result.results, ...thumbnailResult.results],
      maintenance,
      expiredExports: expiredExports.length,
    });
  } catch (error) {
    await recordServiceHeartbeat(db, {
      serviceName: 'jobs.outbox_http',
      instanceId: workerId,
      state: 'degraded',
      details: {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      },
    });
    throw error;
  }
}
