import { z } from 'zod';
import {
  cardTransactionListSchema,
  cardsDistributorCardSchema,
  cardsIssuedCardSchema,
  cardsPaymentAccountSchema,
  cardsTransactionSchema,
  issuedCardListSchema,
  linkedBankTransactionListSchema,
  paymentAccountListSchema,
  paymentAccountSchema,
  paymentAccountTransactionListSchema,
  paymentApiAccountListSchema,
  paymentGatewaySchema,
} from '../../domain/cards-payment-dtos';
import { registerProviderOperation } from './operation-registry';
import { baselineProviderOperations } from './baseline-operations';

const environments = ['uat', 'production'] as const;
const cards = <T>(input: {
  key: string;
  pathTemplate: string;
  responseSchema: z.ZodType<T>;
}) =>
  registerProviderOperation({
    ...input,
    family: 'cards',
    method: 'GET',
    capability: 'cards.read',
    environments,
  });
const payment = <T>(input: {
  key: string;
  pathTemplate: string;
  responseSchema: z.ZodType<T>;
}) =>
  registerProviderOperation({
    ...input,
    family: 'payment',
    method: 'GET',
    capability: 'payment.read',
    environments,
  });

export const cardsPaymentOperations = {
  issuedCard: cards({
    key: 'cards.get.api.cards.v1.cardholder.cards.cardholder.card.uuid',
    pathTemplate: '/api/cards/v1/cardholder_cards/{cardholder_card_uuid}',
    responseSchema: z.object({ cardholder_card: cardsIssuedCardSchema }),
  }),
  program: cards({
    key: 'cards.get.api.cards.v1.distributor.cards.distributor.card.uuid',
    pathTemplate: '/api/cards/v1/distributor_cards/{distributor_card_uuid}',
    responseSchema: cardsDistributorCardSchema,
  }),
  issuedCards: cards({
    key: 'cards.get.api.cards.v1.distributor.cards.distributor.card.uuid.cardholder.cards',
    pathTemplate:
      '/api/cards/v1/distributor_cards/{distributor_card_uuid}/cardholder_cards',
    responseSchema: issuedCardListSchema,
  }),
  cardPaymentAccounts: cards({
    key: 'cards.get.api.cards.v1.cardholder.cards.cardholder.card.uuid.payment.accounts',
    pathTemplate:
      '/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts',
    responseSchema: paymentAccountListSchema,
  }),
  cardPaymentAccount: cards({
    key: 'cards.get.api.cards.v1.cardholder.cards.cardholder.card.uuid.payment.accounts.payment.account.uuid',
    pathTemplate:
      '/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts/{payment_account_uuid}',
    responseSchema: z.object({ payment_account: cardsPaymentAccountSchema }),
  }),
  cardTransactions: cards({
    key: 'cards.get.api.cards.v1.cardholder.cards.cardholder.card.uuid.transactions',
    pathTemplate:
      '/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/transactions',
    responseSchema: cardTransactionListSchema,
  }),
  cardTransaction: cards({
    key: 'cards.get.api.cards.v1.cardholder.cards.cardholder.card.uuid.transactions.cardholder.card.transaction.uuid',
    pathTemplate:
      '/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/transactions/{cardholder_card_transaction_uuid}',
    responseSchema: cardsTransactionSchema,
  }),
  paymentAccountTransactions: cards({
    key: 'cards.get.api.cards.v1.cardholder.cards.cardholder.card.uuid.payment.accounts.payment.account.uuid.transactions',
    pathTemplate:
      '/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts/{payment_account_uuid}/transactions',
    responseSchema: paymentAccountTransactionListSchema,
  }),
  linkedBankTransactions: cards({
    key: 'cards.get.api.cards.v1.cardholder.cards.cardholder.card.uuid.payment.accounts.payment.account.uuid.transactions.linked.bank.account.transactions',
    pathTemplate:
      '/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts/{payment_account_uuid}/transactions/linked_bank_account_transactions',
    responseSchema: linkedBankTransactionListSchema,
  }),
  paymentAccounts: payment({
    key: 'payment.get.api.payments.payment.accounts',
    pathTemplate: '/api/payments/payment_accounts',
    responseSchema: paymentApiAccountListSchema,
  }),
  paymentAccount: payment({
    key: 'payment.get.api.payments.payment.accounts.payment.account.uuid',
    pathTemplate: '/api/payments/payment_accounts/{payment_account_uuid}',
    responseSchema: z.object({ payment_account: paymentAccountSchema }),
  }),
  paymentGateways: baselineProviderOperations.paymentGateways,
  paymentGateway: payment({
    key: 'payment.get.api.payments.payment.gateways.payment.gateway.uuid',
    pathTemplate: '/api/payments/payment_gateways/{payment_gateway_uuid}',
    responseSchema: z.object({ payment_gateway: paymentGatewaySchema }),
  }),
} as const;
