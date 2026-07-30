import type {
  ProviderReadPort,
  ProviderWritePort,
} from './provider-read-port';
export interface AdminV1Port extends ProviderReadPort, ProviderWritePort {
  readonly family: 'admin';
}
