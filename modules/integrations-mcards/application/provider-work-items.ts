import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { appendAuditEvent } from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import {
  MCardsIntegrationInvariantError,
  type ManualProviderResourceType,
  type ProviderWorkItemStatus,
} from '../domain/integration';
import {
  externalConnections,
  providerWorkItems,
} from '../infrastructure/db/schema';

const transitions: Record<
  ProviderWorkItemStatus,
  readonly ProviderWorkItemStatus[]
> = {
  requested: ['in_progress', 'blocked', 'completed', 'cancelled'],
  in_progress: ['blocked', 'completed', 'cancelled'],
  blocked: ['in_progress', 'completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export async function listProviderWorkItems(
  database: Database,
  input: { userId: string; requestId: string }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) =>
      transaction
        .select({
          id: providerWorkItems.id,
          distributorOrganizationId:
            providerWorkItems.distributorOrganizationId,
          distributorName: organizations.name,
          connectionId: providerWorkItems.connectionId,
          environment: externalConnections.environment,
          resourceType: providerWorkItems.resourceType,
          status: providerWorkItems.status,
          requestedLabel: providerWorkItems.requestedLabel,
          safeInstructions: providerWorkItems.safeInstructions,
          providerExternalId: providerWorkItems.providerExternalId,
          evidenceReference: providerWorkItems.evidenceReference,
          createdAt: providerWorkItems.createdAt,
          updatedAt: providerWorkItems.updatedAt,
        })
        .from(providerWorkItems)
        .innerJoin(
          organizations,
          eq(organizations.id, providerWorkItems.distributorOrganizationId)
        )
        .innerJoin(
          externalConnections,
          eq(externalConnections.id, providerWorkItems.connectionId)
        )
        .orderBy(desc(providerWorkItems.createdAt))
  );
}

export async function createProviderWorkItem(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    connectionId: string;
    resourceType: ManualProviderResourceType;
    requestedLabel: string;
    safeInstructions?: string | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const requestedLabel = input.requestedLabel.trim();
  const safeInstructions = input.safeInstructions?.trim() || null;
  if (!requestedLabel || requestedLabel.length > 160) {
    throw new MCardsIntegrationInvariantError(
      'Provider work item label is invalid'
    );
  }
  if (safeInstructions && safeInstructions.length > 2_000) {
    throw new MCardsIntegrationInvariantError(
      'Provider work item instructions are too long'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.distributorOrganizationId,
        operation: 'mcards.provider_work_item.create',
        key: input.idempotencyKey,
        request: {
          connectionId: input.connectionId,
          resourceType: input.resourceType,
          requestedLabel,
          safeInstructions,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new MCardsIntegrationInvariantError(
            'Provider work request is incomplete'
          );
        }
        return { workItemId: claim.resourceId, status: 'requested' as const };
      }
      const [distributor, connection] = await Promise.all([
        transaction
          .select({ id: organizations.id })
          .from(organizations)
          .where(
            and(
              eq(organizations.id, input.distributorOrganizationId),
              eq(organizations.type, 'distributor'),
              eq(organizations.status, 'active')
            )
          )
          .limit(1),
        transaction
          .select({ id: externalConnections.id })
          .from(externalConnections)
          .where(
            and(
              eq(externalConnections.id, input.connectionId),
              eq(externalConnections.status, 'active')
            )
          )
          .limit(1),
      ]);
      if (!distributor[0] || !connection[0]) {
        throw new MCardsIntegrationInvariantError(
          'An active Distributor and connection are required'
        );
      }
      const rows = await transaction
        .insert(providerWorkItems)
        .values({
          distributorOrganizationId: input.distributorOrganizationId,
          connectionId: input.connectionId,
          resourceType: input.resourceType,
          status: 'requested',
          requestedLabel,
          safeInstructions,
          createdByUserId: input.userId,
          updatedByUserId: input.userId,
        })
        .returning({ id: providerWorkItems.id });
      const response = {
        workItemId: rows[0]!.id,
        status: 'requested' as const,
      };
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        selectedOrganizationId: input.distributorOrganizationId,
        accessPath: decision.path,
        targetType: 'provider_work_item',
        targetId: rows[0]!.id,
        action: 'mcards.provider_work_item.created',
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          resourceType: input.resourceType,
          requestedLabel,
        },
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: response,
        resourceType: 'provider_work_item',
        resourceId: rows[0]!.id,
      });
      return response;
    }
  );
}

export async function transitionProviderWorkItem(
  database: Database,
  input: {
    userId: string;
    workItemId: string;
    status: Exclude<ProviderWorkItemStatus, 'requested'>;
    providerExternalId?: string | null;
    evidenceReference?: string | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const evidenceReference = input.evidenceReference?.trim() || null;
  if (evidenceReference && evidenceReference.length > 500) {
    throw new MCardsIntegrationInvariantError('Evidence reference is too long');
  }
  if (
    input.status === 'completed' &&
    (!input.providerExternalId || !evidenceReference)
  ) {
    throw new MCardsIntegrationInvariantError(
      'Completion requires the provider UUID and evidence reference'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'mcards.provider_work_item.transition',
        key: input.idempotencyKey,
        request: {
          workItemId: input.workItemId,
          status: input.status,
          providerExternalId: input.providerExternalId ?? null,
          evidenceReference,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new MCardsIntegrationInvariantError(
            'Provider work transition is incomplete'
          );
        }
        return { workItemId: input.workItemId, status: input.status };
      }
      const rows = await transaction
        .select({
          status: providerWorkItems.status,
          distributorOrganizationId:
            providerWorkItems.distributorOrganizationId,
        })
        .from(providerWorkItems)
        .where(eq(providerWorkItems.id, input.workItemId))
        .limit(1)
        .for('update');
      const workItem = rows[0];
      if (!workItem || !transitions[workItem.status].includes(input.status)) {
        throw new MCardsIntegrationInvariantError(
          'Provider work item transition is not allowed'
        );
      }
      const now = new Date();
      await transaction
        .update(providerWorkItems)
        .set({
          status: input.status,
          providerExternalId:
            input.status === 'completed' ? input.providerExternalId : undefined,
          evidenceReference:
            input.status === 'completed' ? evidenceReference : undefined,
          completedAt: input.status === 'completed' ? now : null,
          completedByUserId:
            input.status === 'completed' ? input.userId : null,
          cancelledAt: input.status === 'cancelled' ? now : null,
          cancelledByUserId:
            input.status === 'cancelled' ? input.userId : null,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(providerWorkItems.id, input.workItemId));
      const response = { workItemId: input.workItemId, status: input.status };
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        selectedOrganizationId: workItem.distributorOrganizationId,
        accessPath: decision.path,
        targetType: 'provider_work_item',
        targetId: input.workItemId,
        action: `mcards.provider_work_item.${input.status}`,
        requestId: input.requestId,
        beforeMetadata: { status: workItem.status },
        afterMetadata: {
          status: input.status,
          providerExternalId:
            input.status === 'completed' ? input.providerExternalId : undefined,
          evidenceReference:
            input.status === 'completed' ? evidenceReference : undefined,
        },
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'provider_work_item',
        resourceId: input.workItemId,
      });
      return response;
    }
  );
}
