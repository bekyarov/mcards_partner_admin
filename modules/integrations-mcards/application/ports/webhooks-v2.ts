import type { ProviderReadPort, ProviderWritePort } from './provider-read-port';
export interface WebhooksV2Port extends ProviderReadPort, ProviderWritePort {
  readonly family: 'webhooks';
}
