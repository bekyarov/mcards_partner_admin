import type { Database, DatabaseTransaction } from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { normalizeDecimalString } from '../domain/provider-normalization';
import { baselineProviderOperations } from '../infrastructure/http/baseline-operations';
import { cardsPaymentOperations } from '../infrastructure/http/cards-payment-operations';
import { createMCardsProviderPorts } from '../infrastructure/http/provider-ports';
import { resolveMappedProviderContext } from './connection-resolution';
import { observeProviderResourceLink } from './provider-resource-links';

type Mapped = Awaited<ReturnType<typeof resolveMappedProviderContext>>;

function mappedPrograms(mapped: Mapped) {
  const values = mapped.resources.get('distributor_card') ?? [];
  if (!values.length) throw new Error('mapped_distributor_card_required');
  return values.map((value) => value.toLowerCase());
}

function safeEvidence(value: {
  operationKey: string;
  connectionId: string;
  correlationId: string;
  providerRequestId: string | null;
  attemptedAt: string;
  succeededAt: string | null;
  attempts: number;
}) {
  return {
    operationKey: value.operationKey,
    connectionId: value.connectionId,
    correlationId: value.correlationId,
    providerRequestId: value.providerRequestId,
    lastAttemptAt: value.attemptedAt,
    lastSuccessAt: value.succeededAt,
    attempts: value.attempts,
  };
}

function boundedPage(page = 1, perPage = 20) {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(perPage) ||
    perPage < 1 ||
    perPage > 100
  ) {
    throw new Error('invalid_provider_query');
  }
  return { page, perPage };
}

async function validateIssuedCard(
  transaction: DatabaseTransaction,
  mapped: Mapped,
  input: {
    userId: string;
    distributorOrganizationId: string;
    issuedCardId: string;
    requestId: string;
  }
) {
  const result = await createMCardsProviderPorts().cards.read(
    cardsPaymentOperations.issuedCard,
    {
      connection: mapped.connection,
      correlationId: input.requestId,
      pathParameters: { cardholder_card_uuid: input.issuedCardId },
    }
  );
  const card = result.data.cardholder_card;
  if (
    card.cardholder_card_uuid.toLowerCase() !==
      input.issuedCardId.toLowerCase() ||
    !mappedPrograms(mapped).includes(card.distributor_card_uuid.toLowerCase())
  ) {
    throw new Error('provider_child_mapping_mismatch');
  }
  await observeProviderResourceLink(transaction, {
    userId: input.userId,
    distributorOrganizationId: input.distributorOrganizationId,
    connectionId: mapped.connection.id,
    mappingSetId: mapped.mappingSetId,
    namespace: 'cards.cardholder_card',
    externalId: card.cardholder_card_uuid.toLowerCase(),
    parentNamespace: 'cards.distributor_card',
    parentExternalId: card.distributor_card_uuid.toLowerCase(),
  });
  return { card, evidence: result.evidence };
}

