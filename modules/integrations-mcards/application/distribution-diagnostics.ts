import {
  and,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { organizationRelationships } from '@/modules/organizations/infrastructure/db/schema';
import type {
  ProviderConnection,
  ProviderRequestEvidence,
  ProviderResponse,
} from '../domain/provider-adapter';
import {
  agencyMarketerMappings,
  externalConnections,
  externalMappings,
  mCardsMappingSets,
} from '../infrastructure/db/schema';
import { distributionOperations } from '../infrastructure/http/distribution-operations';
import { createMCardsProviderPorts } from '../infrastructure/http/provider-ports';
import type { MCardsProviderPorts } from '../infrastructure/http/provider-ports';

function safeEvidence(value: ProviderRequestEvidence) {
  return {
    operationKey: value.operationKey,
    connectionId: value.connectionId,
    correlationId: value.correlationId,
    providerRequestId: value.providerRequestId,
    lastAttemptAt: value.attemptedAt,
    lastSuccessAt: value.succeededAt,
    attempts: value.attempts,
  };
}

function page(page = 1, perPage = 40) {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(perPage) ||
    perPage < 1 ||
    perPage > 100
  ) {
    throw new Error('invalid_provider_query');
  }
  return { page, perPage };
}

async function readCompleteProviderCollection<
  Item,
  Data extends { pagination: { total_count: number } },
>(
  readPage: (providerPage: number) => Promise<ProviderResponse<Data>>,
  selectItems: (data: Data) => readonly Item[]
) {
  const items: Item[] = [];
  const evidence: ReturnType<typeof safeEvidence>[] = [];
  let providerPage = 1;
  for (;;) {
    const response = await readPage(providerPage);
    items.push(...selectItems(response.data));
    evidence.push(safeEvidence(response.evidence));
    if (items.length >= response.data.pagination.total_count) break;
    providerPage += 1;
    if (providerPage > 100) throw new Error('provider_pagination_limit');
  }
  return { items, evidence };
}

