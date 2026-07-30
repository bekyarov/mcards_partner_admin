import {
  and,
  desc,
  eq,
  inArray,
} from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  claimIdempotencyKey,
  completeIdempotencyKey,
} from '@/platform/idempotency';
import {
  enqueueOutboxJob,
  type OutboxJobHandler,
} from '@/platform/jobs';
import { z } from 'zod';
import {
  compileSiteBundle,
  supportsCompiledBundle,
} from '../domain/compiler';
import { requirePublishableSiteDocument } from '../domain/publication-validation';
import {
  siteDrafts,
  siteModerationEvents,
  siteModerationSubmissions,
  sites,
  siteVersions,
} from '../infrastructure/db/schema';
import {
  currentSitePublishingPolicy,
  resolvePublicationDependencies,
  type PublicBindingResolver,
} from './publication';
import {
  SiteInvariantError,
  sitePermissionFor,
} from './sites';

const idempotencyWindowMs = 24 * 60 * 60 * 1_000;

async function enqueueModerationNotification(
  transaction: DatabaseTransaction,
  input: {
    siteId: string;
    submissionId: string;
    organizationId: string;
    event: 'submitted' | 'changes_requested' | 'approved';
    recipientScope: 'governing_agency' | 'distributor_owners';
  }
) {
  await enqueueOutboxJob(transaction, {
    type: 'sites.moderation.notification',
    schemaVersion: 1,
    aggregateType: 'site_moderation_submission',
    aggregateId: input.submissionId,
    organizationId: input.organizationId,
    payload: {
      siteId: input.siteId,
      event: input.event,
      recipientScope: input.recipientScope,
    },
    idempotencyKey: `sites:moderation:${input.submissionId}:notification:${input.event}`,
  });
}

const moderationNotificationSchema = z
  .object({
    siteId: z.uuid(),
    event: z.enum(['submitted', 'changes_requested', 'approved']),
    recipientScope: z.enum([
      'governing_agency',
      'distributor_owners',
    ]),
  })
  .strict();

export function createSiteModerationNotificationHandler(): OutboxJobHandler {
  return async (job) => {
    if (
      job.type !== 'sites.moderation.notification' ||
      job.schemaVersion !== 1 ||
      job.aggregateType !== 'site_moderation_submission' ||
      !moderationNotificationSchema.safeParse(job.payload).success
    ) {
      return {
        outcome: 'failed',
        errorCode: 'site_moderation_notification_invalid',
        retryable: false,
      };
    }
    console.info(
      JSON.stringify({
        event: 'sites.moderation.notification_ready',
        submissionId: job.aggregateId,
        organizationId: job.organizationId,
        ...job.payload,
      })
    );
    return { outcome: 'succeeded' };
  };
}

function serializeSubmission(
  submission: typeof siteModerationSubmissions.$inferSelect
) {
  return {
    id: submission.id,
    siteId: submission.siteId,
    sourceDraftId: submission.sourceDraftId,
    sourceDraftRevision: submission.sourceDraftRevision,
    policyId: submission.policyId,
    status: submission.status,
    schemaVersion: submission.schemaVersion,
    contentHash: submission.contentHash,
    snapshot: submission.snapshot,
    submittedAt: submission.submittedAt.toISOString(),
    submittedByUserId: submission.submittedByUserId,
    decidedAt: submission.decidedAt?.toISOString() ?? null,
    decidedByUserId: submission.decidedByUserId,
    decisionReason: submission.decisionReason,
  };
}

