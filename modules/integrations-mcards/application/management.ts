import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { appendAuditEvent } from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import {
  assertMappingResourceSet,
  MCardsIntegrationInvariantError,
  normalizeCredentialReference,
  normalizeMCardsBaseUrl,
  type ExternalConnectionStatus,
  type MCardsEnvironment,
  type MCardsResourceType,
} from '../domain/integration';
import {
  distributorLaunches,
  externalConnections,
  externalMappings,
  mCardsMappingSets,
} from '../infrastructure/db/schema';

export type PlatformMCardsManagementModel = {
  connections: {
    id: string;
    environment: MCardsEnvironment;
    name: string;
    status: ExternalConnectionStatus;
    apiBaseUrl: string;
    credentialConfigured: boolean;
    capabilities: string[];
    healthStatus: string;
    lastHealthCheckedAt: string | null;
    lastHealthErrorCode: string | null;
  }[];
  distributors: {
    id: string;
    name: string;
    organizationStatus: string;
    launchState: string;
    readinessStatus: string;
    activeMappingSetId: string | null;
    latestMapping: {
      id: string;
      connectionId: string;
      version: number;
      status: string;
      environment: MCardsEnvironment;
      associationConfirmed: boolean;
      lastValidatedAt: string | null;
      resources: {
        type: MCardsResourceType;
        externalId: string;
        isPrimary: boolean;
        label: string | null;
      }[];
    } | null;
  }[];
};

export async function loadPlatformMCardsManagement(
  database: Database,
  input: { userId: string; requestId: string }
): Promise<PlatformMCardsManagementModel> {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const [connectionRows, distributorRows, mappingRows] = await Promise.all([
        transaction
          .select()
          .from(externalConnections)
          .orderBy(externalConnections.environment, externalConnections.name),
        transaction
          .select({
            id: organizations.id,
            name: organizations.name,
            organizationStatus: organizations.status,
            launchState: distributorLaunches.state,
            readinessStatus: distributorLaunches.readinessStatus,
            activeMappingSetId: distributorLaunches.activeMappingSetId,
          })
          .from(organizations)
          .leftJoin(
            distributorLaunches,
            eq(distributorLaunches.distributorOrganizationId, organizations.id)
          )
          .where(eq(organizations.type, 'distributor'))
          .orderBy(organizations.name),
        transaction
          .select({
            id: mCardsMappingSets.id,
            distributorOrganizationId: mCardsMappingSets.distributorOrganizationId,
            connectionId: mCardsMappingSets.connectionId,
            version: mCardsMappingSets.version,
            status: mCardsMappingSets.status,
            associationConfirmed: mCardsMappingSets.associationConfirmed,
            lastValidatedAt: mCardsMappingSets.lastValidatedAt,
            environment: externalConnections.environment,
          })
          .from(mCardsMappingSets)
          .innerJoin(
            externalConnections,
            eq(externalConnections.id, mCardsMappingSets.connectionId)
          )
          .orderBy(
            mCardsMappingSets.distributorOrganizationId,
            desc(mCardsMappingSets.version)
          ),
      ]);

      const latestByDistributor = new Map<string, (typeof mappingRows)[number]>();
      for (const row of mappingRows) {
        if (!latestByDistributor.has(row.distributorOrganizationId)) {
          latestByDistributor.set(row.distributorOrganizationId, row);
        }
      }
      const latestIds = [...latestByDistributor.values()].map(({ id }) => id);
      const resources = latestIds.length
        ? await transaction
            .select({
              mappingSetId: externalMappings.mappingSetId,
              type: externalMappings.resourceType,
              externalId: externalMappings.externalId,
              isPrimary: externalMappings.isPrimary,
              label: externalMappings.label,
            })
            .from(externalMappings)
            .where(inArray(externalMappings.mappingSetId, latestIds))
            .orderBy(externalMappings.resourceType, externalMappings.externalId)
        : [];

      return {
        connections: connectionRows.map((row) => ({
          id: row.id,
          environment: row.environment,
          name: row.name,
          status: row.status,
          apiBaseUrl: row.apiBaseUrl,
          credentialConfigured: Boolean(row.credentialReference),
          capabilities: row.capabilities,
          healthStatus: row.healthStatus,
          lastHealthCheckedAt: row.lastHealthCheckedAt?.toISOString() ?? null,
          lastHealthErrorCode: row.lastHealthErrorCode,
        })),
        distributors: distributorRows.map((distributor) => {
          const latest = latestByDistributor.get(distributor.id);
          return {
            id: distributor.id,
            name: distributor.name,
            organizationStatus: distributor.organizationStatus,
            launchState: distributor.launchState ?? 'mapping_required',
            readinessStatus: distributor.readinessStatus ?? 'unknown',
            activeMappingSetId: distributor.activeMappingSetId,
            latestMapping: latest
              ? {
                  id: latest.id,
                  connectionId: latest.connectionId,
                  version: latest.version,
                  status: latest.status,
                  environment: latest.environment,
                  associationConfirmed: latest.associationConfirmed,
                  lastValidatedAt:
                    latest.lastValidatedAt?.toISOString() ?? null,
                  resources: resources
                    .filter(({ mappingSetId }) => mappingSetId === latest.id)
                    .map((resource) => ({
                      type: resource.type,
                      externalId: resource.externalId,
                      isPrimary: resource.isPrimary,
                      label: resource.label,
                    })),
                }
              : null,
          };
        }),
      };
    }
  );
}

