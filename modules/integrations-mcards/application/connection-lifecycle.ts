import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { appendAuditEvent } from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import {
  MCardsIntegrationInvariantError,
  normalizeCredentialReference,
} from '../domain/integration';
import {
  distributorLaunches,
  externalConnections,
  mCardsMappingSets,
} from '../infrastructure/db/schema';
import {
  credentialReferenceIsConfigured,
  probeMCardsConnection,
} from '../infrastructure/http/mapping-probe';

const idempotencyExpiry = () => new Date(Date.now() + 24 * 60 * 60 * 1000);

export async function checkMCardsConnectionHealth(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const target = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select({
          id: externalConnections.id,
          status: externalConnections.status,
          apiBaseUrl: externalConnections.apiBaseUrl,
          environment: externalConnections.environment,
          credentialReference: externalConnections.credentialReference,
          credentialVersion: externalConnections.credentialVersion,
        })
        .from(externalConnections)
        .where(eq(externalConnections.id, input.connectionId))
        .limit(1);
      if (!rows[0] || rows[0].status === 'retired') {
        throw new MCardsIntegrationInvariantError('Connection is unavailable');
      }
      return rows[0];
    }
  );

  const probe = await probeMCardsConnection(target);
  const checkedAt = new Date();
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
        operation: 'mcards.connection.health_check',
        key: input.idempotencyKey,
        request: {
          connectionId: input.connectionId,
          credentialVersion: target.credentialVersion,
        },
        expiresAt: idempotencyExpiry(),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new MCardsIntegrationInvariantError(
            'Connection health request is incomplete'
          );
        }
        return claim.responseEnvelope as {
          connectionId: string;
          healthStatus: 'healthy' | 'unavailable';
          errorCode: string | null;
          errorCategory: string | null;
          operatorGuidance: string | null;
        };
      }
      const updated = await transaction
        .update(externalConnections)
        .set({
          healthStatus: probe.ok ? 'healthy' : 'unavailable',
          lastHealthCheckedAt: checkedAt,
          lastHealthSuccessAt: probe.ok ? checkedAt : undefined,
          lastHealthErrorCode: probe.errorCode,
          updatedAt: checkedAt,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(externalConnections.id, input.connectionId),
            eq(externalConnections.credentialVersion, target.credentialVersion),
            inArray(externalConnections.status, ['draft', 'active', 'disabled'])
          )
        )
        .returning({ id: externalConnections.id });
      if (!updated[0]) {
        throw new MCardsIntegrationInvariantError(
          'Connection changed while its health was being checked'
        );
      }
      const response = {
        connectionId: input.connectionId,
        healthStatus: probe.ok
          ? ('healthy' as const)
          : ('unavailable' as const),
        errorCode: probe.errorCode,
        errorCategory: probe.errorCategory,
        operatorGuidance: probe.operatorGuidance,
      };
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        targetType: 'external_connection',
        targetId: input.connectionId,
        action: 'mcards.connection.health_checked',
        requestId: input.requestId,
        afterMetadata: {
          healthy: probe.ok,
          statusCode: probe.statusCode,
          providerRequestId: probe.requestId,
          errorCode: probe.errorCode,
          errorCategory: probe.errorCategory,
        },
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'external_connection',
        resourceId: input.connectionId,
      });
      return response;
    }
  );
}