export async function loadMappedCardsPaymentOverview(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    page?: number;
    perPage?: number;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.cardholders.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const { page, perPage } = boundedPage(input.page, input.perPage);
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: cardsPaymentOperations.issuedCards.key,
        requiredResources: ['distributor_card'],
      });
      const programs = mappedPrograms(mapped);
      if (programs.length > 20) throw new Error('mapped_program_limit_exceeded');
      const ports = createMCardsProviderPorts();
      const [programList, paymentAccounts, gateways] = await Promise.all([
        ports.cards.read(baselineProviderOperations.cardsDistributorCards, {
          connection: mapped.connection,
          correlationId: input.requestId,
          query: { page: 1, per_page: 100 },
        }),
        mapped.connection.capabilities.includes('payment.read') ||
        mapped.connection.capabilities.includes('*')
          ? ports.payment.read(cardsPaymentOperations.paymentAccounts, {
              connection: mapped.connection,
              correlationId: input.requestId,
              query: { page, per_page: perPage },
            })
          : Promise.resolve(null),
        mapped.connection.capabilities.includes('payment.read') ||
        mapped.connection.capabilities.includes('*')
          ? ports.payment.read(cardsPaymentOperations.paymentGateways, {
              connection: mapped.connection,
              correlationId: input.requestId,
              query: { page: 1, per_page: 100 },
            })
          : Promise.resolve(null),
      ]);
      const returnedPrograms = new Set(
        programList.data.distributor_cards.map((card) =>
          card.distributor_card_uuid.toLowerCase()
        )
      );
      if (programs.some((program) => !returnedPrograms.has(program))) {
        throw new Error('provider_program_mapping_mismatch');
      }
      const programDetails = await Promise.all(
        programs.map(async (programId) => {
          const [program, issued] = await Promise.all([
            ports.cards.read(cardsPaymentOperations.program, {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: { distributor_card_uuid: programId },
            }),
            ports.cards.read(cardsPaymentOperations.issuedCards, {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: { distributor_card_uuid: programId },
              query: { page, per_page: perPage },
            }),
          ]);
          if (
            program.data.distributor_card_uuid.toLowerCase() !== programId ||
            issued.data.cardholder_cards.some(
              (card) => card.distributor_card_uuid.toLowerCase() !== programId
            )
          ) {
            throw new Error('provider_child_mapping_mismatch');
          }
          await Promise.all(
            issued.data.cardholder_cards.map((card) =>
              observeProviderResourceLink(transaction, {
                userId: input.userId,
                distributorOrganizationId: input.distributorOrganizationId,
                connectionId: mapped.connection.id,
                mappingSetId: mapped.mappingSetId,
                namespace: 'cards.cardholder_card',
                externalId: card.cardholder_card_uuid.toLowerCase(),
                parentNamespace: 'cards.distributor_card',
                parentExternalId: programId,
              })
            )
          );
          return {
            id: programId,
            title: program.data.distributor_card_title,
            imageUrl:
              program.data.distributor_card_image_url ??
              programList.data.distributor_cards.find(
                (card) =>
                  card.distributor_card_uuid.toLowerCase() === programId
              )?.distributor_card_image_url ??
              null,
            issuedCards: issued.data.cardholder_cards.map((card) => ({
              id: card.cardholder_card_uuid.toLowerCase(),
              title: card.title ?? null,
              status: card.locked === true ? 'locked' : 'available',
              createdAt: card.created_at
                ? new Date(card.created_at).toISOString()
                : null,
            })),
            pagination: issued.data.pagination,
            evidence: [safeEvidence(program.evidence), safeEvidence(issued.evidence)],
          };
        })
      );

      const mappedGatewayIds = new Set(
        (mapped.resources.get('gateway') ?? []).map((id) => id.toLowerCase())
      );
      const scopedGateways =
        gateways?.data.payment_gateways.filter((gateway) =>
          mappedGatewayIds.has(gateway.payment_gateway_uuid.toLowerCase())
        ) ?? [];
      if (scopedGateways.length !== mappedGatewayIds.size) {
        throw new Error('provider_gateway_mapping_mismatch');
      }
      const gatewayDetails = await Promise.all(
        scopedGateways.map(async (gateway) => {
          if (
            !gateway.payment_gateway_syndicated_distributor_cards.some((card) =>
              programs.includes(card.distributor_card_uuid.toLowerCase())
            )
          ) {
            throw new Error('provider_child_mapping_mismatch');
          }
          await observeProviderResourceLink(transaction, {
            userId: input.userId,
            distributorOrganizationId: input.distributorOrganizationId,
            connectionId: mapped.connection.id,
            mappingSetId: mapped.mappingSetId,
            namespace: 'payment.gateway',
            externalId: gateway.payment_gateway_uuid.toLowerCase(),
          });
          const detail = await ports.payment.read(
            cardsPaymentOperations.paymentGateway,
            {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: {
                payment_gateway_uuid: gateway.payment_gateway_uuid,
              },
            }
          );
          if (
            detail.data.payment_gateway.payment_gateway_uuid.toLowerCase() !==
            gateway.payment_gateway_uuid.toLowerCase()
          ) {
            throw new Error('provider_child_mapping_mismatch');
          }
          return {
            id: gateway.payment_gateway_uuid.toLowerCase(),
            name: gateway.payment_gateway_name,
            category: gateway.payment_gateway_category ?? null,
            status: gateway.payment_gateway_status,
            evidence: safeEvidence(detail.evidence),
          };
        })
      );

      const scopedPaymentAccounts =
        paymentAccounts?.data.payment_accounts.filter((account) => {
          const refs = [
            account.created_via_cardholder_card,
            ...(account.available_on_cardholder_cards ?? []),
          ].filter(Boolean);
          return refs.some((ref) =>
            ref?.distributor_card
              ? programs.includes(
                  ref.distributor_card.distributor_card_uuid.toLowerCase()
                )
              : false
          );
        }) ?? [];
      await Promise.all(
        scopedPaymentAccounts.map((account) =>
          observeProviderResourceLink(transaction, {
            userId: input.userId,
            distributorOrganizationId: input.distributorOrganizationId,
            connectionId: mapped.connection.id,
            mappingSetId: mapped.mappingSetId,
            namespace: 'payment.account',
            externalId: account.payment_account_uuid.toLowerCase(),
          })
        )
      );
      return {
        source: 'mCards' as const,
        scope: 'mapped_distributor' as const,
        programs: programDetails,
        payment: {
          available: paymentAccounts !== null,
          accounts: scopedPaymentAccounts.map((account) => ({
            id: account.payment_account_uuid.toLowerCase(),
            title: account.payment_account_title,
            subtitle: account.payment_account_subtitle ?? null,
            status: account.payment_account_status,
          })),
          gateways: gatewayDetails,
        },
        coverage: {
          page,
          perPage,
          complete: false,
          explanation:
            'Issued cards and payment accounts are bounded provider pages; totals are source-reported.',
        },
        evidence: [
          safeEvidence(programList.evidence),
          ...(paymentAccounts ? [safeEvidence(paymentAccounts.evidence)] : []),
          ...(gateways ? [safeEvidence(gateways.evidence)] : []),
        ],
      };
    }
  );
}

