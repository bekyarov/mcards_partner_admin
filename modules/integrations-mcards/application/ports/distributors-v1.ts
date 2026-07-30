import type {
  ProviderReadPort,
  ProviderWritePort,
} from './provider-read-port';
export interface DistributorsV1Port
  extends ProviderReadPort, ProviderWritePort {
  readonly family: 'distributors';
}