export async function loadAgencyDistributionDiagnostics(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    requestId: string;
    page?: number;
    perPage?: number;
    featureId?: string;
    syndicationId?: string;
    assignmentId?: string;
  },
  dependencies: { ports?: MCardsProviderPorts } = {}
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const [mapping] = await transaction
        .select({
          id: agencyMarketerMappings.id,
          version: agencyMarketerMappings.version,
          marketerExternalId: agencyMarketerMappings.marketerExternalId,
          connectionId: externalConnections.id,
          environment: externalConnections.environment,
          apiBaseUrl: externalConnections.apiBaseUrl,
          credentialReference: externalConnections.credentialReference,
          capabilities: externalConnections.capabilities,
        })
        .from(agencyMarketerMappings)
        .innerJoin(
          externalConnections,
          eq(externalConnections.id, agencyMarketerMappings.connectionId)
        )
        .where(
          and(
            eq(
              agencyMarketerMappings.partnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(agencyMarketerMappings.status, 'active'),
            eq(externalConnections.status, 'active')
          )
        )
        .limit(1);
      if (!mapping) throw new Error('agency_marketer_mapping_required');
      const connection: ProviderConnection = {
        id: mapping.connectionId,
        environment: mapping.environment,
        apiBaseUrl: mapping.apiBaseUrl,
        credentialReference: mapping.credentialReference,
        capabilities: mapping.capabilities,
      };
      const governed = await transaction
        .select({ distributorOrganizationId: organizationRelationships.childOrganizationId })
        .from(organizationRelationships)
        .where(
          and(
            eq(organizationRelationships.type, 'governs'),
            eq(
              organizationRelationships.parentOrganizationId,
              input.partnerOrganizationId
            ),
            eq(organizationRelationships.status, 'active'),
            lte(
              organizationRelationships.validFrom,
              sql`current_timestamp`
            ),
            or(
              isNull(organizationRelationships.validUntil),
              gt(
                organizationRelationships.validUntil,
                sql`current_timestamp`
              )
            )
          )
        );
      const organizationIds = governed.map(
        ({ distributorOrganizationId }) => distributorOrganizationId
      );
      const resourceRows = organizationIds.length
        ? await transaction
            .select({
              distributorOrganizationId:
                mCardsMappingSets.distributorOrganizationId,
              mappingSetId: mCardsMappingSets.id,
              resourceType: externalMappings.resourceType,
              externalId: externalMappings.externalId,
            })
            .from(mCardsMappingSets)
            .innerJoin(
              externalMappings,
              eq(externalMappings.mappingSetId, mCardsMappingSets.id)
            )
            .where(
              and(
                inArray(
                  mCardsMappingSets.distributorOrganizationId,
                  organizationIds
                ),
                eq(mCardsMappingSets.connectionId, mapping.connectionId),
                eq(mCardsMappingSets.status, 'active')
              )
            )
        : [];
      const distributorIds = new Set(
        resourceRows
          .filter(({ resourceType }) => resourceType === 'distributor')
          .map(({ externalId }) => externalId.toLowerCase())
      );
      const programIds = new Set(
        resourceRows
          .filter(({ resourceType }) => resourceType === 'distributor_card')
          .map(({ externalId }) => externalId.toLowerCase())
      );
      const { page: pageNumber, perPage } = page(input.page, input.perPage);
      const port =
        (dependencies.ports ?? createMCardsProviderPorts()).marketer;
      const [marketers, distributors, cards, completeFeatures] = await Promise.all([
        readCompleteProviderCollection(
          (providerPage) => port.read(distributionOperations.marketers, {
            connection,
            correlationId: `${input.requestId}:marketers:${providerPage}`,
            query: { page: providerPage, per_page: 100 },
          }),
          (data) => data.marketers
        ),
        readCompleteProviderCollection(
          (providerPage) => port.read(distributionOperations.marketerDistributors, {
            connection,
            correlationId: `${input.requestId}:distributors:${providerPage}`,
            query: { page: providerPage, per_page: 100 },
          }),
          (data) => data.distributors
        ),
        readCompleteProviderCollection(
          (providerPage) => port.read(distributionOperations.marketerCards, {
            connection,
            correlationId: `${input.requestId}:cards:${providerPage}`,
            query: { page: providerPage, per_page: 100 },
          }),
          (data) => data.distributor_cards
        ),
        readCompleteProviderCollection(
          (providerPage) => port.read(distributionOperations.marketerFeatures, {
            connection,
            correlationId: `${input.requestId}:features:${providerPage}`,
            query: { page: providerPage, per_page: 100 },
          }),
          (data) => data.features
        ),
      ]);
      const marketerId = mapping.marketerExternalId.toLowerCase();
      const marketer = marketers.items.find(
        (item) => item.marketer_uuid.toLowerCase() === marketerId
      );
      if (!marketer) throw new Error('agency_marketer_mapping_mismatch');
      const scopedDistributors = distributors.items.filter(
        (item) =>
          item.marketer_uuid.toLowerCase() === marketerId &&
          distributorIds.has(item.distributor_uuid.toLowerCase())
      );
      const scopedCards = cards.items.filter(
        (item) =>
          distributorIds.has(item.distributor_uuid.toLowerCase()) &&
          programIds.has(item.distributor_card_uuid.toLowerCase())
      );
      if (
        scopedDistributors.length !== distributorIds.size ||
        scopedCards.length !== programIds.size
      ) {
        throw new Error('provider_distribution_chain_mismatch');
      }
      let selectedFeature = null;
      if (input.featureId) {
        const featureId = input.featureId.toLowerCase();
        if (
          !completeFeatures.items.some(
            (feature) => feature.feature_uuid.toLowerCase() === featureId
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const [detail, syndications] = await Promise.all([
          port.read(distributionOperations.marketerFeature, {
            connection,
            correlationId: input.requestId,
            pathParameters: { feature_uuid: featureId },
          }),
          readCompleteProviderCollection(
            (providerPage) => port.read(distributionOperations.marketerSyndications, {
              connection,
              correlationId: `${input.requestId}:syndications:${providerPage}`,
              pathParameters: { feature_uuid: featureId },
              query: { page: providerPage, per_page: 100 },
            }),
            (data) => data.syndications
          ),
        ]);
        if (detail.data.feature_uuid.toLowerCase() !== featureId) {
          throw new Error('provider_child_mapping_mismatch');
        }
        let selectedSyndication = null;
        if (input.syndicationId) {
          const syndicationId = input.syndicationId.toLowerCase();
          if (
            !syndications.items.some(
              (item) => item.syndication_uuid.toLowerCase() === syndicationId
            )
          ) {
            throw new Error('provider_child_mapping_mismatch');
          }
          const assignments = await readCompleteProviderCollection(
            (providerPage) => port.read(distributionOperations.marketerAssignments, {
              connection,
              correlationId: `${input.requestId}:assignments:${providerPage}`,
              pathParameters: {
                feature_uuid: featureId,
                syndication_uuid: syndicationId,
              },
              query: { page: providerPage, per_page: 100 },
            }),
            (data) => data.assignments
          );
          const scopedAssignments = assignments.items.filter(
            (item) => distributorIds.has(item.distributor_uuid.toLowerCase())
          );
          let selectedAssignment = null;
          if (input.assignmentId) {
            const assignmentId = input.assignmentId.toLowerCase();
            const assignment = scopedAssignments.find(
              (item) => item.assignment_uuid.toLowerCase() === assignmentId
            );
            if (!assignment) throw new Error('provider_child_mapping_mismatch');
            const [assignmentCards, summary] = await Promise.all([
              port.read(distributionOperations.assignmentCards, {
                connection,
                correlationId: input.requestId,
                pathParameters: {
                  feature_uuid: featureId,
                  syndication_uuid: syndicationId,
                  assignment_uuid: assignmentId,
                },
              }),
              port.read(distributionOperations.assignmentSummary, {
                connection,
                correlationId: input.requestId,
                pathParameters: {
                  feature_uuid: featureId,
                  syndication_uuid: syndicationId,
                  assignment_uuid: assignmentId,
                },
              }),
            ]);
            if (
              summary.data.assignment_uuid.toLowerCase() !== assignmentId ||
              !distributorIds.has(summary.data.distributor_uuid.toLowerCase()) ||
              assignmentCards.data.cards.some(
                (item) =>
                  !programIds.has(item.distributor_card_uuid.toLowerCase())
              )
            ) {
              throw new Error('provider_child_mapping_mismatch');
            }
            selectedAssignment = {
              ...summary.data,
              cards: assignmentCards.data.cards,
              evidence: [
                safeEvidence(assignmentCards.evidence),
                safeEvidence(summary.evidence),
              ],
            };
          }
          selectedSyndication = {
            id: syndicationId,
            assignments: scopedAssignments,
            selectedAssignment,
            evidence: assignments.evidence,
          };
        }
        selectedFeature = {
          feature: detail.data,
          syndications: syndications.items,
          selectedSyndication,
          evidence: [
            safeEvidence(detail.evidence),
            ...syndications.evidence,
          ],
        };
      }
      return {
        source: 'mCards' as const,
        scope: 'approved_agency_marketer_mapping' as const,
        mapping: {
          id: mapping.id,
          version: mapping.version,
          connectionId: mapping.connectionId,
          marketerId,
        },
        marketer: {
          id: marketerId,
          name: marketer.name ?? null,
          status: marketer.status ?? null,
        },
        distributors: scopedDistributors,
        programs: scopedCards,
        governedMappings: organizationIds.map((organizationId) => {
          const rows = resourceRows.filter(
            ({ distributorOrganizationId }) =>
              distributorOrganizationId === organizationId
          );
          return {
            distributorOrganizationId: organizationId,
            mappingSetId: rows[0]?.mappingSetId ?? null,
            providerDistributorId:
              rows.find(({ resourceType }) => resourceType === 'distributor')
                ?.externalId ?? null,
            providerCardIds: rows
              .filter(
                ({ resourceType }) => resourceType === 'distributor_card'
              )
              .map(({ externalId }) => externalId),
          };
        }),
        features: completeFeatures.items.slice(
          (pageNumber - 1) * perPage,
          pageNumber * perPage
        ),
        selectedFeature,
        coverage: {
          page: pageNumber,
          perPage,
          complete: true,
          providerTotal: completeFeatures.items.length,
          explanation:
            'All provider pages were exhausted before mapped Marketer, Distributor, card, feature, syndication, or assignment absence was evaluated.',
        },
        evidence: [
          ...marketers.evidence,
          ...distributors.evidence,
          ...cards.evidence,
          ...completeFeatures.evidence,
        ],
      };
    }
  );
}