export async function getSiteModerationSubmissionPreview(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    siteId: string;
    submissionId: string;
    requestId: string;
    bindingResolver?: PublicBindingResolver;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'partner.sites.review',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (
        context.selectedOrganization.type !== 'distributor' ||
        (decision.path !== 'inherited' && decision.path !== 'platform')
      ) {
        throw new SiteInvariantError(
          'Only the governing Agency can preview this submission',
          'site_moderation_reviewer_invalid'
        );
      }
      const siteRows = await transaction
        .select()
        .from(sites)
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(
              sites.ownerOrganizationId,
              input.distributorOrganizationId
            ),
            eq(sites.siteType, 'distributor')
          )
        )
        .limit(1);
      const site = siteRows[0];
      if (!site) {
        throw new SiteInvariantError('The site was not found', 'site_not_found');
      }
      const submissionRows = await transaction
        .select()
        .from(siteModerationSubmissions)
        .where(
          and(
            eq(siteModerationSubmissions.id, input.submissionId),
            eq(siteModerationSubmissions.siteId, site.id)
          )
        )
        .limit(1);
      const submission = submissionRows[0];
      if (!submission) {
        throw new SiteInvariantError(
          'The moderation submission was not found',
          'site_moderation_submission_not_found'
        );
      }
      if (
        submission.approvedBundle &&
        supportsCompiledBundle(submission.approvedBundle)
      ) {
        return {
          submission: serializeSubmission(submission),
          bundle: submission.approvedBundle,
        };
      }

      const document = requirePublishableSiteDocument(
        'distributor',
        submission.snapshot
      );
      const resolved = await resolvePublicationDependencies(transaction, {
        siteId: site.id,
        ownerOrganizationId: site.ownerOrganizationId,
        siteType: 'distributor',
        document,
        bindingResolver: input.bindingResolver,
      });
      const latestRows = await transaction
        .select({ versionNumber: siteVersions.versionNumber })
        .from(siteVersions)
        .where(eq(siteVersions.siteId, site.id))
        .orderBy(desc(siteVersions.versionNumber))
        .limit(1);
      const versionNumber = (latestRows[0]?.versionNumber ?? 0) + 1;
      const bundle = await compileSiteBundle({
        siteId: site.id,
        ownerOrganizationId: site.ownerOrganizationId,
        siteType: 'distributor',
        versionId: crypto.randomUUID(),
        versionNumber,
        compiledAt: new Date().toISOString(),
        document: resolved.resolvedDocument,
        preset:
          site.presetKey && site.presetVersion
            ? { key: site.presetKey, version: site.presetVersion }
            : undefined,
        sourceDraftId: submission.sourceDraftId,
        sourceDraftRevision: submission.sourceDraftRevision,
        moderationPolicyVersionId: submission.policyId,
        moderationSubmissionId: submission.id,
        bindingResolutions: resolved.bindingResolutions,
        programPresentation: resolved.programPresentation,
      });
      return {
        submission: serializeSubmission(submission),
        bundle,
      };
    }
  );
}

