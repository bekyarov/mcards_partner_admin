import { z } from 'zod';
import { providerCardholderSchema } from '../../domain/lyra-dtos';
import { registerProviderWriteOperation } from './operation-registry';

const environments = ['uat', 'production'] as const;

export const cardholderProfilePatchSchema = z
  .object({
    first_name: z.string().trim().min(1).max(100).optional(),
    last_name: z.string().trim().min(1).max(100).optional(),
    email: z.email().max(254).optional(),
    address_line_1: z.string().trim().min(1).max(200).optional(),
    address_line_2: z.string().trim().max(200).optional(),
    city: z.string().trim().min(1).max(100).optional(),
    state: z.string().trim().min(1).max(100).optional(),
    postcode: z.string().trim().min(1).max(32).optional(),
    country: z.string().trim().min(2).max(100).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one profile field is required',
  })
  .refine((value) => {
    const addressFields = [
      'address_line_1',
      'address_line_2',
      'city',
      'state',
      'postcode',
      'country',
    ] as const;
    const hasAddress = addressFields.some((field) => field in value);
    return (
      !hasAddress
      || (['address_line_1', 'city', 'state', 'postcode', 'country'] as const).every(
        (field) => typeof value[field] === 'string'
      )
    );
  }, {
    message: 'Any address update requires the complete address block',
  });

const cardStatusResponseSchema = z
  .object({
    uuid: z.uuid(),
    status: z.string(),
    disabled: z.boolean(),
  })
  .passthrough();

export const mensaOperationalOperations = {
  patchCardholderProfile: registerProviderWriteOperation({
    key: 'distributors.patch.api.distributors.v1.cardholders.cardholder.uuid',
    family: 'distributors',
    method: 'PATCH',
    pathTemplate: '/api/distributors/v1/cardholders/{cardholder_uuid}',
    capability: 'distributors.cardholders.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: z.object({
      cardholder: cardholderProfilePatchSchema,
    }).strict(),
    responseSchema: providerCardholderSchema,
  }),
  disableCard: registerProviderWriteOperation({
    key: 'distributors.put.api.distributors.v1.cardholders.cardholder.uuid.cards.card.uuid.disable',
    family: 'distributors',
    method: 'PUT',
    pathTemplate:
      '/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/disable',
    capability: 'distributors.cardholders.write',
    environments,
    requestEncoding: 'none',
    successStatuses: [200],
    requestSchema: z.object({}).strict(),
    responseSchema: cardStatusResponseSchema,
  }),
  enableCard: registerProviderWriteOperation({
    key: 'distributors.put.api.distributors.v1.cardholders.cardholder.uuid.cards.card.uuid.enable',
    family: 'distributors',
    method: 'PUT',
    pathTemplate:
      '/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/enable',
    capability: 'distributors.cardholders.write',
    environments,
    requestEncoding: 'none',
    successStatuses: [200],
    requestSchema: z.object({}).strict(),
    responseSchema: cardStatusResponseSchema,
  }),
} as const;
