import type { ProviderReadPort } from './provider-read-port';
export interface DistributorsV1Port extends ProviderReadPort {
  readonly family: 'distributors';
}
