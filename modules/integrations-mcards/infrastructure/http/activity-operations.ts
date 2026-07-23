import { z } from 'zod';
import {
  activityLocationSchema,
  activityPage,
  activityTerminalSchema,
  activityTransactionSchema,
  campaignSchema,
  currencyBalanceSchema,
  currencyProviderSchema,
  currencyRestrictionSchema,
  currencySchema,
  currencyTransactionSchema,
  roundUpConfigurationSchema,
  roundUpEventSchema,
  roundUpSettingSchema,
  safeOpaqueRecordSchema,
} from '../../domain/activity-dtos';
import {
  providerCardholderListSchema,
  providerDistributorCardListSchema,
  providerPaginationSchema,
} from '../../domain/lyra-dtos';
import { baselineProviderOperations } from './baseline-operations';
import { registerProviderOperation } from './operation-registry';

const environments = ['uat', 'production'] as const;
const distributors = <T>(input: {
  key: string;
  pathTemplate: string;
  responseSchema: z.ZodType<T>;
}) =>
  registerProviderOperation({
    ...input,
    family: 'distributors',
    method: 'GET',
    capability: 'distributors.read',
    environments,
  });
const currency = <T>(input: {
  key: string;
  pathTemplate: string;
  responseSchema: z.ZodType<T>;
}) =>
  registerProviderOperation({
    ...input,
    family: 'currency',
    method: 'GET',
    capability: 'currency.read',
    environments,
  });
const opaqueArray = z.array(safeOpaqueRecordSchema);

