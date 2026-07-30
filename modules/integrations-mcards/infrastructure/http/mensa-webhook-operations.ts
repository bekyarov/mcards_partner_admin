import { z } from 'zod';
import { safeWebhookSchema } from '../../domain/distribution-dtos';
import { registerProviderWriteOperation } from './operation-registry';

const environments = ['uat', 'production'] as const;
const eventTypes = [
  'location',
  'transaction',
  'claimed_offer',
  'payment.hold',
  'payment.capture',
  'payment.release_hold',
  'payment.hold_and_capture',
  'payment.get_balance',
] as const;

const webhookRequestSchema = z.object({
  webhook_url: z.url(),
  webhook_name: z.string().min(1).max(120),
  originator_identifier: z.string().min(1).max(160),
  status: z.enum(['active', 'inactive']),
  webhook_event_type: z.enum(eventTypes),
  basic_auth_username: z.string().min(1).max(160),
  basic_auth_secret: z.string().min(1).max(1_000),
  hmac_secret: z.string().min(1).max(1_000),
}).strict();

export const mensaWebhookOperations = {
  create: registerProviderWriteOperation({
    key: 'webhooks.post.api.webhook.webhooks',
    family: 'webhooks',
    method: 'POST',
    pathTemplate: '/api/webhook/webhooks',
    capability: 'webhooks.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: webhookRequestSchema,
    responseSchema: safeWebhookSchema,
  }),
  update: registerProviderWriteOperation({
    key: 'webhooks.put.api.webhook.webhooks.webhook.uuid',
    family: 'webhooks',
    method: 'PUT',
    pathTemplate: '/api/webhook/webhooks/{webhook_uuid}',
    capability: 'webhooks.write',
    environments,
    requestEncoding: 'json',
    successStatuses: [200],
    requestSchema: webhookRequestSchema,
    responseSchema: safeWebhookSchema,
  }),
  remove: registerProviderWriteOperation({
    key: 'webhooks.delete.api.webhook.webhooks.webhook.uuid',
    family: 'webhooks',
    method: 'DELETE',
    pathTemplate: '/api/webhook/webhooks/{webhook_uuid}',
    capability: 'webhooks.write',
    environments,
    requestEncoding: 'none',
    successStatuses: [200],
    requestSchema: z.object({}).strict(),
    responseSchema: safeWebhookSchema,
  }),
} as const;

export const contractedWebhookEventTypes = eventTypes;