export async function submitSiteForReview(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteId: string;
    expectedDraftRevision: number;
    requestId: string;
    idempotencyKey: string;
    bindingResolver?: PublicBindingResolver;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor('distributor', 'submit'),
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.ownerOrganizationId,
        operation: 'sites.moderation.submit',
        key: input.idempotencyKey,
        request: {
          siteId: input.siteId,
          expectedDraftRevision: input.expectedDraftRevision,
        },
        expiresAt: new Date(Date.now() + idempotencyWindowMs),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new SiteInvariantError(
            'The stored moderation submission is incomplete',
            'site_moderation_replay_incomplete'
          );
        }
        const replayRows = await transaction
          .select()
          .from(siteModerationSubmissions)
          .where(eq(siteModerationSubmissions.id, claim.resourceId))
          .limit(1);
        if (!replayRows[0]) {
          throw new SiteInvariantError(
            'The moderation submission was not found',
            'site_moderation_submission_not_found'
          );
        }
        return { submission: serializeSubmission(replayRows[0]), replayed: true };
      }
      if (context.selectedOrganization.type !== 'distributor') {
        throw new SiteInvariantError(
          'Only Distributor sites use this review flow',
          'site_moderation_owner_invalid'
        );
      }
      const siteRows = await transaction
        .select()
        .from(sites)
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, 'distributor')
          )
        )
        .limit(1)
        .for('update');
      const site = siteRows[0];
      if (!site || site.status === 'archived' || site.status === 'suspended') {
        throw new SiteInvariantError(
          'The Distributor site is unavailable',
          site ? 'site_moderation_unavailable' : 'site_not_found'
        );
      }
      const draftRows = await transaction
        .select()
        .from(siteDrafts)
        .where(eq(siteDrafts.siteId, site.id))
        .limit(1)
        .for('update');
      const draft = draftRows[0];
      if (!draft || draft.revision !== input.expectedDraftRevision) {
        throw new SiteInvariantError(
          'The draft changed before review submission',
          'site_revision_conflict'
        );
      }
      const now = new Date();
      const policy = await currentSitePublishingPolicy(
        transaction,
        site.ownerOrganizationId,
        now
      );
      if (policy.mode !== 'agency_approval') {
        throw new SiteInvariantError(
          'This site is configured for direct publication',
          'site_moderation_not_required'
        );
      }
      const document = requirePublishableSiteDocument(
        'distributor',
        draft.document
      );
      await resolvePublicationDependencies(transaction, {
        siteId: site.id,
        ownerOrganizationId: site.ownerOrganizationId,
        siteType: 'distributor',
        document,
        bindingResolver: input.bindingResolver,
      });

      const pendingRows = await transaction
        .select()
        .from(siteModerationSubmissions)
        .where(
          and(
            eq(siteModerationSubmissions.siteId, site.id),
            eq(siteModerationSubmissions.status, 'pending')
          )
        )
        .for('update');
      if (pendingRows.length > 0) {
        await transaction
          .update(siteModerationSubmissions)
          .set({ status: 'superseded' })
          .where(
            inArray(
              siteModerationSubmissions.id,
              pendingRows.map(({ id }) => id)
            )
          );
        await transaction.insert(siteModerationEvents).values(
          pendingRows.map((pending) => ({
            submissionId: pending.id,
            fromStatus: 'pending',
            toStatus: 'superseded',
            reason: 'A newer draft revision was submitted',
            actorUserId: input.userId,
            occurredAt: now,
          }))
        );
      }
      const createdRows = await transaction
        .insert(siteModerationSubmissions)
        .values({
          siteId: site.id,
          sourceDraftId: draft.id,
          sourceDraftRevision: draft.revision,
          policyId: policy.id,
          status: 'pending',
          schemaVersion: document.schemaVersion,
          contentHash: draft.contentHash,
          snapshot: document,
          submittedAt: now,
          submittedByUserId: input.userId,
        })
        .returning();
      const submission = createdRows[0]!;
      await transaction.insert(siteModerationEvents).values({
        submissionId: submission.id,
        fromStatus: null,
        toStatus: 'pending',
        actorUserId: input.userId,
        occurredAt: now,
      });
      await transaction
        .update(sites)
        .set({
          publicationStatus: 'in_review',
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(sites.id, site.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_moderation_submission',
        targetId: submission.id,
        action: 'site.review_submitted',
        requestId: input.requestId,
        afterMetadata: {
          siteId: site.id,
          draftRevision: draft.revision,
          contentHash: draft.contentHash,
          policyId: policy.id,
        },
      });
      await enqueueModerationNotification(transaction, {
        siteId: site.id,
        submissionId: submission.id,
        organizationId: site.ownerOrganizationId,
        event: 'submitted',
        recipientScope: 'governing_agency',
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        resourceType: 'site_moderation_submission',
        resourceId: submission.id,
        responseEnvelope: {
          siteId: site.id,
          submissionId: submission.id,
        },
      });
      return { submission: serializeSubmission(submission), replayed: false };
    }
  );
}

export async function listSiteModerationSubmissions(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteId: string;
    audience: 'distributor' | 'agency';
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey:
        input.audience === 'agency'
          ? 'partner.sites.review'
          : 'distributor.sites.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const siteRows = await transaction
        .select({ id: sites.id })
        .from(sites)
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, 'distributor')
          )
        )
        .limit(1);
      if (!siteRows[0]) {
        throw new SiteInvariantError('The site was not found', 'site_not_found');
      }
      const rows = await transaction
        .select()
        .from(siteModerationSubmissions)
        .where(eq(siteModerationSubmissions.siteId, input.siteId))
        .orderBy(desc(siteModerationSubmissions.submittedAt))
        .limit(100);
      return rows.map(serializeSubmission);
    }
  );
}

