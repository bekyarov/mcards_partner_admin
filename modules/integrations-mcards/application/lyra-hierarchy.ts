import type { Database } from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import type { RequestContext } from '@/modules/identity-access/domain/authorization';
import {
  assertCardholderBelongsToMappedPrograms,
  projectCardholder,
  type CardholderProjection,
} from '../domain/lyra-dtos';
import type { ProviderRequestEvidence } from '../domain/provider-adapter';
import { baselineProviderOperations } from '../infrastructure/http/baseline-operations';
import { lyraHierarchyOperations } from '../infrastructure/http/lyra-operations';
import { createMCardsProviderPorts } from '../infrastructure/http/provider-ports';
import { resolveMappedProviderContext } from './connection-resolution';

function firstResource(
  resources: ReadonlyMap<string, readonly string[]>,
  type: string
) {
  const id = resources.get(type)?.[0];
  if (!id) throw new Error(`mapped_${type}_required`);
  return id;
}

function piiMode(context: RequestContext): 'full' | 'masked' {
  if (context.directAccess) return 'full';
  if (
    context.platformAccess?.roleTemplateKeys.some((key) =>
      key.startsWith('support_elevation_')
    )
  ) {
    return 'full';
  }
  return 'masked';
}

function lineage(input: {
  mappingSetId: string;
  connectionId: string;
  distributorId: string;
  marketerId?: string | null;
  programIds: readonly string[];
}) {
  return {
    mappingSetId: input.mappingSetId,
    connectionId: input.connectionId,
    distributorId: input.distributorId,
    marketerId: input.marketerId ?? null,
    programIds: input.programIds,
  };
}

export async function loadMappedDistributorSummary(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.organization.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: lyraHierarchyOperations.distributor.key,
        requiredResources: ['distributor', 'distributor_card'],
      });
      const distributorId = firstResource(mapped.resources, 'distributor');
      const marketerId = mapped.resources.get('marketer')?.[0] ?? null;
      const programIds = mapped.resources.get('distributor_card') ?? [];
      const port = createMCardsProviderPorts().distributors;
      const [distributor, dashboard, cards, marketer] = await Promise.all([
        port.read(lyraHierarchyOperations.distributor, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { distributor_uuid: distributorId },
        }),
        port.read(lyraHierarchyOperations.distributorDashboard, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { distributor_uuid: distributorId },
        }),
        port.read(lyraHierarchyOperations.distributorCards, {
          connection: mapped.connection,
          correlationId: input.requestId,
          query: { page: 1, per_page: 100 },
        }),
        marketerId
          ? port.read(lyraHierarchyOperations.marketer, {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: { marketer_uuid: marketerId },
            })
          : Promise.resolve(null),
      ]);
      if (
        distributor.data.distributor_uuid.toLowerCase() !==
        distributorId.toLowerCase()
      ) {
        throw new Error('provider_distributor_mapping_mismatch');
      }
      const allowedPrograms = new Set(programIds.map((id) => id.toLowerCase()));
      const scopedCards = cards.data.distributor_cards.filter((card) =>
        allowedPrograms.has(card.distributor_card_uuid.toLowerCase())
      );
      if (scopedCards.length !== programIds.length) {
        throw new Error('provider_program_mapping_mismatch');
      }
      if (
        marketer &&
        marketer.data.marketer_uuid.toLowerCase() !== marketerId?.toLowerCase()
      ) {
        throw new Error('provider_marketer_mapping_mismatch');
      }
      return {
        source: 'mCards' as const,
        scope: 'mapped_distributor' as const,
        distributor: {
          id: distributor.data.distributor_uuid.toLowerCase(),
          name: distributor.data.distributor_name,
        },
        marketer: marketer
          ? {
              id: marketer.data.marketer_uuid.toLowerCase(),
              name: marketer.data.name,
            }
          : null,
        programs: scopedCards.map((card) => ({
          id: card.distributor_card_uuid.toLowerCase(),
          title: card.distributor_card_title,
          imageUrl: card.distributor_card_image_url ?? null,
          status: card.status ?? 'unknown',
        })),
        facts: dashboard.data,
        lineage: lineage({
          mappingSetId: mapped.mappingSetId,
          connectionId: mapped.connection.id,
          distributorId,
          marketerId,
          programIds,
        }),
        freshness: {
          state: 'fresh' as const,
          lastAttemptAt: dashboard.evidence.attemptedAt,
          lastSuccessAt: dashboard.evidence.succeededAt,
        },
        evidence: [distributor.evidence, dashboard.evidence, cards.evidence]
          .concat(marketer ? [marketer.evidence] : [])
          .map(safeEvidence),
      };
    }
  );
}

