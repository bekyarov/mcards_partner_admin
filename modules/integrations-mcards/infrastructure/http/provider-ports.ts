import type {
  AdminV1Port,
} from '../../application/ports/admin-v1';
import type { CardsV1Port } from '../../application/ports/cards-v1';
import type { CurrencyV2Port } from '../../application/ports/currency-v2';
import type { DistributorsV1Port } from '../../application/ports/distributors-v1';
import type { MarketerV1Port } from '../../application/ports/marketer-v1';
import type { PaymentV2Port } from '../../application/ports/payment-v2';
import type {
  ProviderReadInput,
  ProviderReadPort,
  ProviderWriteInput,
  ProviderWritePort,
} from '../../application/ports/provider-read-port';
import type { WebhooksV2Port } from '../../application/ports/webhooks-v2';
import type {
  MCardsApiFamily,
  ProviderOperation,
} from '../../domain/provider-adapter';
import {
  executeProviderRead,
  executeProviderWrite,
} from './provider-client';
import type { ProviderWriteOperation } from '../../domain/provider-adapter';

function createPort<F extends MCardsApiFamily>(
  family: F
): ProviderReadPort & ProviderWritePort & {
  readonly family: F;
} {
  return {
    family,
    async read<T>(operation: ProviderOperation<T>, input: ProviderReadInput) {
      if (operation.family !== family) throw new Error('adapter_family_mismatch');
      return executeProviderRead({
        context: {
          connection: input.connection,
          correlationId: input.correlationId,
        },
        operation,
        pathParameters: input.pathParameters,
        query: input.query,
      });
    },
    async write<TRequest, TResponse>(
      operation: ProviderWriteOperation<TRequest, TResponse>,
      input: ProviderWriteInput<TRequest>
    ) {
      if (operation.family !== family) throw new Error('adapter_family_mismatch');
      return executeProviderWrite({
        context: {
          connection: input.connection,
          correlationId: input.correlationId,
        },
        operation,
        pathParameters: input.pathParameters,
        request: input.request,
      });
    },
  };
}

export type MCardsProviderPorts = {
  distributors: DistributorsV1Port;
  cards: CardsV1Port;
  currency: CurrencyV2Port;
  payment: PaymentV2Port;
  webhooks: WebhooksV2Port;
  admin: AdminV1Port;
  marketer: MarketerV1Port;
};

export function createMCardsProviderPorts(): MCardsProviderPorts {
  return {
    distributors: createPort('distributors'),
    cards: createPort('cards'),
    currency: createPort('currency'),
    payment: createPort('payment'),
    webhooks: createPort('webhooks'),
    admin: createPort('admin'),
    marketer: createPort('marketer'),
  };
}
