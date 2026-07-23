import type { Database } from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { assertCardholderBelongsToMappedPrograms } from '../domain/lyra-dtos';
import type { ProviderRequestEvidence } from '../domain/provider-adapter';
import { lyraHierarchyOperations } from '../infrastructure/http/lyra-operations';
import { createMCardsProviderPorts } from '../infrastructure/http/provider-ports';
import { resolveMappedProviderContext } from './connection-resolution';

function first(
  resources: ReadonlyMap<string, readonly string[]>,
  type: string
) {
  const value = resources.get(type)?.[0];
  if (!value) throw new Error(`mapped_${type}_required`);
  return value;
}

function evidence(value: ProviderRequestEvidence) {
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

function window(input: { from?: string; to?: string }) {
  const to = input.to ? new Date(input.to) : new Date();
  const from = input.from
    ? new Date(input.from)
    : new Date(to.valueOf() - 30 * 24 * 60 * 60 * 1000);
  if (
    Number.isNaN(from.valueOf()) ||
    Number.isNaN(to.valueOf()) ||
    to < from ||
    to.valueOf() - from.valueOf() > 93 * 24 * 60 * 60 * 1000
  ) {
    throw new Error('invalid_provider_query');
  }
  return { from: from.toISOString(), to: to.toISOString() };
}

export async function loadMappedProviderInsights(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    section: 'dashboard' | 'program' | 'cardholder' | 'catalogs';
    programId?: string;
    cardholderId?: string;
    featureId?: string;
    from?: string;
    to?: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.analytics.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: lyraHierarchyOperations.distributorDashboard.key,
        requiredResources: ['distributor', 'distributor_card'],
      });
      const distributorId = first(mapped.resources, 'distributor');
      const programIds = mapped.resources.get('distributor_card') ?? [];
      const marketerId = mapped.resources.get('marketer')?.[0] ?? null;
      const port = createMCardsProviderPorts().distributors;
      const range = window(input);
      if (input.section === 'dashboard') {
        const query = {
          distributor_uuid: distributorId,
          from: range.from,
          to: range.to,
          page: 1,
          per_page: 100,
        };
        const [
          distributed,
          recent,
          stats,
          topLocations,
          nestedDistributed,
          nestedRecent,
          nestedStats,
        ] = await Promise.all([
          port.read(lyraHierarchyOperations.dashboardDistributed, {
            connection: mapped.connection,
            correlationId: input.requestId,
            query,
          }),
          port.read(lyraHierarchyOperations.dashboardRecentActivity, {
            connection: mapped.connection,
            correlationId: input.requestId,
            query,
          }),
          port.read(lyraHierarchyOperations.dashboardStats, {
            connection: mapped.connection,
            correlationId: input.requestId,
            query,
          }),
          port.read(lyraHierarchyOperations.dashboardTopLocations, {
            connection: mapped.connection,
            correlationId: input.requestId,
            query,
          }),
          port.read(lyraHierarchyOperations.distributorDashboardDistributed, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { distributor_uuid: distributorId },
            query: { from: range.from, to: range.to },
          }),
          port.read(lyraHierarchyOperations.distributorDashboardRecentActivity, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { distributor_uuid: distributorId },
            query: { page: 1, per_page: 100 },
          }),
          port.read(lyraHierarchyOperations.distributorDashboard, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { distributor_uuid: distributorId },
            query: { from: range.from, to: range.to },
          }),
        ]);
        return {
          source: 'mCards' as const,
          interpretation: 'provider_source_facts_not_local_metric_contracts',
          section: input.section,
          scope: { distributorId, range },
          facts: {
            distributed: distributed.data,
            recent: recent.data,
            stats: stats.data,
            topLocations: topLocations.data,
            nestedDistributed: nestedDistributed.data,
            nestedRecent: nestedRecent.data,
            nestedStats: nestedStats.data,
          },
          evidence: [
            distributed,
            recent,
            stats,
            topLocations,
            nestedDistributed,
            nestedRecent,
            nestedStats,
          ].map(({ evidence: value }) => evidence(value)),
        };
      }
      if (input.section === 'program') {
        const programId = input.programId?.toLowerCase();
        if (
          !programId ||
          !programIds.some((value) => value.toLowerCase() === programId)
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const pathParameters = { distributor_card_uuid: programId };
        const query = { from: range.from, to: range.to, page: 1, per_page: 100 };
        const [
          features,
          campaigns,
          growth,
          overview,
          revenue,
          spend,
          styling,
        ] = await Promise.all([
          port.read(lyraHierarchyOperations.programFeatures, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
            query,
          }),
          port.read(lyraHierarchyOperations.programCampaignStats, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
            query,
          }),
          port.read(lyraHierarchyOperations.programCardholderGrowth, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
            query,
          }),
          port.read(lyraHierarchyOperations.programOverview, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
            query,
          }),
          port.read(lyraHierarchyOperations.programRevenueTrend, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
            query,
          }),
          port.read(lyraHierarchyOperations.programSpendCategories, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
            query,
          }),
          port.read(lyraHierarchyOperations.programStyling, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
          }),
        ]);
        return {
          source: 'mCards' as const,
          interpretation: 'provider_source_facts_not_local_metric_contracts',
          section: input.section,
          scope: { distributorId, programId, range },
          facts: {
            features: features.data,
            campaigns: campaigns.data,
            growth: growth.data,
            overview: overview.data,
            revenue: revenue.data,
            spend: spend.data,
            styling: styling.data,
          },
          evidence: [
            features,
            campaigns,
            growth,
            overview,
            revenue,
            spend,
            styling,
          ].map(({ evidence: value }) => evidence(value)),
        };
      }
      if (input.section === 'cardholder') {
        if (!input.cardholderId) {
          throw new Error('invalid_provider_query');
        }
        const cardholderId = input.cardholderId.toLowerCase();
        const detail = await port.read(lyraHierarchyOperations.cardholder, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { cardholder_uuid: cardholderId },
        });
        if (detail.data.cardholder_uuid.toLowerCase() !== cardholderId) {
          throw new Error('provider_child_mapping_mismatch');
        }
        assertCardholderBelongsToMappedPrograms(detail.data, programIds);
        const pathParameters = { cardholder_uuid: cardholderId };
        const query = { from: range.from, to: range.to };
        const [overview, spend, trend] = await Promise.all([
          port.read(lyraHierarchyOperations.cardholderOverview, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
            query,
          }),
          port.read(lyraHierarchyOperations.cardholderSpendCategories, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
            query,
          }),
          port.read(lyraHierarchyOperations.cardholderSpendingTrend, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters,
            query,
          }),
        ]);
        return {
          source: 'mCards' as const,
          interpretation: 'provider_source_facts_not_local_metric_contracts',
          section: input.section,
          scope: { distributorId, cardholderId, range },
          facts: {
            overview: overview.data,
            spend: spend.data,
            trend: trend.data,
          },
          evidence: [detail, overview, spend, trend].map(
            ({ evidence: value }) => evidence(value)
          ),
        };
      }
      const [distributors, features, marketers, overview] = await Promise.all([
        port.read(lyraHierarchyOperations.distributors, {
          connection: mapped.connection,
          correlationId: input.requestId,
          query: { page: 1, per_page: 100 },
        }),
        port.read(lyraHierarchyOperations.features, {
          connection: mapped.connection,
          correlationId: input.requestId,
          query: { page: 1, per_page: 100 },
        }),
        port.read(lyraHierarchyOperations.marketers, {
          connection: mapped.connection,
          correlationId: input.requestId,
          query: { page: 1, per_page: 100 },
        }),
        port.read(lyraHierarchyOperations.libraryOverview, {
          connection: mapped.connection,
          correlationId: input.requestId,
        }),
      ]);
      const scopedDistributor = distributors.data.distributors.find(
        (value) =>
          value.distributor_uuid.toLowerCase() === distributorId.toLowerCase()
      );
      if (!scopedDistributor) {
        throw new Error('provider_distributor_mapping_mismatch');
      }
      const scopedMarketer = marketerId
        ? marketers.data.marketers.find(
            (value) =>
              value.marketer_uuid.toLowerCase() === marketerId.toLowerCase()
          )
        : null;
      if (marketerId && !scopedMarketer) {
        throw new Error('provider_marketer_mapping_mismatch');
      }
      let selectedFeature = null;
      if (input.featureId) {
        const featureId = input.featureId.toLowerCase();
        if (
          !features.data.features.some(
            (value) => value.feature_uuid.toLowerCase() === featureId
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        selectedFeature = await port.read(lyraHierarchyOperations.feature, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { feature_uuid: featureId },
        });
        if (
          selectedFeature.data.feature.feature_uuid.toLowerCase() !== featureId
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
      }
      return {
        source: 'mCards' as const,
        interpretation: 'provider_source_facts_not_local_metric_contracts',
        section: input.section,
        scope: { distributorId, marketerId },
        facts: {
          distributor: scopedDistributor,
          marketer: scopedMarketer,
          features: features.data,
          selectedFeature: selectedFeature?.data ?? null,
          libraryOverview: overview.data,
        },
        evidence: [distributors, features, marketers, overview]
          .map(({ evidence: value }) => evidence(value))
          .concat(
            selectedFeature ? [evidence(selectedFeature.evidence)] : []
          ),
      };
    }
  );
}