export async function loadMappedIssuedCardFinancials(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    issuedCardId: string;
    requestId: string;
    page?: number;
    perPage?: number;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.transactions.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: cardsPaymentOperations.issuedCard.key,
        requiredResources: ['distributor_card'],
      });
      const { page, perPage } = boundedPage(input.page, input.perPage);
      const validated = await validateIssuedCard(transaction, mapped, input);
      const port = createMCardsProviderPorts().cards;
      const [accounts, transactions] = await Promise.all([
        port.read(cardsPaymentOperations.cardPaymentAccounts, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { cardholder_card_uuid: input.issuedCardId },
          query: { page, per_page: perPage },
        }),
        port.read(cardsPaymentOperations.cardTransactions, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { cardholder_card_uuid: input.issuedCardId },
          query: { page, per_page: perPage, sort: 'created_at_desc' },
        }),
      ]);
      await Promise.all([
        ...accounts.data.payment_accounts.map((account) =>
          observeProviderResourceLink(transaction, {
            userId: input.userId,
            distributorOrganizationId: input.distributorOrganizationId,
            connectionId: mapped.connection.id,
            mappingSetId: mapped.mappingSetId,
            namespace: 'cards.payment_account',
            externalId: account.payment_account_uuid.toLowerCase(),
            parentNamespace: 'cards.cardholder_card',
            parentExternalId: input.issuedCardId.toLowerCase(),
          })
        ),
        ...transactions.data.cardholder_card_transactions.map((entry) =>
          observeProviderResourceLink(transaction, {
            userId: input.userId,
            distributorOrganizationId: input.distributorOrganizationId,
            connectionId: mapped.connection.id,
            mappingSetId: mapped.mappingSetId,
            namespace: 'cards.card_transaction',
            externalId: entry.cardholder_card_transaction_uuid.toLowerCase(),
            parentNamespace: 'cards.cardholder_card',
            parentExternalId: input.issuedCardId.toLowerCase(),
          })
        ),
      ]);
      return {
        source: 'mCards' as const,
        scope: 'mapped_issued_card' as const,
        card: {
          id: validated.card.cardholder_card_uuid.toLowerCase(),
          programId: validated.card.distributor_card_uuid.toLowerCase(),
          title: validated.card.title ?? null,
          locked: validated.card.locked ?? null,
        },
        accounts: accounts.data.payment_accounts.map((account) => ({
          id: account.payment_account_uuid.toLowerCase(),
          type: account.payment_account_type,
        })),
        transactions: transactions.data.cardholder_card_transactions.map(
          (entry) => ({
            id: entry.cardholder_card_transaction_uuid.toLowerCase(),
            title: entry.transaction_title ?? null,
            amount: normalizeDecimalString(entry.total_amount),
            occurredAt: new Date(entry.created_at).toISOString(),
            updatedAt: new Date(entry.updated_at).toISOString(),
          })
        ),
        freshness: {
          lastAttemptAt: transactions.evidence.attemptedAt,
          lastSuccessAt: transactions.evidence.succeededAt,
        },
        evidence: [
          safeEvidence(validated.evidence),
          safeEvidence(accounts.evidence),
          safeEvidence(transactions.evidence),
        ],
      };
    }
  );
}

