import type { ProviderReadPort } from './provider-read-port';
export interface CurrencyV2Port extends ProviderReadPort {
  readonly family: 'currency';
}
