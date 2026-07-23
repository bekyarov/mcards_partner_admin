import type { ProviderReadPort } from './provider-read-port';
export interface CardsV1Port extends ProviderReadPort {
  readonly family: 'cards';
}
