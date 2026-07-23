import { z } from 'zod';
import {
  providerCardholderListSchema,
} from '../../domain/lyra-dtos';
import {
  cardsDistributorCardSchema,
  cardsPaginationSchema,
  paymentGatewayListSchema,
} from '../../domain/cards-payment-dtos';
import { currencySchema } from '../../domain/activity-dtos';
import { providerPaginationSchema } from '../../domain/lyra-dtos';
import {
  adminReferenceSchema,
  marketerDistributorSchema,
  supportedWebhookEventsSchema,
} from '../../domain/distribution-dtos';
import { registerProviderOperation } from './operation-registry';

const allEnvironments = ['uat', 'production'] as const;

export const baselineProviderOperations = {
  distributorsCardholders: registerProviderOperation({
    key: 'distributors.get.api.distributors.v1.cardholders',
    family: 'distributors',
    method: 'GET',
    pathTemplate: '/api/distributors/v1/cardholders',
    capability: 'distributors.read',
    environments: allEnvironments,
    responseSchema: providerCardholderListSchema,
  }),
  cardsDistributorCards: registerProviderOperation({
    key: 'cards.get.api.cards.v1.distributor.cards',
    family: 'cards',
    method: 'GET',
    pathTemplate: '/api/cards/v1/distributor_cards',
    capability: 'cards.read',
    environments: allEnvironments,
    responseSchema: z.object({
      distributor_cards: z.array(cardsDistributorCardSchema),
      pagination: cardsPaginationSchema,
    }),
  }),
  currencies: registerProviderOperation({
    key: 'currency.get.api.currency.currencies',
    family: 'currency',
    method: 'GET',
    pathTemplate: '/api/currency/currencies',
    capability: 'currency.read',
    environments: allEnvironments,
    responseSchema: z.object({
      currencies: z.array(currencySchema),
      pagination: providerPaginationSchema,
    }),
  }),
  paymentGateways: registerProviderOperation({
    key: 'payment.get.api.payments.payment.gateways',
    family: 'payment',
    method: 'GET',
    pathTemplate: '/api/payments/payment_gateways',
    capability: 'payment.read',
    environments: allEnvironments,
    responseSchema: paymentGatewayListSchema,
  }),
  supportedWebhookEvents: registerProviderOperation({
    key: 'webhooks.get.api.webhook.supported.event.types',
    family: 'webhooks',
    method: 'GET',
    pathTemplate: '/api/webhook/supported_event_types',
    capability: 'webhooks.read',
    environments: allEnvironments,
    responseSchema: supportedWebhookEventsSchema,
  }),
  adminDistributors: registerProviderOperation({
    key: 'admin.get.api.admin.api.v1.distributors',
    family: 'admin',
    method: 'GET',
    pathTemplate: '/api/admin_api/v1/distributors',
    capability: 'admin.read',
    environments: allEnvironments,
    responseSchema: z.object({
      distributors: z.array(adminReferenceSchema),
      pagination: cardsPaginationSchema,
    }),
  }),
  marketerDistributors: registerProviderOperation({
    key: 'marketer.get.api.marketer.api.v1.distributors',
    family: 'marketer',
    method: 'GET',
    pathTemplate: '/api/marketer_api/v1/distributors',
    capability: 'marketer.read',
    environments: allEnvironments,
    responseSchema: z.object({
      distributors: z.array(marketerDistributorSchema),
      pagination: cardsPaginationSchema,
    }),
  }),
} as const;
