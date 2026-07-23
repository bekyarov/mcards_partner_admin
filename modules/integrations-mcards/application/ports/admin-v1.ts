import type { ProviderReadPort } from './provider-read-port';
export interface AdminV1Port extends ProviderReadPort {
  readonly family: 'admin';
}
