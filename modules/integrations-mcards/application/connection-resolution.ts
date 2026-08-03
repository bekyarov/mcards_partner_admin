import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import {
  MCardsProviderError,
  type ProviderConnection,
  type ProviderRequestEvidence,
} from '../domain/provider-adapter';
import type { MCardsResourceType } from '../domain/integration';
import {
  externalConnections,
  externalMappings,
  mCardsMappingSets,
} from '../infrastructure/db/schema';

const evidence = (operationKey: string, connectionId = 'unresolved'): ProviderRequestEvidence => ({
  operationKey,
  connectionId,
  environment: 'uat',
  correlationId: 'unresolved',
  providerRequestId: null,
  attemptedAt: new Date().toISOString(),
  succeededAt: null,
  attempts: 0,
  rateLimit: {
    limit: null,
    remaining: null,
    resetAt: null,
    retryAfterSeconds: null,
  },
});

export async function resolveMappedProviderContext(
  database: DatabaseExecutor,
  input: {
    distributorOrganizationId: string;
    operationKey: string;
    requiredResources?: readonly MCardsResourceType[];
  }
): Promise<{
  connection: ProviderConnection;
  mappingSetId: string;
  mappingSetVersion: number;
  resources: ReadonlyMap<MCardsResourceType, readonly string[]>;
}> {
  const [row] = await database
    .select({
      mappingSetId: mCardsMappingSets.id,
      mappingSetVersion: mCardsMappingSets.version,
      connectionId: externalConnections.id,
      environment: externalConnections.environment,
      apiBaseUrl: externalConnections.apiBaseUrl,
      credentialReference: externalConnections.credentialReference,
      capabilities: externalConnections.capabilities,
      mappings: sql<
        Array<{
          resourceType: MCardsResourceType;
          externalId: string;
        }>
      >`coalesce(
        jsonb_agg(
          jsonb_build_object(
            'resourceType', ${externalMappings.resourceType},
            'externalId', ${externalMappings.externalId}
          )
        ) filter (where ${externalMappings.id} is not null),
        '[]'::jsonb
      )`,
    })
    .from(mCardsMappingSets)
    .innerJoin(
      externalConnections,
      eq(externalConnections.id, mCardsMappingSets.connectionId)
    )
    .leftJoin(
      externalMappings,
      eq(externalMappings.mappingSetId, mCardsMappingSets.id)
    )
    .where(
      and(
        eq(
          mCardsMappingSets.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        inArray(mCardsMappingSets.status, [
          'valid',
          'active',
          'degraded',
        ]),
        eq(mCardsMappingSets.associationConfirmed, true),
        eq(externalConnections.status, 'active')
      )
    )
    .groupBy(
      mCardsMappingSets.id,
      externalConnections.id,
      externalConnections.environment,
      externalConnections.apiBaseUrl,
      externalConnections.credentialReference,
      externalConnections.capabilities
    )
    .orderBy(desc(mCardsMappingSets.version))
    .limit(1);
  if (!row) {
    throw new MCardsProviderError({
      code: 'mapping_unavailable',
      message: 'No active connection-scoped mapping is available.',
      evidence: evidence(input.operationKey),
    });
  }
  const resources = new Map<MCardsResourceType, string[]>();
  for (const mapping of row.mappings) {
    resources.set(mapping.resourceType, [
      ...(resources.get(mapping.resourceType) ?? []),
      mapping.externalId,
    ]);
  }
  if (
    input.requiredResources?.some(
      (resourceType) => !resources.get(resourceType)?.length
    )
  ) {
    throw new MCardsProviderError({
      code: 'mapping_unavailable',
      message: 'The operation requires a resource absent from the active mapping.',
      evidence: evidence(input.operationKey, row.connectionId),
    });
  }
  return {
    connection: {
      id: row.connectionId,
      environment: row.environment,
      apiBaseUrl: row.apiBaseUrl,
      credentialReference: row.credentialReference,
      capabilities: row.capabilities,
    },
    mappingSetId: row.mappingSetId,
    mappingSetVersion: row.mappingSetVersion,
    resources,
  };
}

export async function resolveActiveProviderConnection(
  database: DatabaseExecutor,
  input: { connectionId: string; operationKey: string }
): Promise<ProviderConnection> {
  const [row] = await database
    .select({
      id: externalConnections.id,
      environment: externalConnections.environment,
      apiBaseUrl: externalConnections.apiBaseUrl,
      credentialReference: externalConnections.credentialReference,
      capabilities: externalConnections.capabilities,
    })
    .from(externalConnections)
    .where(
      and(
        eq(externalConnections.id, input.connectionId),
        eq(externalConnections.status, 'active')
      )
    )
    .limit(1);
  if (!row) {
    throw new MCardsProviderError({
      code: 'connection_unavailable',
      message: 'The requested provider connection is not active.',
      evidence: evidence(input.operationKey, input.connectionId),
    });
  }
  return row;
}

export function assertMappingUsesConnection(
  mappedConnectionId: string,
  requestedConnectionId: string,
  operationKey: string
) {
  if (mappedConnectionId !== requestedConnectionId) {
    throw new MCardsProviderError({
      code: 'mapping_connection_mismatch',
      message: 'The mapping does not belong to the requested connection.',
      evidence: evidence(operationKey, requestedConnectionId),
    });
  }
}