export async function loadPlatformProviderTopology(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    requestId: string;
    page?: number;
    perPage?: number;
    featureId?: string;
    webhookId?: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const [row] = await transaction
        .select()
        .from(externalConnections)
        .where(
          and(
            eq(externalConnections.id, input.connectionId),
            eq(externalConnections.status, 'active')
          )
        )
        .limit(1);
      if (!row) throw new Error('connection_unavailable');
      const connection: ProviderConnection = {
        id: row.id,
        environment: row.environment,
        apiBaseUrl: row.apiBaseUrl,
        credentialReference: row.credentialReference,
        capabilities: row.capabilities,
      };
      const { page: pageNumber, perPage } = page(input.page, input.perPage);
      const ports = createMCardsProviderPorts();
      const [features, distributors, cards, marketers, webhooks, eventTypes] =
        await Promise.all([
          ports.admin.read(distributionOperations.adminFeatures, {
            connection,
            correlationId: input.requestId,
            query: { page: pageNumber, per_page: perPage },
          }),
          ports.admin.read(distributionOperations.adminDistributors, {
            connection,
            correlationId: input.requestId,
            query: { page: pageNumber, per_page: perPage },
          }),
          ports.admin.read(distributionOperations.adminCards, {
            connection,
            correlationId: input.requestId,
            query: { page: pageNumber, per_page: perPage },
          }),
          ports.admin.read(distributionOperations.adminMarketers, {
            connection,
            correlationId: input.requestId,
            query: { page: pageNumber, per_page: perPage },
          }),
          ports.webhooks.read(distributionOperations.webhooks, {
            connection,
            correlationId: input.requestId,
            query: { page: pageNumber, per_page: perPage },
          }),
          ports.webhooks.read(distributionOperations.supportedWebhookEvents, {
            connection,
            correlationId: input.requestId,
          }),
        ]);
      let selectedFeature = null;
      if (input.featureId) {
        const featureId = input.featureId.toLowerCase();
        if (
          !features.data.features.some(
            (item) => item.feature_uuid.toLowerCase() === featureId
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const [detail, images, syndications] = await Promise.all([
          ports.admin.read(distributionOperations.adminFeature, {
            connection,
            correlationId: input.requestId,
            pathParameters: { feature_uuid: featureId },
          }),
          ports.admin.read(distributionOperations.adminBannerImages, {
            connection,
            correlationId: input.requestId,
            pathParameters: { feature_uuid: featureId },
          }),
          ports.admin.read(distributionOperations.adminSyndications, {
            connection,
            correlationId: input.requestId,
            pathParameters: { feature_uuid: featureId },
          }),
        ]);
        if (detail.data.feature_uuid.toLowerCase() !== featureId) {
          throw new Error('provider_child_mapping_mismatch');
        }
        selectedFeature = {
          feature: detail.data,
          bannerImages: images.data.banner_images,
          syndications: syndications.data.syndications,
          evidence: [
            safeEvidence(detail.evidence),
            safeEvidence(images.evidence),
            safeEvidence(syndications.evidence),
          ],
        };
      }
      let selectedWebhook = null;
      if (input.webhookId) {
        const webhookId = input.webhookId.toLowerCase();
        if (
          !webhooks.data.webhooks.some(
            (item) => item.webhook_uuid.toLowerCase() === webhookId
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const detail = await ports.webhooks.read(
          distributionOperations.webhook,
          {
            connection,
            correlationId: input.requestId,
            pathParameters: { webhook_uuid: webhookId },
          }
        );
        selectedWebhook = {
          ...detail.data.webhook,
          evidence: safeEvidence(detail.evidence),
        };
      }
      return {
        source: 'mCards' as const,
        scope: 'platform_provider_topology' as const,
        connection: {
          id: row.id,
          environment: row.environment,
          healthStatus: row.healthStatus,
        },
        features: features.data.features,
        distributors: distributors.data.distributors,
        programs: cards.data.distributor_cards,
        marketers: marketers.data.marketers,
        selectedFeature,
        webhooks: {
          desiredStateOnly: true,
          signedDeliveryVerified: false,
          items: webhooks.data.webhooks,
          supportedEventTypes: eventTypes.data.supported_event_types,
          selected: selectedWebhook,
        },
        coverage: {
          page: pageNumber,
          perPage,
          complete: false,
          explanation: 'Topology lists are bounded provider pages.',
        },
        evidence: [
          safeEvidence(features.evidence),
          safeEvidence(distributors.evidence),
          safeEvidence(cards.evidence),
          safeEvidence(marketers.evidence),
          safeEvidence(webhooks.evidence),
          safeEvidence(eventTypes.evidence),
        ],
      };
    }
  );
}