export async function createMCardsConnection(
  database: Database,
  input: {
    userId: string;
    environment: MCardsEnvironment;
    name: string;
    apiBaseUrl: string;
    credentialReference: string;
    capabilities?: string[];
    idempotencyKey: string;
    requestId: string;
  }
) {
  const name = input.name.trim();
  if (!name || name.length > 120) {
    throw new MCardsIntegrationInvariantError('Connection name is invalid');
  }
  const apiBaseUrl = normalizeMCardsBaseUrl(input.apiBaseUrl);
  const credentialReference = normalizeCredentialReference(
    input.credentialReference
  );
  const capabilities = [...new Set(input.capabilities ?? [])].sort();
  if (capabilities.some((key) => !/^[a-z][a-z0-9_.-]{0,79}$/.test(key))) {
    throw new MCardsIntegrationInvariantError('Connection capability is invalid');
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
        operation: 'mcards.connection.create',
        key: input.idempotencyKey,
        request: {
          environment: input.environment,
          name,
          apiBaseUrl,
          credentialReference,
          capabilities,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new MCardsIntegrationInvariantError(
            'Connection request is incomplete'
          );
        }
        return { connectionId: claim.resourceId, status: 'draft' as const };
      }
      const rows = await transaction
        .insert(externalConnections)
        .values({
          provider: 'mcards',
          environment: input.environment,
          name,
          status: 'draft',
          apiBaseUrl,
          credentialReference,
          capabilities,
          createdByUserId: input.userId,
          updatedByUserId: input.userId,
        })
        .returning({ id: externalConnections.id });
      const connectionId = rows[0]!.id;
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        targetType: 'external_connection',
        targetId: connectionId,
        action: 'mcards.connection.created',
        requestId: input.requestId,
        afterMetadata: {
          provider: 'mcards',
          environment: input.environment,
          name,
          apiBaseUrl,
          capabilities,
          credentialConfigured: true,
        },
      });
      const response = { connectionId, status: 'draft' as const };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: response,
        resourceType: 'external_connection',
        resourceId: connectionId,
      });
      return response;
    }
  );
}

export async function setMCardsConnectionStatus(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    status: Exclude<ExternalConnectionStatus, 'retired'>;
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
        operation: 'mcards.connection.status.set',
        key: input.idempotencyKey,
        request: { connectionId: input.connectionId, status: input.status },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new MCardsIntegrationInvariantError('Status request is incomplete');
        }
        return { connectionId: input.connectionId, status: input.status };
      }
      const before = await transaction
        .select({ status: externalConnections.status })
        .from(externalConnections)
        .where(eq(externalConnections.id, input.connectionId))
        .limit(1)
        .for('update');
      if (!before[0] || before[0].status === 'retired') {
        throw new MCardsIntegrationInvariantError('Connection is not mutable');
      }
      await transaction
        .update(externalConnections)
        .set({
          status: input.status,
          updatedAt: new Date(),
          updatedByUserId: input.userId,
        })
        .where(eq(externalConnections.id, input.connectionId));
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        targetType: 'external_connection',
        targetId: input.connectionId,
        action: 'mcards.connection.status_changed',
        requestId: input.requestId,
        beforeMetadata: { status: before[0].status },
        afterMetadata: { status: input.status },
      });
      const response = {
        connectionId: input.connectionId,
        status: input.status,
      };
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