export const activityOperations = {
  cardholderLocations: distributors({
    key: 'distributors.get.api.distributors.v1.cardholders.cardholder.uuid.locations',
    pathTemplate:
      '/api/distributors/v1/cardholders/{cardholder_uuid}/locations',
    responseSchema: activityPage('locations', activityLocationSchema),
  }),
  cardholderTransactions: distributors({
    key: 'distributors.get.api.distributors.v1.cardholders.cardholder.uuid.transactions',
    pathTemplate:
      '/api/distributors/v1/cardholders/{cardholder_uuid}/transactions',
    responseSchema: activityPage('transactions', activityTransactionSchema),
  }),
  transactionsSummary: distributors({
    key: 'distributors.get.api.distributors.v1.dashboard.transactions.summary',
    pathTemplate: '/api/distributors/v1/dashboard/transactions_summary',
    responseSchema: z.object({
      summary: z.object({
        total_amount: z.number().finite(),
        currency: z.string(),
        transaction_count: z.number().int().min(0),
        distinct_cardholder_count: z.number().int().min(0),
      }),
      window: z.object({
        from: z.string().nullable().optional(),
        to: z.string().nullable().optional(),
      }),
    }),
  }),
  campaigns: distributors({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.card.campaigns',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns',
    responseSchema: activityPage('card_campaigns', campaignSchema),
  }),
  campaign: distributors({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.card.campaigns.card.campaign.uuid',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns/{card_campaign_uuid}',
    responseSchema: z.object({ card_campaign: campaignSchema }),
  }),
  campaignItems: distributors({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.card.campaigns.card.campaign.uuid.campaign.items',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns/{card_campaign_uuid}/campaign_items',
    responseSchema: z
      .object({ campaign_items: opaqueArray })
      .passthrough(),
  }),
  campaignRestrictions: distributors({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.card.campaigns.card.campaign.uuid.location.restrictions',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns/{card_campaign_uuid}/location_restrictions',
    responseSchema: z
      .object({ location_restrictions: opaqueArray })
      .passthrough(),
  }),
  locations: distributors({
    key: 'distributors.get.api.distributors.v1.locations',
    pathTemplate: '/api/distributors/v1/locations',
    responseSchema: activityPage('locations', activityLocationSchema),
  }),
  location: distributors({
    key: 'distributors.get.api.distributors.v1.locations.location.uuid',
    pathTemplate: '/api/distributors/v1/locations/{location_uuid}',
    responseSchema: z.object({ location: activityLocationSchema }),
  }),
  locationCardholders: distributors({
    key: 'distributors.get.api.distributors.v1.locations.location.uuid.cardholders',
    pathTemplate:
      '/api/distributors/v1/locations/{location_uuid}/cardholders',
    responseSchema: providerCardholderListSchema,
  }),
  locationOverview: distributors({
    key: 'distributors.get.api.distributors.v1.locations.location.uuid.stats.overview',
    pathTemplate:
      '/api/distributors/v1/locations/{location_uuid}/stats/overview',
    responseSchema: z
      .object({
        total_volume: z.number().finite().optional(),
        total_transactions: z.number().int().min(0).optional(),
        total_cardholders: z.number().int().min(0).optional(),
        avg_transaction_amount: z.number().finite().optional(),
        visit_frequency: z.number().finite().optional(),
        last_transaction_at: z.string().nullable().optional(),
      })
      .passthrough(),
  }),
  locationCategories: distributors({
    key: 'distributors.get.api.distributors.v1.locations.location.uuid.stats.top.categories',
    pathTemplate:
      '/api/distributors/v1/locations/{location_uuid}/stats/top_categories',
    responseSchema: z.object({ top_categories: opaqueArray }),
  }),
  locationTerminals: distributors({
    key: 'distributors.get.api.distributors.v1.locations.location.uuid.terminals',
    pathTemplate: '/api/distributors/v1/locations/{location_uuid}/terminals',
    responseSchema: activityPage('terminals', activityTerminalSchema),
  }),
  locationTransactions: distributors({
    key: 'distributors.get.api.distributors.v1.locations.location.uuid.transactions',
    pathTemplate:
      '/api/distributors/v1/locations/{location_uuid}/transactions',
    responseSchema: activityPage('transactions', activityTransactionSchema),
  }),
  merchantCategories: distributors({
    key: 'distributors.get.api.distributors.v1.merchant.categories',
    pathTemplate: '/api/distributors/v1/merchant_categories',
    responseSchema: z.object({
      categories: z.array(
        z.object({
          category: z.string(),
          mccs: z.array(z.string()),
        })
      ),
      pagination: providerPaginationSchema,
    }),
  }),
  terminals: distributors({
    key: 'distributors.get.api.distributors.v1.terminals',
    pathTemplate: '/api/distributors/v1/terminals',
    responseSchema: activityPage('terminals', activityTerminalSchema),
  }),
  terminal: distributors({
    key: 'distributors.get.api.distributors.v1.terminals.terminal.uuid',
    pathTemplate: '/api/distributors/v1/terminals/{terminal_uuid}',
    responseSchema: z.object({ terminal: activityTerminalSchema }),
  }),
  transactions: distributors({
    key: 'distributors.get.api.distributors.v1.transactions',
    pathTemplate: '/api/distributors/v1/transactions',
    responseSchema: activityPage('transactions', activityTransactionSchema),
  }),
  transaction: distributors({
    key: 'distributors.get.api.distributors.v1.transactions.transaction.uuid',
    pathTemplate: '/api/distributors/v1/transactions/{transaction_uuid}',
    responseSchema: z.object({ transaction: activityTransactionSchema }),
  }),
  transactionRoundUps: distributors({
    key: 'distributors.get.api.distributors.v1.transactions.transaction.uuid.round.up.events',
    pathTemplate:
      '/api/distributors/v1/transactions/{transaction_uuid}/round_up_events',
    responseSchema: z.object({ round_up_events: z.array(roundUpEventSchema) }),
  }),
  roundUpConfigurations: distributors({
    key: 'distributors.get.api.distributors.v1.cardholders.cardholder.uuid.cards.card.uuid.round.up.configurations',
    pathTemplate:
      '/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/round_up_configurations',
    responseSchema: z.object({
      round_up_configurations: z.array(roundUpConfigurationSchema),
    }),
  }),
  roundUpConfiguration: distributors({
    key: 'distributors.get.api.distributors.v1.cardholders.cardholder.uuid.cards.card.uuid.round.up.configurations.uuid',
    pathTemplate:
      '/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/round_up_configurations/{uuid}',
    responseSchema: z.object({
      round_up_configuration: roundUpConfigurationSchema,
    }),
  }),
  roundUpSettings: distributors({
    key: 'distributors.get.api.distributors.v1.distributor.cards.distributor.card.uuid.round.up.settings',
    pathTemplate:
      '/api/distributors/v1/distributor_cards/{distributor_card_uuid}/round_up_settings',
    responseSchema: z.object({ round_up_setting: roundUpSettingSchema }),
  }),
  currencies: baselineProviderOperations.currencies,
  currency: currency({
    key: 'currency.get.api.currency.currencies.currency.uuid',
    pathTemplate: '/api/currency/currencies/{currency_uuid}',
    responseSchema: currencySchema,
  }),
  currencyCards: currency({
    key: 'currency.get.api.currency.currencies.currency.uuid.distributor.cards',
    pathTemplate:
      '/api/currency/currencies/{currency_uuid}/distributor_cards',
    responseSchema: providerDistributorCardListSchema,
  }),
  currencyRestrictions: currency({
    key: 'currency.get.api.currency.currencies.currency.uuid.location.restrictions',
    pathTemplate:
      '/api/currency/currencies/{currency_uuid}/location_restrictions',
    responseSchema: activityPage(
      'location_restrictions',
      currencyRestrictionSchema
    ),
  }),
  currencyProviders: currency({
    key: 'currency.get.api.currency.currency.providers',
    pathTemplate: '/api/currency/currency_providers',
    responseSchema: activityPage(
      'currency_providers',
      currencyProviderSchema
    ),
  }),
  currencyProvider: currency({
    key: 'currency.get.api.currency.currency.providers.currency.provider.uuid',
    pathTemplate:
      '/api/currency/currency_providers/{currency_provider_uuid}',
    responseSchema: z.object({ currency_provider: currencyProviderSchema }),
  }),
  balances: currency({
    key: 'currency.get.api.currency.cardholder.cards.cardholder.card.uuid.balances',
    pathTemplate:
      '/api/currency/cardholder_cards/{cardholder_card_uuid}/balances',
    responseSchema: activityPage('balances', currencyBalanceSchema),
  }),
  balance: currency({
    key: 'currency.get.api.currency.cardholder.cards.cardholder.card.uuid.balances.currency.uuid',
    pathTemplate:
      '/api/currency/cardholder_cards/{cardholder_card_uuid}/balances/{currency_uuid}',
    responseSchema: currencyBalanceSchema,
  }),
  currencyTransactions: currency({
    key: 'currency.get.api.currency.cardholder.cards.cardholder.card.uuid.transactions',
    pathTemplate:
      '/api/currency/cardholder_cards/{cardholder_card_uuid}/transactions',
    responseSchema: activityPage('transactions', currencyTransactionSchema),
  }),
  currencyIssuedCards: currency({
    key: 'currency.get.api.currency.distributor.cards.distributor.card.uuid.cardholder.cards',
    pathTemplate:
      '/api/currency/distributor_cards/{distributor_card_uuid}/cardholder_cards',
    responseSchema: z.object({
      cardholder_cards: z.array(
        z.object({ cardholder_card_uuid: z.string().uuid() }).passthrough()
      ),
      pagination: providerPaginationSchema,
    }),
  }),
} as const;
