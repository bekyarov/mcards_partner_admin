import type {
  ProviderReadPort,
  ProviderWritePort,
} from './provider-read-port';
export interface MarketerV1Port extends ProviderReadPort, ProviderWritePort {
  readonly family: 'marketer';
}
