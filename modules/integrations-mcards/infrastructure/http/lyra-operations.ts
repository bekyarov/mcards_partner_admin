import {
  providerCardholderSchema,
  providerDashboardFactSchema,
  providerDistributorCardListSchema,
  providerDistributorCardSchema,
  providerDistributorSchema,
  providerMarketerSummarySchema,
  providerFeatureReferenceSchema,
  providerFlexiblePaginationSchema,
  providerSourceFactSchema,
} from '../../domain/lyra-dtos';
import { z } from 'zod';
import { registerProviderOperation } from './operation-registry';

const environments = ['uat', 'production'] as const;

export const lyraHierarchyOperations = {
  distributorCards: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributor.cards',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/distributor_cards',
    capability: 'distributors.read',
    environments,
    responseSchema: providerDistributorCardListSchema,
  }),
  distributor: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributors.distributor.uuid',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/distributors/{distributor_uuid}',
    capability: 'distributors.read',
    environments,
    responseSchema: providerDistributorSchema,
  }),
  marketer: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.marketers.marketer.uuid',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/marketers/{marketer_uuid}',
    capability: 'distributors.read',
    environments,
    responseSchema: providerMarketerSummarySchema.passthrough(),
  }),
  distributorCard: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}',
    capability: 'distributors.read',
    environments,
    responseSchema: providerDistributorCardSchema,
  }),
  cardholder: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.cardholders.cardholder.uuid',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/cardholders/{cardholder_uuid}',
    capability: 'distributors.read',
    environments,
    responseSchema: providerCardholderSchema,
  }),
  distributorDashboard: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributors.distributor.uuid.dashboard.stats',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributors/{distributor_uuid}/dashboard/stats',
    capability: 'distributors.read',
    environments,
    responseSchema: providerDashboardFactSchema,
  }),
  cardholderOverview: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.cardholders.cardholder.uuid.stats.overview',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/cardholders/{cardholder_uuid}/stats/overview',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({ overview: providerSourceFactSchema }),
  }),
  cardholderSpendCategories: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.cardholders.cardholder.uuid.stats.spend.categories',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/cardholders/{cardholder_uuid}/stats/spend_categories',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      spend_categories: z.array(providerSourceFactSchema),
    }),
  }),
  cardholderSpendingTrend: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.cardholders.cardholder.uuid.stats.spending.trend',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/cardholders/{cardholder_uuid}/stats/spending_trend',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      spending_trend: z.array(providerSourceFactSchema),
    }),
  }),
  dashboardDistributed: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.dashboard.distributed',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/dashboard/distributed',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({ distributed: providerSourceFactSchema }),
  }),
  dashboardRecentActivity: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.dashboard.recent.activity',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/dashboard/recent_activity',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      recent_activity: z.array(providerSourceFactSchema),
      pagination: providerFlexiblePaginationSchema,
    }),
  }),
  dashboardStats: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.dashboard.stats',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/dashboard/stats',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({ dashboard_stats: providerSourceFactSchema }),
  }),
  dashboardTopLocations: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.dashboard.top.locations',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/dashboard/top_locations',
    capability: 'distributors.read',
    environments,
    responseSchema: providerSourceFactSchema,
  }),
  distributorDashboardDistributed: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributors.distributor.uuid.dashboard.distributed',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributors/{distributor_uuid}/dashboard/distributed',
    capability: 'distributors.read',
    environments,
    responseSchema: providerSourceFactSchema,
  }),
  distributorDashboardRecentActivity: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributors.distributor.uuid.dashboard.recent.activity',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributors/{distributor_uuid}/dashboard/recent_activity',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      recent_activity: z.array(providerSourceFactSchema),
      pagination: providerFlexiblePaginationSchema,
    }),
  }),
  programFeatures: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.features',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      card_features: z.array(providerSourceFactSchema),
      pagination: providerFlexiblePaginationSchema,
    }),
  }),
  programCampaignStats: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.stats.campaigns',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/campaigns',
    capability: 'distributors.read',
    environments,
    responseSchema: providerSourceFactSchema,
  }),
  programCardholderGrowth: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.stats.cardholder.growth',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/cardholder_growth',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      cardholder_growth: z.array(providerSourceFactSchema),
    }),
  }),
  programOverview: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.stats.overview',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/overview',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({ overview: providerSourceFactSchema }),
  }),
  programRevenueTrend: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.stats.revenue.trend',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/revenue_trend',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      revenue_trend: z.array(providerSourceFactSchema),
    }),
  }),
  programSpendCategories: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.stats.spend.categories',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/spend_categories',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      spend_categories: z.array(providerSourceFactSchema),
    }),
  }),
  programStyling: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.styling',
    family: 'distributors',
    method: 'GET',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({ styling: providerSourceFactSchema }),
  }),
  distributors: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.distributors',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/distributors',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      distributors: z.array(providerDistributorSchema),
      pagination: providerFlexiblePaginationSchema,
    }),
  }),
  features: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.features',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/features',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      features: z.array(providerFeatureReferenceSchema),
      pagination: providerFlexiblePaginationSchema,
    }),
  }),
  feature: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.features.feature.uuid',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/features/{feature_uuid}',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({ feature: providerFeatureReferenceSchema }),
  }),
  marketers: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.marketers',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/marketers',
    capability: 'distributors.read',
    environments,
    responseSchema: z.object({
      marketers: z.array(providerMarketerSummarySchema),
      pagination: providerFlexiblePaginationSchema,
    }),
  }),
  libraryOverview: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.stats.overview',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/stats/overview',
    capability: 'distributors.read',
    environments,
    responseSchema: providerSourceFactSchema,
  }),
} as const;