export async function createMCardsMappingSet(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    connectionId: string;
    associationConfirmed: boolean;
    resources: {
      resourceType: MCardsResourceType;
      externalId: string;
      isPrimary?: boolean;
      label?: string | null;
    }[];
    idempotencyKey: string;
    requestId: string;
  }
) {
  assertMappingResourceSet(input.resources);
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
        operation: 'mcards.mapping_set.create',
        key: input.idempotencyKey,
        request: {
          connectionId: input.connectionId,
          associationConfirmed: input.associationConfirmed,
          resources: input.resources,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new MCardsIntegrationInvariantError('Mapping request is incomplete');
        }
        return { mappingSetId: claim.resourceId, status: 'draft' as const };
      }
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`${input.distributorOrganizationId}:${input.connectionId}`}, 0))`
      );
      const [distributor, connection, versionRows] = await Promise.all([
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
          .select({ id: externalConnections.id, status: externalConnections.status })
          .from(externalConnections)
          .where(eq(externalConnections.id, input.connectionId))
          .limit(1),
        transaction
          .select({ version: sql<number>`coalesce(max(${mCardsMappingSets.version}), 0)` })
          .from(mCardsMappingSets)
          .where(
            and(
              eq(
                mCardsMappingSets.distributorOrganizationId,
                input.distributorOrganizationId
              ),
              eq(mCardsMappingSets.connectionId, input.connectionId)
            )
          ),
      ]);
      if (!distributor[0]) {
        throw new MCardsIntegrationInvariantError('Active Distributor not found');
      }
      if (!connection[0] || connection[0].status === 'retired') {
        throw new MCardsIntegrationInvariantError('Connection is unavailable');
      }
      const version = Number(versionRows[0]?.version ?? 0) + 1;
      const mappingSetId = crypto.randomUUID();
      const confirmation = input.associationConfirmed
        ? { confirmedByUserId: input.userId, confirmedAt: new Date() }
        : { confirmedByUserId: null, confirmedAt: null };
      await transaction.insert(mCardsMappingSets).values({
        id: mappingSetId,
        distributorOrganizationId: input.distributorOrganizationId,
        connectionId: input.connectionId,
        version,
        status: 'draft',
        associationConfirmed: input.associationConfirmed,
        ...confirmation,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.insert(externalMappings).values(
        input.resources.map((resource) => ({
          mappingSetId,
          resourceType: resource.resourceType,
          externalId: resource.externalId,
          isPrimary: resource.isPrimary ?? false,
          label: resource.label?.trim() || null,
          createdByUserId: input.userId,
          updatedByUserId: input.userId,
        }))
      );
      await transaction
        .insert(distributorLaunches)
        .values({
          distributorOrganizationId: input.distributorOrganizationId,
          state: 'mapping_required',
          createdByUserId: input.userId,
          updatedByUserId: input.userId,
        })
        .onConflictDoNothing();
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        selectedOrganizationId: input.distributorOrganizationId,
        accessPath: decision.path,
        targetType: 'mcards_mapping_set',
        targetId: mappingSetId,
        action: 'mcards.mapping_set.created',
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          version,
          associationConfirmed: input.associationConfirmed,
          resourceCounts: input.resources.reduce<Record<string, number>>(
            (counts, resource) => ({
              ...counts,
              [resource.resourceType]: (counts[resource.resourceType] ?? 0) + 1,
            }),
            {}
          ),
        },
      });
      const response = { mappingSetId, status: 'draft' as const };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: response,
        resourceType: 'mcards_mapping_set',
        resourceId: mappingSetId,
      });
      return response;
    }
  );
}