export async function rotateMCardsConnectionCredential(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    credentialReference: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const credentialReference = normalizeCredentialReference(
    input.credentialReference
  );
  if (!credentialReferenceIsConfigured(credentialReference)) {
    throw new MCardsIntegrationInvariantError(
      'The replacement credential reference is not configured on the server'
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
        operation: 'mcards.connection.credential.rotate',
        key: input.idempotencyKey,
        request: {
          connectionId: input.connectionId,
          credentialReference,
        },
        expiresAt: idempotencyExpiry(),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new MCardsIntegrationInvariantError(
            'Credential rotation is incomplete'
          );
        }
        return claim.responseEnvelope as {
          connectionId: string;
          status: 'disabled';
          credentialVersion: number;
        };
      }
      const before = await transaction
        .select({
          status: externalConnections.status,
          credentialReference: externalConnections.credentialReference,
          credentialVersion: externalConnections.credentialVersion,
        })
        .from(externalConnections)
        .where(eq(externalConnections.id, input.connectionId))
        .limit(1)
        .for('update');
      if (!before[0] || before[0].status === 'retired') {
        throw new MCardsIntegrationInvariantError('Connection is not mutable');
      }
      if (before[0].credentialReference === credentialReference) {
        throw new MCardsIntegrationInvariantError(
          'Credential rotation requires a new reference'
        );
      }
      const rotatedAt = new Date();
      const credentialVersion = before[0].credentialVersion + 1;
      await transaction
        .update(externalConnections)
        .set({
          credentialReference,
          credentialVersion,
          credentialRotatedAt: rotatedAt,
          credentialRotatedByUserId: input.userId,
          status: 'disabled',
          healthStatus: 'unknown',
          lastHealthCheckedAt: null,
          lastHealthErrorCode: null,
          updatedAt: rotatedAt,
          updatedByUserId: input.userId,
        })
        .where(eq(externalConnections.id, input.connectionId));
      const affected = await transaction
        .update(mCardsMappingSets)
        .set({
          status: 'degraded',
          validationErrorCategory: 'configuration',
          operatorGuidance:
            'Revalidate this mapping after checking the rotated connection.',
          updatedAt: rotatedAt,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(mCardsMappingSets.connectionId, input.connectionId),
            eq(mCardsMappingSets.status, 'active')
          )
        )
        .returning({
          distributorOrganizationId:
            mCardsMappingSets.distributorOrganizationId,
        });
      if (affected.length) {
        await transaction
          .update(distributorLaunches)
          .set({
            state: 'suspended',
            suspendedFromState: sql`${distributorLaunches.state}`,
            suspensionSource: 'provider',
            readinessStatus: 'blocked',
            suspendedAt: rotatedAt,
            suspendedByUserId: input.userId,
            updatedAt: rotatedAt,
            updatedByUserId: input.userId,
          })
          .where(
            and(
              inArray(
                distributorLaunches.distributorOrganizationId,
                affected.map(({ distributorOrganizationId }) =>
                  distributorOrganizationId
                )
              ),
              ne(distributorLaunches.state, 'suspended')
            )
          );
      }
      const response = {
        connectionId: input.connectionId,
        status: 'disabled' as const,
        credentialVersion,
      };
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        targetType: 'external_connection',
        targetId: input.connectionId,
        action: 'mcards.connection.credential_rotated',
        requestId: input.requestId,
        beforeMetadata: {
          status: before[0].status,
          credentialVersion: before[0].credentialVersion,
        },
        afterMetadata: {
          status: 'disabled',
          credentialVersion,
          affectedMappingCount: affected.length,
        },
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'external_connection',
        resourceId: input.connectionId,
      });
      return response;
    }
  );
}

export async function retireMCardsConnection(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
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
        operation: 'mcards.connection.retire',
        key: input.idempotencyKey,
        request: { connectionId: input.connectionId },
        expiresAt: idempotencyExpiry(),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new MCardsIntegrationInvariantError(
            'Connection retirement is incomplete'
          );
        }
        return { connectionId: input.connectionId, status: 'retired' as const };
      }
      const operationalMappings = await transaction
        .select({ id: mCardsMappingSets.id })
        .from(mCardsMappingSets)
        .where(
          and(
            eq(mCardsMappingSets.connectionId, input.connectionId),
            inArray(mCardsMappingSets.status, ['active', 'degraded'])
          )
        )
        .limit(1);
      if (operationalMappings[0]) {
        throw new MCardsIntegrationInvariantError(
          'Retire or replace operational mappings before retiring the connection'
        );
      }
      const retiredAt = new Date();
      const updated = await transaction
        .update(externalConnections)
        .set({
          status: 'retired',
          retiredAt,
          healthStatus: 'unknown',
          updatedAt: retiredAt,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(externalConnections.id, input.connectionId),
            inArray(externalConnections.status, ['draft', 'disabled'])
          )
        )
        .returning({ id: externalConnections.id });
      if (!updated[0]) {
        throw new MCardsIntegrationInvariantError(
          'Only a draft or disabled connection without operational mappings can be retired'
        );
      }
      const response = {
        connectionId: input.connectionId,
        status: 'retired' as const,
      };
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        targetType: 'external_connection',
        targetId: input.connectionId,
        action: 'mcards.connection.retired',
        requestId: input.requestId,
      });
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'external_connection',
        resourceId: input.connectionId,
      });
      return response;
    }
  );
}