export async function searchMappedCardholders(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    page: number;
    perPage: number;
    search?: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.cardholders.read',
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      if (
        !Number.isSafeInteger(input.page) ||
        input.page < 1 ||
        !Number.isSafeInteger(input.perPage) ||
        input.perPage < 1 ||
        input.perPage > 100 ||
        (input.search?.length ?? 0) > 120
      ) {
        throw new Error('invalid_provider_query');
      }
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: baselineProviderOperations.distributorsCardholders.key,
        requiredResources: ['distributor', 'distributor_card'],
      });
      const distributorId = firstResource(mapped.resources, 'distributor');
      const programIds = mapped.resources.get('distributor_card') ?? [];
      const result = await createMCardsProviderPorts().distributors.read(
        baselineProviderOperations.distributorsCardholders,
        {
          connection: mapped.connection,
          correlationId: input.requestId,
          query: {
            page: input.page,
            per_page: input.perPage,
            search: input.search?.trim() || undefined,
            distributor_uuid: distributorId,
            distributor_card_uuid:
              programIds.length === 1 ? programIds[0] : undefined,
          },
        }
      );
      for (const cardholder of result.data.cardholders) {
        assertCardholderBelongsToMappedPrograms(cardholder, programIds);
      }
      return {
        items: result.data.cardholders.map((cardholder) =>
          projectCardholder(cardholder, piiMode(context))
        ),
        pagination: {
          page: result.data.pagination.page,
          perPage: result.data.pagination.per_page,
          totalCount: result.data.pagination.total_count,
        },
        source: 'mCards' as const,
        scope: 'mapped_distributor' as const,
        freshness: {
          state: 'fresh' as const,
          lastAttemptAt: result.evidence.attemptedAt,
          lastSuccessAt: result.evidence.succeededAt,
        },
        evidence: safeEvidence(result.evidence),
      };
    }
  );
}

export async function loadMappedCardholder(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    cardholderId: string;
    requestId: string;
  }
): Promise<{
  item: CardholderProjection;
  source: 'mCards';
  scope: 'mapped_distributor';
  evidence: ReturnType<typeof safeEvidence>;
}> {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.cardholders.read',
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: lyraHierarchyOperations.cardholder.key,
        requiredResources: ['distributor_card'],
      });
      const programIds = mapped.resources.get('distributor_card') ?? [];
      const result = await createMCardsProviderPorts().distributors.read(
        lyraHierarchyOperations.cardholder,
        {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { cardholder_uuid: input.cardholderId },
        }
      );
      if (
        result.data.cardholder_uuid.toLowerCase() !==
        input.cardholderId.toLowerCase()
      ) {
        throw new Error('provider_child_mapping_mismatch');
      }
      assertCardholderBelongsToMappedPrograms(result.data, programIds);
      return {
        item: projectCardholder(result.data, piiMode(context)),
        source: 'mCards' as const,
        scope: 'mapped_distributor' as const,
        evidence: safeEvidence(result.evidence),
      };
    }
  );
}

export async function loadMappedIssuedCard(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    cardholderId: string;
    issuedCardId: string;
    requestId: string;
  }
) {
  const result = await loadMappedCardholder(database, input);
  const card = result.item.cards.find(
    ({ id }) => id === input.issuedCardId.toLowerCase()
  );
  if (!card) throw new Error('provider_child_mapping_mismatch');
  return {
    item: card,
    cardholder: {
      id: result.item.id,
      displayName: result.item.displayName,
    },
    source: result.source,
    scope: result.scope,
    evidence: result.evidence,
  };
}

function safeEvidence(value: ProviderRequestEvidence) {
  return {
    operationKey: value.operationKey,
    connectionId: value.connectionId,
    correlationId: value.correlationId,
    providerRequestId: value.providerRequestId,
    lastAttemptAt: value.attemptedAt,
    lastSuccessAt: value.succeededAt,
    attempts: value.attempts,
    rateLimit: value.rateLimit,
  };
}
