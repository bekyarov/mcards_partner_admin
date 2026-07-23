import { z } from 'zod';

export const cardsPaginationSchema = z.object({
  count: z.number().int().min(0),
  page: z.number().int().min(1),
  per_page: z.number().int().min(1).max(100),
  total_count: z.number().int().min(0),
});

export const cardsDistributorCardSchema = z.object({
  distributor_card_uuid: z.string().uuid(),
  distributor_card_title: z.string(),
  distributor_card_image_url: z.string().url().nullable().optional(),
});

export const cardsIssuedCardSchema = z.object({
  cardholder_card_uuid: z.string().uuid(),
  distributor_card_uuid: z.string().uuid(),
  title: z.string().optional(),
  card_image_url: z.string().url().nullable().optional(),
  created_at: z.string().datetime({ offset: true }).optional(),
  locked: z.boolean().optional(),
});

export const cardsPaymentAccountSchema = z
  .object({
    payment_account_uuid: z.string().uuid(),
    payment_account_type: z.enum([
      'mcards_payment_currency',
      'partner_payment_currency',
      'payment_gateway',
    ]),
    mcards_currency: z.record(z.string(), z.unknown()).optional(),
    partner_currency: z.record(z.string(), z.unknown()).optional(),
    payment_gateway: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

export const cardsTransactionSchema = z
  .object({
    cardholder_card_transaction_uuid: z.string().uuid(),
    transaction_title: z.string().nullable().optional(),
    transaction_icon_url: z.string().url().nullable().optional(),
    total_amount: z.number().finite(),
    created_at: z.string().datetime({ offset: true }),
    updated_at: z.string().datetime({ offset: true }),
  })
  .passthrough();

export const cardsPaymentAccountTransactionSchema = z
  .object({
    payment_account_transaction_uuid: z.string().uuid(),
    payment_account_uuid: z.string().uuid().nullable().optional(),
    amount: z.number().finite(),
    created_at: z.string().datetime({ offset: true }),
    updated_at: z.string().datetime({ offset: true }),
    cardholder_card_transaction_uuid: z.string().uuid().nullable().optional(),
  })
  .passthrough();

export const linkedBankTransactionSchema = z
  .object({
    transaction_id: z.string().min(1).max(180),
    amount: z.number().finite(),
    currency: z.string().length(3).nullable().optional(),
    date: z.string().date(),
    authorized_date: z.string().date().nullable().optional(),
    name: z.string().nullable().optional(),
    merchant_name: z.string().nullable().optional(),
    pending: z.boolean(),
    transaction_type: z.string().nullable().optional(),
  })
  .passthrough();

export const issuedCardListSchema = z.object({
  cardholder_cards: z.array(cardsIssuedCardSchema),
  pagination: cardsPaginationSchema,
});
export const paymentAccountListSchema = z.object({
  payment_accounts: z.array(cardsPaymentAccountSchema),
  pagination: cardsPaginationSchema,
});
export const cardTransactionListSchema = z.object({
  cardholder_card_transactions: z.array(cardsTransactionSchema),
  pagination: cardsPaginationSchema,
});
export const paymentAccountTransactionListSchema = z.object({
  payment_account_transactions: z.array(cardsPaymentAccountTransactionSchema),
  pagination: cardsPaginationSchema,
});
export const linkedBankTransactionListSchema = z.object({
  linked_bank_account_transactions: z.array(linkedBankTransactionSchema),
  pagination: cardsPaginationSchema,
});

export const paymentGatewaySchema = z
  .object({
    payment_gateway_uuid: z.string().uuid(),
    payment_gateway_name: z.string(),
    payment_gateway_category: z.string().nullable().optional(),
    payment_gateway_status: z.enum(['active', 'inactive']),
    payment_gateway_onboarding_url: z.string().url().nullable().optional(),
    payment_gateway_icon: z.string().url().nullable().optional(),
    payment_gateway_syndicated_distributor_cards: z.array(
      cardsDistributorCardSchema
    ),
  })
  .passthrough();

const paymentCardRef = z
  .object({
    cardholder_card_uuid: z.string().uuid(),
    cardholder_card_status: z.string().optional(),
    distributor_card: cardsDistributorCardSchema.nullable().optional(),
  })
  .passthrough();

export const paymentAccountSchema = z
  .object({
    payment_account_uuid: z.string().uuid(),
    payment_account_title: z.string(),
    payment_account_subtitle: z.string().optional(),
    payment_account_status: z.string(),
    payment_account_icon: z.string().url().nullable().optional(),
    cardholder: z
      .object({
        cardholder_uuid: z.string().uuid(),
        first_name: z.string().optional(),
        last_name: z.string().optional(),
        email: z.string().email().optional(),
      })
      .nullable()
      .optional(),
    created_via_cardholder_card: paymentCardRef.nullable().optional(),
    available_on_cardholder_cards: z.array(paymentCardRef).optional(),
  })
  .passthrough();

export const paymentApiPaginationSchema = cardsPaginationSchema;
export const paymentGatewayListSchema = z.object({
  payment_gateways: z.array(paymentGatewaySchema),
  pagination: paymentApiPaginationSchema,
});
export const paymentApiAccountListSchema = z.object({
  payment_accounts: z.array(paymentAccountSchema),
  pagination: paymentApiPaginationSchema,
});
