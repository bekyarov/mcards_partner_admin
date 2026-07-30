import type {
  ProviderConnection,
  ProviderOperation,
  ProviderWriteOperation,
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

export type ProviderWriteInput<TRequest> = {
  connection: ProviderConnection;
  correlationId: string;
  pathParameters?: Readonly<Record<string, string>>;
  request: TRequest;
};

export interface ProviderWritePort {
  readonly family: ProviderOperation<unknown>['family'];
  write<TRequest, TResponse>(
    operation: ProviderWriteOperation<TRequest, TResponse>,
    input: ProviderWriteInput<TRequest>
  ): Promise<ProviderResponse<TResponse>>;
}