export async function loadMappedPaymentAccount(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    issuedCardId: string;
    paymentAccountId: string;
    requestId: string;
    page?: number;
    perPage?: number;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.transactions.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const { page, perPage } = boundedPage(input.page, input.perPage);
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: cardsPaymentOperations.cardPaymentAccount.key,
        requiredResources: ['distributor_card'],
      });
      await validateIssuedCard(transaction, mapped, input);
      const ports = createMCardsProviderPorts();
      const [account, transactions, paymentDetail] = await Promise.all([
        ports.cards.read(cardsPaymentOperations.cardPaymentAccount, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: {
            cardholder_card_uuid: input.issuedCardId,
            payment_account_uuid: input.paymentAccountId,
          },
        }),
        ports.cards.read(cardsPaymentOperations.paymentAccountTransactions, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: {
            cardholder_card_uuid: input.issuedCardId,
            payment_account_uuid: input.paymentAccountId,
          },
          query: {
            page,
            per_page: perPage,
            sort: 'created_at_desc',
          },
        }),
        mapped.connection.capabilities.includes('payment.read') ||
        mapped.connection.capabilities.includes('*')
          ? ports.payment.read(cardsPaymentOperations.paymentAccount, {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: { payment_account_uuid: input.paymentAccountId },
            })
          : Promise.resolve(null),
      ]);
      if (
        account.data.payment_account.payment_account_uuid.toLowerCase() !==
          input.paymentAccountId.toLowerCase() ||
        transactions.data.payment_account_transactions.some(
          (entry) =>
            entry.payment_account_uuid &&
            entry.payment_account_uuid.toLowerCase() !==
              input.paymentAccountId.toLowerCase()
        )
      ) {
        throw new Error('provider_child_mapping_mismatch');
      }
      if (paymentDetail) {
        const detail = paymentDetail.data.payment_account;
        const linkedCards = [
          detail.created_via_cardholder_card,
          ...(detail.available_on_cardholder_cards ?? []),
        ].filter(Boolean);
        if (
          detail.payment_account_uuid.toLowerCase() !==
            input.paymentAccountId.toLowerCase() ||
          !linkedCards.some(
            (card) =>
              card?.cardholder_card_uuid.toLowerCase() ===
              input.issuedCardId.toLowerCase()
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
      }
      await observeProviderResourceLink(transaction, {
        userId: input.userId,
        distributorOrganizationId: input.distributorOrganizationId,
        connectionId: mapped.connection.id,
        mappingSetId: mapped.mappingSetId,
        namespace: 'cards.payment_account',
        externalId: input.paymentAccountId.toLowerCase(),
        parentNamespace: 'cards.cardholder_card',
        parentExternalId: input.issuedCardId.toLowerCase(),
      });
      await Promise.all(
        transactions.data.payment_account_transactions.map((entry) =>
          observeProviderResourceLink(transaction, {
            userId: input.userId,
            distributorOrganizationId: input.distributorOrganizationId,
            connectionId: mapped.connection.id,
            mappingSetId: mapped.mappingSetId,
            namespace: 'cards.payment_account_transaction',
            externalId:
              entry.payment_account_transaction_uuid.toLowerCase(),
            parentNamespace: 'cards.payment_account',
            parentExternalId: input.paymentAccountId.toLowerCase(),
          })
        )
      );
      if (paymentDetail) {
        await observeProviderResourceLink(transaction, {
          userId: input.userId,
          distributorOrganizationId: input.distributorOrganizationId,
          connectionId: mapped.connection.id,
          mappingSetId: mapped.mappingSetId,
          namespace: 'payment.account',
          externalId: input.paymentAccountId.toLowerCase(),
        });
      }
      return {
        source: 'mCards' as const,
        scope: 'mapped_payment_account' as const,
        account: {
          id: input.paymentAccountId.toLowerCase(),
          type: account.data.payment_account.payment_account_type,
          title:
            paymentDetail?.data.payment_account.payment_account_title ?? null,
          status:
            paymentDetail?.data.payment_account.payment_account_status ?? null,
        },
        transactions:
          transactions.data.payment_account_transactions.map((entry) => ({
            id: entry.payment_account_transaction_uuid.toLowerCase(),
            amount: normalizeDecimalString(entry.amount),
            occurredAt: new Date(entry.created_at).toISOString(),
            updatedAt: new Date(entry.updated_at).toISOString(),
            cardTransactionId:
              entry.cardholder_card_transaction_uuid?.toLowerCase() ?? null,
          })),
        evidence: [
          safeEvidence(account.evidence),
          safeEvidence(transactions.evidence),
          ...(paymentDetail ? [safeEvidence(paymentDetail.evidence)] : []),
        ],
      };
    }
  );
}

