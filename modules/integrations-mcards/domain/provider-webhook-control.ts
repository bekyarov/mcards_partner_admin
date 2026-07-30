import { z } from 'zod';
import { ProviderCommandInvariantError } from './provider-command';

export const providerWebhookActions = ['create', 'update', 'delete'] as const;
export type ProviderWebhookAction = (typeof providerWebhookActions)[number];

export const providerWebhookStatuses = [
  'draft',
  'active',
  'inactive',
  'deleted',
  'ambiguous',
] as const;
export type ProviderWebhookStatus = (typeof providerWebhookStatuses)[number];

const secretReferenceSchema = z
  .string()
  .trim()
  .max(240)
  .regex(
    /^(env:MCARDS_WEBHOOK_[A-Z0-9_]+|secret:\/\/[A-Za-z0-9._~:/-]+)$/,
    'A server-side webhook secret reference is required'
  );

const webhookUrlSchema = z.url().superRefine((value, context) => {
  const url = new URL(value);
  const hostname = url.hostname.toLowerCase();
  if (
    url.protocol !== 'https:'
    || url.username
    || url.password
    || hostname === 'localhost'
    || hostname.endsWith('.local')
    || hostname === '127.0.0.1'
    || hostname === '::1'
    || /^10\./.test(hostname)
    || /^192\.168\./.test(hostname)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  ) {
    context.addIssue({
      code: 'custom',
      message: 'Webhook URLs must use public HTTPS without embedded credentials',
    });
  }
});

export const providerWebhookDesiredStateSchema = z
  .object({
    webhookUrl: webhookUrlSchema,
    webhookName: z.string().trim().min(1).max(120),
    originatorIdentifier: z.string().trim().min(1).max(160),
    status: z.enum(['active', 'inactive']),
    eventType: z.string().trim().min(1).max(120),
    basicAuthUsername: z.string().trim().min(1).max(160),
    basicAuthSecretReference: secretReferenceSchema,
    hmacSecretReference: secretReferenceSchema,
  })
  .strict();

export type ProviderWebhookDesiredState = z.infer<
  typeof providerWebhookDesiredStateSchema
>;

export function parseProviderWebhookDesiredState(value: unknown) {
  const parsed = providerWebhookDesiredStateSchema.safeParse(value);
  if (!parsed.success) {
    throw new ProviderCommandInvariantError(
      'Webhook desired state is invalid',
      'provider_webhook_desired_state_invalid'
    );
  }
  if (
    parsed.data.basicAuthSecretReference
    === parsed.data.hmacSecretReference
  ) {
    throw new ProviderCommandInvariantError(
      'Basic Auth and HMAC must use separate secret references',
      'provider_webhook_secret_reference_invalid'
    );
  }
  return parsed.data;
}
