import type { ProviderReadPort } from './provider-read-port';
export interface PaymentV2Port extends ProviderReadPort {
  readonly family: 'payment';
}
