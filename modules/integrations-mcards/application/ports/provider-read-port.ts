import type {
  ProviderConnection,
  ProviderOperation,
  ProviderResponse,
} from '../../domain/provider-adapter';

export type ProviderReadInput = {
  connection: ProviderConnection;
  correlationId: string;
  pathParameters?: Readonly<Record<string, string>>;
  query?: Readonly<Record<string, string | number | boolean | null | undefined>>;
};

export interface ProviderReadPort {
  readonly family: ProviderOperation<unknown>['family'];
  read<T>(
    operation: ProviderOperation<T>,
    input: ProviderReadInput
  ): Promise<ProviderResponse<T>>;
}