export async function cancelSiteModerationSubmission(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteId: string;
    submissionId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor('distributor', 'submit'),
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'distributor') {
        throw new SiteInvariantError(
          'Only a Distributor can cancel its site submission',
          'site_moderation_owner_invalid'
        );
      }
      const siteRows = await transaction
        .select()
        .from(sites)
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, 'distributor')
          )
        )
        .limit(1)
        .for('update');
      const site = siteRows[0];
      if (!site) {
        throw new SiteInvariantError('The site was not found', 'site_not_found');
      }
      const submissionRows = await transaction
        .select()
        .from(siteModerationSubmissions)
        .where(
          and(
            eq(siteModerationSubmissions.id, input.submissionId),
            eq(siteModerationSubmissions.siteId, site.id)
          )
        )
        .limit(1)
        .for('update');
      const submission = submissionRows[0];
      if (!submission || submission.status !== 'pending') {
        throw new SiteInvariantError(
          'Only a pending site submission can be cancelled',
          submission
            ? 'site_moderation_submission_stale'
            : 'site_moderation_submission_not_found'
        );
      }
      const now = new Date();
      const updated = await transaction
        .update(siteModerationSubmissions)
        .set({ status: 'cancelled' })
        .where(eq(siteModerationSubmissions.id, submission.id))
        .returning();
      await transaction.insert(siteModerationEvents).values({
        submissionId: submission.id,
        fromStatus: 'pending',
        toStatus: 'cancelled',
        reason: 'Cancelled by Distributor',
        actorUserId: input.userId,
        occurredAt: now,
      });
      await transaction
        .update(sites)
        .set({
          publicationStatus: site.publishedVersionId
            ? 'changes_pending'
            : 'unpublished',
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(sites.id, site.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'site_moderation_submission',
        targetId: submission.id,
        action: 'site.review_cancelled',
        requestId: input.requestId,
        beforeMetadata: { status: 'pending' },
        afterMetadata: { status: 'cancelled' },
      });
      return serializeSubmission(updated[0]!);
    }
  );
}