export async function loadMappedLinkedBankTransactions(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    issuedCardId: string;
    paymentAccountId: string;
    requestId: string;
    page?: number;
    perPage?: number;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.linked_bank.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const { page, perPage } = boundedPage(input.page, input.perPage);
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: cardsPaymentOperations.linkedBankTransactions.key,
        requiredResources: ['distributor_card'],
      });
      await validateIssuedCard(transaction, mapped, input);
      const account = await createMCardsProviderPorts().cards.read(
        cardsPaymentOperations.cardPaymentAccount,
        {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: {
            cardholder_card_uuid: input.issuedCardId,
            payment_account_uuid: input.paymentAccountId,
          },
        }
      );
      if (
        account.data.payment_account.payment_account_uuid.toLowerCase() !==
          input.paymentAccountId.toLowerCase() ||
        account.data.payment_account.payment_account_type !== 'payment_gateway'
      ) {
        throw new Error('provider_child_mapping_mismatch');
      }
      const result = await createMCardsProviderPorts().cards.read(
        cardsPaymentOperations.linkedBankTransactions,
        {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: {
            cardholder_card_uuid: input.issuedCardId,
            payment_account_uuid: input.paymentAccountId,
          },
          query: {
            page,
            per_page: perPage,
            sort: 'created_at_desc',
          },
        }
      );
      await Promise.all([
        observeProviderResourceLink(transaction, {
          userId: input.userId,
          distributorOrganizationId: input.distributorOrganizationId,
          connectionId: mapped.connection.id,
          mappingSetId: mapped.mappingSetId,
          namespace: 'cards.payment_account',
          externalId: input.paymentAccountId.toLowerCase(),
          parentNamespace: 'cards.cardholder_card',
          parentExternalId: input.issuedCardId.toLowerCase(),
        }),
        ...result.data.linked_bank_account_transactions.map((entry) =>
          observeProviderResourceLink(transaction, {
            userId: input.userId,
            distributorOrganizationId: input.distributorOrganizationId,
            connectionId: mapped.connection.id,
            mappingSetId: mapped.mappingSetId,
            namespace: 'cards.linked_bank_transaction',
            externalId: entry.transaction_id,
            parentNamespace: 'cards.payment_account',
            parentExternalId: input.paymentAccountId.toLowerCase(),
          })
        ),
      ]);
      return {
        source: 'mCards' as const,
        scope: 'mapped_linked_bank_account' as const,
        privacy:
          'Linked-bank detail requires an explicit critical local permission.',
        items: result.data.linked_bank_account_transactions.map((entry) => ({
          id: entry.transaction_id,
          amount: normalizeDecimalString(entry.amount),
          currency: entry.currency?.toUpperCase() ?? null,
          date: entry.date,
          authorizedDate: entry.authorized_date ?? null,
          merchantName: entry.merchant_name ?? entry.name ?? null,
          pending: entry.pending,
          type: entry.transaction_type ?? null,
        })),
        pagination: result.data.pagination,
        evidence: safeEvidence(result.evidence),
      };
    }
  );
}

export async function loadMappedCardTransaction(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    issuedCardId: string;
    transactionId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.transactions.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: cardsPaymentOperations.cardTransaction.key,
        requiredResources: ['distributor_card'],
      });
      await validateIssuedCard(transaction, mapped, input);
      const result = await createMCardsProviderPorts().cards.read(
        cardsPaymentOperations.cardTransaction,
        {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: {
            cardholder_card_uuid: input.issuedCardId,
            cardholder_card_transaction_uuid: input.transactionId,
          },
        }
      );
      if (
        result.data.cardholder_card_transaction_uuid.toLowerCase() !==
        input.transactionId.toLowerCase()
      ) {
        throw new Error('provider_child_mapping_mismatch');
      }
      await observeProviderResourceLink(transaction, {
        userId: input.userId,
        distributorOrganizationId: input.distributorOrganizationId,
        connectionId: mapped.connection.id,
        mappingSetId: mapped.mappingSetId,
        namespace: 'cards.card_transaction',
        externalId: input.transactionId.toLowerCase(),
        parentNamespace: 'cards.cardholder_card',
        parentExternalId: input.issuedCardId.toLowerCase(),
      });
      return {
        source: 'mCards' as const,
        scope: 'mapped_issued_card' as const,
        item: {
          id: result.data.cardholder_card_transaction_uuid.toLowerCase(),
          title: result.data.transaction_title ?? null,
          amount: normalizeDecimalString(result.data.total_amount),
          occurredAt: new Date(result.data.created_at).toISOString(),
          updatedAt: new Date(result.data.updated_at).toISOString(),
        },
        evidence: safeEvidence(result.evidence),
      };
    }
  );
}
