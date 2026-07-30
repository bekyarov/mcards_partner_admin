import { and, eq } from 'drizzle-orm';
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
  resources: ReadonlyMap<MCardsResourceType, readonly string[]>;
}> {
  const [row] = await database
    .select({
      mappingSetId: mCardsMappingSets.id,
      connectionId: externalConnections.id,
      environment: externalConnections.environment,
      apiBaseUrl: externalConnections.apiBaseUrl,
      credentialReference: externalConnections.credentialReference,
      capabilities: externalConnections.capabilities,
    })
    .from(mCardsMappingSets)
    .innerJoin(
      externalConnections,
      eq(externalConnections.id, mCardsMappingSets.connectionId)
    )
    .where(
      and(
        eq(
          mCardsMappingSets.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        eq(mCardsMappingSets.status, 'active'),
        eq(externalConnections.status, 'active')
      )
    )
    .limit(1);
  if (!row) {
    throw new MCardsProviderError({
      code: 'mapping_unavailable',
      message: 'No active connection-scoped mapping is available.',
      evidence: evidence(input.operationKey),
    });
  }
  const mappingRows = await database
    .select({
      resourceType: externalMappings.resourceType,
      externalId: externalMappings.externalId,
    })
    .from(externalMappings)
    .where(eq(externalMappings.mappingSetId, row.mappingSetId));
  const resources = new Map<MCardsResourceType, string[]>();
  for (const mapping of mappingRows) {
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