export async function decideSiteModerationSubmission(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    siteId: string;
    submissionId: string;
    decision: 'approve' | 'request_changes';
    reason?: string;
    requestId: string;
    idempotencyKey: string;
    bindingResolver?: PublicBindingResolver;
  }
) {
  const reason = input.reason?.trim() || null;
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'partner.sites.review',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (
        context.selectedOrganization.type !== 'distributor' ||
        (decision.path !== 'inherited' && decision.path !== 'platform')
      ) {
        throw new SiteInvariantError(
          'Only the governing Agency can review this site',
          'site_moderation_reviewer_invalid'
        );
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.distributorOrganizationId,
        operation: 'sites.moderation.decide',
        key: input.idempotencyKey,
        request: {
          siteId: input.siteId,
          submissionId: input.submissionId,
          decision: input.decision,
          reason,
        },
        expiresAt: new Date(Date.now() + idempotencyWindowMs),
      });
      if (claim.kind === 'replay') {
        return {
          replayed: true,
          resourceType: claim.resourceType,
          resourceId: claim.resourceId,
        };
      }
      const siteRows = await transaction
        .select()
        .from(sites)
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(
              sites.ownerOrganizationId,
              input.distributorOrganizationId
            ),
            eq(sites.siteType, 'distributor')
          )
        )
        .limit(1)
        .for('update');
      const site = siteRows[0];
      if (!site) {
        throw new SiteInvariantError('The site was not found', 'site_not_found');
      }
      const submissionRows = await transaction
        .select()
        .from(siteModerationSubmissions)
        .where(
          and(
            eq(siteModerationSubmissions.id, input.submissionId),
            eq(siteModerationSubmissions.siteId, site.id)
          )
        )
        .limit(1)
        .for('update');
      const submission = submissionRows[0];
      if (!submission || submission.status !== 'pending') {
        throw new SiteInvariantError(
          'The moderation submission is not pending',
          submission
            ? 'site_moderation_submission_stale'
            : 'site_moderation_submission_not_found'
        );
      }
      const now = new Date();
      const policy = await currentSitePublishingPolicy(
        transaction,
        site.ownerOrganizationId,
        now
      );
      if (
        policy.mode !== 'agency_approval' ||
        policy.id !== submission.policyId
      ) {
        throw new SiteInvariantError(
          'The publishing policy changed after submission',
          'site_moderation_policy_stale'
        );
      }
      const eventId = crypto.randomUUID();
      if (input.decision === 'request_changes') {
        await transaction
          .update(siteModerationSubmissions)
          .set({
            status: 'changes_requested',
            decidedAt: now,
            decidedByUserId: input.userId,
            decisionReason: reason,
          })
          .where(eq(siteModerationSubmissions.id, submission.id));
        await transaction.insert(siteModerationEvents).values({
          id: eventId,
          submissionId: submission.id,
          fromStatus: 'pending',
          toStatus: 'changes_requested',
          reason,
          actorUserId: input.userId,
          occurredAt: now,
        });
        await transaction
          .update(sites)
          .set({
            publicationStatus: site.publishedVersionId
              ? 'changes_pending'
              : 'unpublished',
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(eq(sites.id, site.id));
        await appendAuditEvent(transaction, {
          ...auditActorFromAuthorization(input.userId, decision),
          selectedOrganizationId: input.distributorOrganizationId,
          targetType: 'site_moderation_submission',
          targetId: submission.id,
          action: 'site.review_changes_requested',
          requestId: input.requestId,
          afterMetadata: reason ? { reason } : {},
        });
        await enqueueModerationNotification(transaction, {
          siteId: site.id,
          submissionId: submission.id,
          organizationId: site.ownerOrganizationId,
          event: 'changes_requested',
          recipientScope: 'distributor_owners',
        });
        await completeIdempotencyKey(transaction, {
          id: claim.id,
          state: 'completed',
          responseStatus: 200,
          resourceType: 'site_moderation_submission',
          resourceId: submission.id,
          responseEnvelope: {
            submissionId: submission.id,
            status: 'changes_requested',
          },
        });
        return {
          replayed: false,
          submission: {
            ...serializeSubmission(submission),
            status: 'changes_requested',
            decidedAt: now.toISOString(),
            decidedByUserId: input.userId,
            decisionReason: reason,
          },
        };
      }

      const document = requirePublishableSiteDocument(
        'distributor',
        submission.snapshot
      );
      const resolved = await resolvePublicationDependencies(transaction, {
        siteId: site.id,
        ownerOrganizationId: site.ownerOrganizationId,
        siteType: 'distributor',
        document,
        bindingResolver: input.bindingResolver,
      });
      const latestRows = await transaction
        .select({ versionNumber: siteVersions.versionNumber })
        .from(siteVersions)
        .where(eq(siteVersions.siteId, site.id))
        .orderBy(desc(siteVersions.versionNumber))
        .limit(1);
      const versionNumber = (latestRows[0]?.versionNumber ?? 0) + 1;
      const versionId = crypto.randomUUID();
      const bundle = await compileSiteBundle({
        siteId: site.id,
        ownerOrganizationId: site.ownerOrganizationId,
        siteType: 'distributor',
        versionId,
        versionNumber,
        compiledAt: now.toISOString(),
        document: resolved.resolvedDocument,
        preset:
          site.presetKey && site.presetVersion
            ? { key: site.presetKey, version: site.presetVersion }
            : undefined,
        sourceDraftId: submission.sourceDraftId,
        sourceDraftRevision: submission.sourceDraftRevision,
        moderationPolicyVersionId: policy.id,
        moderationSubmissionId: submission.id,
        moderationDecisionId: eventId,
        bindingResolutions: resolved.bindingResolutions,
        programPresentation: resolved.programPresentation,
      });
      await transaction
        .update(siteModerationSubmissions)
        .set({
          status: 'approved',
          approvedBundle: bundle,
          decidedAt: now,
          decidedByUserId: input.userId,
          decisionReason: reason,
        })
        .where(eq(siteModerationSubmissions.id, submission.id));
      await transaction.insert(siteModerationEvents).values({
        id: eventId,
        submissionId: submission.id,
        fromStatus: 'pending',
        toStatus: 'approved',
        reason,
        actorUserId: input.userId,
        occurredAt: now,
      });
      await transaction
        .update(sites)
        .set({
          publicationStatus: 'approved',
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(sites.id, site.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'site_moderation_submission',
        targetId: submission.id,
        action: 'site.review_approved',
        requestId: input.requestId,
        afterMetadata: {
          submissionId: submission.id,
          sourceDraftRevision: submission.sourceDraftRevision,
          candidateVersionId: versionId,
          candidateVersionNumber: versionNumber,
          candidateContentHash: bundle.contentHash,
          ...(reason ? { reason } : {}),
        },
      });
      await enqueueModerationNotification(transaction, {
        siteId: site.id,
        submissionId: submission.id,
        organizationId: site.ownerOrganizationId,
        event: 'approved',
        recipientScope: 'distributor_owners',
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        resourceType: 'site_moderation_submission',
        resourceId: submission.id,
        responseEnvelope: {
          siteId: site.id,
          submissionId: submission.id,
          status: 'approved',
        },
      });
      return {
        replayed: false,
        submission: {
          ...serializeSubmission(submission),
          status: 'approved',
          decidedAt: now.toISOString(),
          decidedByUserId: input.userId,
          decisionReason: reason,
        },
      };
    }
  );
}
