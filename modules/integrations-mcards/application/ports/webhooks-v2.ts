import type { ProviderReadPort } from './provider-read-port';
export interface WebhooksV2Port extends ProviderReadPort {
  readonly family: 'webhooks';
}
