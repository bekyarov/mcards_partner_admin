import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  distributorProfiles,
  organizationRelationships,
  organizations,
} from '@/modules/organizations/infrastructure/db/schema';
import {
  assertCardholderBelongsToMappedPrograms,
  projectCardholder,
} from '../domain/lyra-dtos';
import {
  normalizeCoordinate,
  normalizeDecimalString,
} from '../domain/provider-normalization';
import type { ProviderRequestEvidence } from '../domain/provider-adapter';
import { activityOperations } from '../infrastructure/http/activity-operations';
import { cardsPaymentOperations } from '../infrastructure/http/cards-payment-operations';
import { createMCardsProviderPorts } from '../infrastructure/http/provider-ports';
import { lyraHierarchyOperations } from '../infrastructure/http/lyra-operations';
import { resolveMappedProviderContext } from './connection-resolution';

type Mapped = Awaited<ReturnType<typeof resolveMappedProviderContext>>;

function programs(mapped: Mapped) {
  const ids = mapped.resources.get('distributor_card') ?? [];
  if (!ids.length) throw new Error('mapped_distributor_card_required');
  if (ids.length > 20) throw new Error('mapped_program_limit_exceeded');
  return ids.map((id) => id.toLowerCase());
}

function distributor(mapped: Mapped) {
  const id = mapped.resources.get('distributor')?.[0];
  if (!id) throw new Error('mapped_distributor_required');
  return id.toLowerCase();
}

function boundedPage(page = 1, perPage = 40) {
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

export function boundedActivityWindow(input: {
  from?: string;
  to?: string;
  now?: Date;
  maximumDays?: number;
}) {
  const now = input.now ?? new Date();
  const to = input.to ? new Date(input.to) : now;
  const from = input.from
    ? new Date(input.from)
    : new Date(to.valueOf() - 30 * 86_400_000);
  const maximumDays = input.maximumDays ?? 93;
  if (
    Number.isNaN(from.valueOf()) ||
    Number.isNaN(to.valueOf()) ||
    from > to ||
    to.valueOf() - from.valueOf() > maximumDays * 86_400_000 ||
    to > new Date(now.valueOf() + 86_400_000)
  ) {
    throw new Error('invalid_activity_window');
  }
  return { from: from.toISOString(), to: to.toISOString() };
}

function evidence(value: ProviderRequestEvidence) {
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

function transactionProgramId(value: Record<string, unknown>) {
  const card = value.cardholder_card;
  if (!card || typeof card !== 'object' || Array.isArray(card)) return null;
  const cardRecord = card as Record<string, unknown>;
  if (typeof cardRecord.distributor_card_uuid === 'string') {
    return cardRecord.distributor_card_uuid.toLowerCase();
  }
  const program = cardRecord.distributor_card;
  if (!program || typeof program !== 'object' || Array.isArray(program)) {
    return null;
  }
  const id = (program as Record<string, unknown>).distributor_card_uuid;
  return typeof id === 'string' ? id.toLowerCase() : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function firstText(
  value: Record<string, unknown> | null,
  keys: readonly string[]
) {
  if (!value) return null;
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return null;
}

function transactionPresentation(value: Record<string, unknown>) {
  const card = record(value.cardholder_card);
  const cardholder =
    record(value.cardholder) ??
    record(card?.cardholder) ??
    record(card?.cardholder_profile);
  const location = record(value.location);
  const merchant = record(value.merchant);
  const firstName = firstText(cardholder, ['first_name', 'firstName']);
  const lastName = firstText(cardholder, ['last_name', 'lastName']);
  const composedName = [firstName, lastName].filter(Boolean).join(' ');
  const merchantName =
    firstText(merchant, [
      'merchant_trade_name',
      'merchant_name',
      'name',
    ]) ?? firstText(location, ['name', 'merchant_name']);
  const title =
    firstText(value, [
      'transaction_title',
      'title',
      'description',
      'display_description',
    ]) ??
    merchantName ??
    'Card transaction';
  const providerType =
    firstText(value, ['transaction_type', 'type', 'operation', 'direction']);
  const category = providerType
    ? transactionCategory(providerType)
    : merchant || location
      ? ('Purchase' as const)
      : ('Adjustment' as const);

  return {
    title,
    category,
    merchantName,
    cardholder: {
      id:
        firstText(cardholder, ['cardholder_uuid', 'uuid', 'id']) ??
        firstText(card, ['cardholder_uuid', 'cardholder_card_uuid']),
      name:
        firstText(cardholder, [
          'display_name',
          'full_name',
          'name',
        ]) ??
        (composedName || null),
      email: firstText(cardholder, ['email', 'email_address']),
    },
  };
}

function transactionCategory(value: string) {
  const normalized = value.toLowerCase();
  if (
    normalized.includes('redemption') ||
    normalized.includes('redeem') ||
    normalized.includes('perk') ||
    normalized.includes('gift') ||
    normalized.includes('debit')
  ) {
    return 'Redemption' as const;
  }
  if (
    normalized.includes('purchase') ||
    normalized.includes('payment') ||
    normalized.includes('spend')
  ) {
    return 'Purchase' as const;
  }
  if (
    normalized.includes('earn') ||
    normalized.includes('reward') ||
    normalized.includes('credit') ||
    normalized.includes('cashback')
  ) {
    return 'Earn' as const;
  }
  return 'Adjustment' as const;
}

async function activeMapping(
  transaction: DatabaseTransaction,
  input: {
    distributorOrganizationId: string;
    operationKey: string;
    resources?: ('distributor' | 'distributor_card' | 'currency' | 'currency_provider')[];
  }
) {
  return resolveMappedProviderContext(transaction, {
    distributorOrganizationId: input.distributorOrganizationId,
    operationKey: input.operationKey,
    requiredResources: input.resources ?? ['distributor_card'],
  });
}

export async function searchMappedActivityTransactions(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    page?: number;
    perPage?: number;
    from?: string;
    to?: string;
    transactionId?: string;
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
      const mapped = await activeMapping(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: activityOperations.transactions.key,
        resources: ['distributor', 'distributor_card'],
      });
      const distributorId = distributor(mapped);
      const { page, perPage } = boundedPage(input.page, input.perPage);
      const window =
        input.from || input.to ? boundedActivityWindow(input) : null;
      const port = createMCardsProviderPorts().distributors;
      const byProgram = await Promise.all(
        programs(mapped).map(async (programId) => {
          const [list, summary] = await Promise.all([
            port.read(activityOperations.transactions, {
              connection: mapped.connection,
              correlationId: input.requestId,
              query: {
                distributor_uuid: distributorId,
                distributor_card_uuid: programId,
                page,
                per_page: perPage,
                from: window?.from,
                to: window?.to,
                sort: '-created_at',
              },
            }),
            port.read(activityOperations.transactionsSummary, {
              connection: mapped.connection,
              correlationId: input.requestId,
              query: {
                distributor_uuid: distributorId,
                distributor_card_uuid: programId,
                from: window?.from,
                to: window?.to,
                period: window ? undefined : 'all',
              },
            }),
          ]);
          if (
            list.data.transactions.some((item) => {
              const nestedProgram = transactionProgramId(item);
              return nestedProgram !== null && nestedProgram !== programId;
            })
          ) {
            throw new Error('provider_child_mapping_mismatch');
          }
          return { programId, list, summary };
        })
      );
      let detail = null;
      if (input.transactionId) {
        const permitted = byProgram.some(({ list }) =>
          list.data.transactions.some(
            (item) =>
              item.transaction_uuid.toLowerCase() ===
              input.transactionId?.toLowerCase()
          )
        );
        if (!permitted) throw new Error('provider_child_mapping_mismatch');
        const result = await port.read(activityOperations.transaction, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { transaction_uuid: input.transactionId },
        });
        if (
          result.data.transaction.transaction_uuid.toLowerCase() !==
          input.transactionId.toLowerCase()
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        detail = {
          id: result.data.transaction.transaction_uuid.toLowerCase(),
          amount: normalizeDecimalString(result.data.transaction.amount),
          currency: result.data.transaction.currency ?? null,
          occurredAt: new Date(
            result.data.transaction.occurred_at
          ).toISOString(),
          status: result.data.transaction.status ?? 'unknown',
          evidence: evidence(result.evidence),
        };
      }
      return {
        source: 'mCards' as const,
        scope: 'mapped_programs' as const,
        window: window ?? {
          from: null,
          to: null,
          period: 'all' as const,
        },
        coverage: {
          page,
          perPage,
          complete: false,
          explanation:
            window
              ? 'Each mapped program is queried independently with a bounded provider page and date window.'
              : 'Each mapped program is queried independently with a bounded provider page across all available history.',
        },
        programs: byProgram.map(({ programId, list, summary }) => ({
          programId,
          items: list.data.transactions.map((item) => ({
            id: item.transaction_uuid.toLowerCase(),
            amount: normalizeDecimalString(item.amount),
            currency: item.currency ?? null,
            occurredAt: new Date(item.occurred_at).toISOString(),
            status: item.status ?? 'unknown',
            ...transactionPresentation(item),
          })),
          pagination: list.data.pagination,
          sourceFacts: {
            totalAmount: normalizeDecimalString(
              summary.data.summary.total_amount
            ),
            currency: summary.data.summary.currency,
            transactionCount: summary.data.summary.transaction_count,
            distinctCardholderCount:
              summary.data.summary.distinct_cardholder_count,
          },
          evidence: [evidence(list.evidence), evidence(summary.evidence)],
        })),
        detail,
      };
    }
  );
}

export async function searchAgencyActivityTransactions(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    requestId: string;
    page?: number;
    perPage?: number;
  }
) {
  const { page, perPage } = boundedPage(
    input.page,
    input.perPage ?? 100
  );
  const { distributors, reads } = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.analytics.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const governedDistributors = await transaction
        .select({
          id: organizations.id,
          name: organizations.name,
          brandColor: distributorProfiles.brandColor,
        })
        .from(organizationRelationships)
        .innerJoin(
          organizations,
          eq(organizations.id, organizationRelationships.childOrganizationId)
        )
        .leftJoin(
          distributorProfiles,
          eq(distributorProfiles.organizationId, organizations.id)
        )
        .where(
          and(
            eq(organizationRelationships.type, 'governs'),
            eq(organizationRelationships.status, 'active'),
            eq(
              organizationRelationships.parentOrganizationId,
              input.partnerOrganizationId
            ),
            eq(organizations.type, 'distributor'),
            eq(organizations.status, 'active'),
            lte(organizationRelationships.validFrom, sql`current_timestamp`),
            or(
              isNull(organizationRelationships.validUntil),
              gt(
                organizationRelationships.validUntil,
                sql`current_timestamp`
              )
            )
          )
        )
        .orderBy(organizations.name);
      const port = createMCardsProviderPorts().distributors;
      const providerReads = await Promise.allSettled(
        governedDistributors.map(async (distributorOrganization) => {
          const mapped = await activeMapping(transaction, {
            distributorOrganizationId: distributorOrganization.id,
            operationKey: activityOperations.transactions.key,
            resources: ['distributor', 'distributor_card'],
          });
          const distributorId = distributor(mapped);
          const correlationId = `${input.requestId}:${distributorOrganization.id}`;
          const byProgram = await Promise.all(
            programs(mapped).map(async (programId) => {
              const [list, summary] = await Promise.all([
                port.read(activityOperations.transactions, {
                  connection: mapped.connection,
                  correlationId,
                  query: {
                    distributor_uuid: distributorId,
                    distributor_card_uuid: programId,
                    page,
                    per_page: perPage,
                    sort: '-created_at',
                  },
                }),
                port.read(activityOperations.transactionsSummary, {
                  connection: mapped.connection,
                  correlationId,
                  query: {
                    distributor_uuid: distributorId,
                    distributor_card_uuid: programId,
                    period: 'all',
                  },
                }),
              ]);
              if (
                list.data.transactions.some((item) => {
                  const nestedProgram = transactionProgramId(item);
                  return nestedProgram !== null && nestedProgram !== programId;
                })
              ) {
                throw new Error('provider_child_mapping_mismatch');
              }
              return {
                programId,
                items: list.data.transactions.map((item) => ({
                  id: item.transaction_uuid.toLowerCase(),
                  amount: normalizeDecimalString(item.amount),
                  currency: item.currency ?? null,
                  occurredAt: new Date(item.occurred_at).toISOString(),
                  status: item.status ?? 'unknown',
                  ...transactionPresentation(item),
                })),
                pagination: list.data.pagination,
                sourceFacts: {
                  totalAmount: normalizeDecimalString(
                    summary.data.summary.total_amount
                  ),
                  currency: summary.data.summary.currency,
                  transactionCount:
                    summary.data.summary.transaction_count,
                  distinctCardholderCount:
                    summary.data.summary.distinct_cardholder_count,
                },
              };
            })
          );
          return { programs: byProgram };
        })
      );
      return {
        distributors: governedDistributors,
        reads: providerReads,
      };
    }
  );

  const available = reads.flatMap((result, index) =>
    result.status === 'fulfilled'
      ? [
          {
            distributor: distributors[index]!,
            result: result.value,
          },
        ]
      : []
  );
  const unavailableIds = new Set(
    reads.flatMap((result, index) =>
      result.status === 'rejected' ? [distributors[index]!.id] : []
    )
  );
  const items = available
    .flatMap(({ distributor: distributorOrganization, result }) =>
      result.programs.flatMap((program) =>
        program.items.map((item) => ({
          ...item,
          distributorOrganizationId: distributorOrganization.id,
          distributorName: distributorOrganization.name,
          distributorBrandColor:
            distributorOrganization.brandColor ?? '#173f6b',
          programId: program.programId,
        }))
      )
    )
    .sort(
      (left, right) =>
        new Date(right.occurredAt).valueOf() -
        new Date(left.occurredAt).valueOf()
    );
  const sourceFacts = available.flatMap(({ result }) =>
    result.programs.map(({ sourceFacts }) => sourceFacts)
  );
  const transactionCount = sourceFacts.reduce(
    (sum, facts) => sum + facts.transactionCount,
    0
  );
  const amountCurrencies = [
    ...new Set(sourceFacts.map(({ currency }) => currency)),
  ];
  const providerTotalCount = available.reduce(
    (sum, { result }) =>
      sum +
      result.programs.reduce(
        (programSum, program) =>
          programSum +
          (program.pagination.total_count ?? program.items.length),
        0
      ),
    0
  );

  return {
    source: 'mCards' as const,
    scope: 'governed_distributors' as const,
    distributors: distributors.map((distributorOrganization) => ({
      ...distributorOrganization,
      brandColor: distributorOrganization.brandColor ?? '#173f6b',
      available: !unavailableIds.has(distributorOrganization.id),
    })),
    items,
    totals: {
      transactionCount,
      providerRecordCount: providerTotalCount,
      distinctCardholderCount: sourceFacts.reduce(
        (sum, facts) => sum + facts.distinctCardholderCount,
        0
      ),
      activeDistributorCount: available.filter(({ result }) =>
        result.programs.some(
          ({ sourceFacts: facts }) => facts.transactionCount > 0
        )
      ).length,
      amounts: amountCurrencies.map((currency) => ({
        currency,
        value: sumDecimalStrings(
          sourceFacts
            .filter((facts) => facts.currency === currency)
            .map(({ totalAmount }) => totalAmount)
        ),
      })),
    },
    coverage: {
      page,
      perPage,
      complete:
        unavailableIds.size === 0 && providerTotalCount === items.length,
      availableDistributorCount: available.length,
      unavailableDistributorCount: unavailableIds.size,
      statement:
        unavailableIds.size > 0
          ? `Live mCards data loaded for ${available.length} of ${distributors.length} governed distributors.`
          : `Live mCards data loaded for all ${distributors.length} governed distributors.`,
    },
  };
}

function sumDecimalStrings(values: readonly string[]) {
  const parsed = values.map((value) => {
    if (!/^-?\d+(?:\.\d+)?$/.test(value)) {
      throw new Error('invalid_activity_decimal');
    }
    const negative = value.startsWith('-');
    const [integer, fraction = ''] = value.replace(/^-/, '').split('.');
    return { negative, integer, fraction };
  });
  const scale = Math.max(0, ...parsed.map(({ fraction }) => fraction.length));
  const total = parsed.reduce((sum, value) => {
    const units = BigInt(
      `${value.integer}${value.fraction.padEnd(scale, '0')}`
    );
    return sum + (value.negative ? -units : units);
  }, BigInt(0));
  const negative = total < BigInt(0);
  const digits = (negative ? -total : total)
    .toString()
    .padStart(scale + 1, '0');
  if (!scale) return `${negative ? '-' : ''}${digits}`;
  const integer = digits.slice(0, -scale);
  const fraction = digits.slice(-scale).replace(/0+$/, '');
  return `${negative ? '-' : ''}${integer}${fraction ? `.${fraction}` : ''}`;
}

export async function loadMappedMerchantReferences(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    locationId?: string;
    page?: number;
    perPage?: number;
    from?: string;
    to?: string;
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
      const mapped = await activeMapping(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: activityOperations.locations.key,
      });
      const { page, perPage } = boundedPage(input.page, input.perPage);
      const window = boundedActivityWindow(input);
      const port = createMCardsProviderPorts().distributors;
      const [locationPages, categories] = await Promise.all([
        Promise.all(
          programs(mapped).map((programId) =>
            port.read(activityOperations.locations, {
              connection: mapped.connection,
              correlationId: input.requestId,
              query: {
                distributor_card_uuid: programId,
                from: window.from,
                to: window.to,
                page,
                per_page: perPage,
              },
            })
          )
        ),
        port.read(activityOperations.merchantCategories, {
          connection: mapped.connection,
          correlationId: input.requestId,
          query: { page, per_page: perPage },
        }),
      ]);
      const scopedLocationIds = new Set(
        locationPages.flatMap(({ data }) =>
          data.locations.map((location) => location.location_uuid.toLowerCase())
        )
      );
      let selected = null;
      if (input.locationId) {
        const locationId = input.locationId.toLowerCase();
        if (!scopedLocationIds.has(locationId)) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const [
          detail,
          cardholders,
          overview,
          topCategories,
          nestedTerminals,
          terminalSearch,
          transactions,
        ] = await Promise.all([
          port.read(activityOperations.location, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { location_uuid: locationId },
          }),
          port.read(activityOperations.locationCardholders, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { location_uuid: locationId },
            query: { page, per_page: perPage },
          }),
          port.read(activityOperations.locationOverview, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { location_uuid: locationId },
          }),
          port.read(activityOperations.locationCategories, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { location_uuid: locationId },
          }),
          port.read(activityOperations.locationTerminals, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { location_uuid: locationId },
            query: { page, per_page: perPage },
          }),
          port.read(activityOperations.terminals, {
            connection: mapped.connection,
            correlationId: input.requestId,
            query: { location_uuid: locationId, page, per_page: perPage },
          }),
          port.read(activityOperations.locationTransactions, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { location_uuid: locationId },
            query: {
              from: window.from,
              to: window.to,
              page,
              per_page: perPage,
            },
          }),
        ]);
        if (detail.data.location.location_uuid.toLowerCase() !== locationId) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const mappedPrograms = programs(mapped);
        for (const cardholder of cardholders.data.cardholders) {
          assertCardholderBelongsToMappedPrograms(cardholder, mappedPrograms);
        }
        const scopedTransactions = transactions.data.transactions.filter(
          (item) => {
            const program = transactionProgramId(item);
            return program !== null && mappedPrograms.includes(program);
          }
        );
        const nestedTerminalIds = new Set(
          nestedTerminals.data.terminals.map((item) =>
            item.terminal_uuid.toLowerCase()
          )
        );
        if (
          terminalSearch.data.terminals.some(
            (item) => !nestedTerminalIds.has(item.terminal_uuid.toLowerCase())
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const terminalDetails = await Promise.all(
          nestedTerminals.data.terminals.slice(0, 20).map((item) =>
            port.read(activityOperations.terminal, {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: { terminal_uuid: item.terminal_uuid },
            })
          )
        );
        selected = {
          id: locationId,
          name: detail.data.location.name,
          address: detail.data.location.full_address ?? null,
          latitude: normalizeCoordinate(
            detail.data.location.latitude,
            'latitude'
          ),
          longitude: normalizeCoordinate(
            detail.data.location.longitude,
            'longitude'
          ),
          sourceFacts: overview.data,
          topCategories: topCategories.data.top_categories,
          cardholders: cardholders.data.cardholders.map((item) =>
            projectCardholder(item, 'masked')
          ),
          terminals: terminalDetails.map(({ data }) => ({
            id: data.terminal.terminal_uuid.toLowerCase(),
            label: data.terminal.user_friendly_name ?? null,
          })),
          transactions: scopedTransactions.map((item) => ({
            id: item.transaction_uuid.toLowerCase(),
            amount: normalizeDecimalString(item.amount),
            currency: item.currency ?? null,
            occurredAt: new Date(item.occurred_at).toISOString(),
          })),
          evidence: [
            evidence(detail.evidence),
            evidence(cardholders.evidence),
            evidence(overview.evidence),
            evidence(topCategories.evidence),
            evidence(nestedTerminals.evidence),
            evidence(terminalSearch.evidence),
            evidence(transactions.evidence),
            ...terminalDetails.map(({ evidence: value }) => evidence(value)),
          ],
        };
      }
      const locations = new Map<
        string,
        {
          id: string;
          name: string | null;
          address: string | null;
          latitude: number | null;
          longitude: number | null;
        }
      >();
      for (const { data } of locationPages) {
        for (const location of data.locations) {
          locations.set(location.location_uuid.toLowerCase(), {
            id: location.location_uuid.toLowerCase(),
            name: location.name,
            address: location.full_address ?? null,
            latitude: normalizeCoordinate(location.latitude, 'latitude'),
            longitude: normalizeCoordinate(location.longitude, 'longitude'),
          });
        }
      }
      return {
        source: 'mCards' as const,
        scope: 'mapped_programs' as const,
        window,
        locations: [...locations.values()],
        merchantCategories: categories.data.categories,
        selected,
        coverage: {
          page,
          perPage,
          complete: false,
          explanation:
            'Locations are the union of bounded reads filtered by each mapped program.',
        },
      };
    }
  );
}

export async function loadMappedCampaignActivity(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    programId?: string;
    campaignId?: string;
    page?: number;
    perPage?: number;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.campaigns.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const mapped = await activeMapping(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: activityOperations.campaigns.key,
      });
      const mappedPrograms = programs(mapped);
      const selectedPrograms = input.programId
        ? [input.programId.toLowerCase()]
        : mappedPrograms;
      if (selectedPrograms.some((id) => !mappedPrograms.includes(id))) {
        throw new Error('provider_child_mapping_mismatch');
      }
      const { page, perPage } = boundedPage(input.page, input.perPage);
      const port = createMCardsProviderPorts().distributors;
      const pages = await Promise.all(
        selectedPrograms.map(async (programId) => {
          const list = await port.read(activityOperations.campaigns, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { distributor_card_uuid: programId },
            query: { page, per_page: perPage },
          });
          let detail = null;
          if (input.campaignId) {
            const campaignId = input.campaignId.toLowerCase();
            if (
              !list.data.card_campaigns.some(
                (item) =>
                  item.card_campaign_uuid.toLowerCase() === campaignId
              )
            ) {
              throw new Error('provider_child_mapping_mismatch');
            }
            const [campaign, items, restrictions] = await Promise.all([
              port.read(activityOperations.campaign, {
                connection: mapped.connection,
                correlationId: input.requestId,
                pathParameters: {
                  distributor_card_uuid: programId,
                  card_campaign_uuid: campaignId,
                },
              }),
              port.read(activityOperations.campaignItems, {
                connection: mapped.connection,
                correlationId: input.requestId,
                pathParameters: {
                  distributor_card_uuid: programId,
                  card_campaign_uuid: campaignId,
                },
              }),
              port.read(activityOperations.campaignRestrictions, {
                connection: mapped.connection,
                correlationId: input.requestId,
                pathParameters: {
                  distributor_card_uuid: programId,
                  card_campaign_uuid: campaignId,
                },
              }),
            ]);
            if (
              campaign.data.card_campaign.card_campaign_uuid.toLowerCase() !==
              campaignId
            ) {
              throw new Error('provider_child_mapping_mismatch');
            }
            detail = {
              ...campaign.data.card_campaign,
              total_mcash_amount: normalizeDecimalString(
                campaign.data.card_campaign.total_mcash_amount
              ),
              total_mcards_points: normalizeDecimalString(
                campaign.data.card_campaign.total_mcards_points
              ),
              items: items.data.campaign_items,
              locationRestrictions: restrictions.data.location_restrictions,
              evidence: [
                evidence(campaign.evidence),
                evidence(items.evidence),
                evidence(restrictions.evidence),
              ],
            };
          }
          return {
            programId,
            items: list.data.card_campaigns.map((item) => ({
              id: item.card_campaign_uuid.toLowerCase(),
              name: item.name,
              status: item.status,
              deliveredCount: item.delivered_count,
              activatedCount: item.activated_count,
            })),
            pagination: list.data.pagination,
            detail,
            evidence: evidence(list.evidence),
          };
        })
      );
      return {
        source: 'mCards' as const,
        scope: 'mapped_programs' as const,
        programs: pages,
        coverage: {
          page,
          perPage,
          complete: false,
          explanation: 'Campaign lists are bounded per mapped program.',
        },
      };
    }
  );
}

export async function loadMappedCurrencyActivity(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    issuedCardId?: string;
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
      const mapped = await activeMapping(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: activityOperations.currencies.key,
        resources: ['distributor_card', 'currency'],
      });
      const mappedPrograms = programs(mapped);
      const currencyIds = (mapped.resources.get('currency') ?? []).map((id) =>
        id.toLowerCase()
      );
      const providerId =
        mapped.resources.get('currency_provider')?.[0]?.toLowerCase() ?? null;
      const { page, perPage } = boundedPage(input.page, input.perPage);
      const ports = createMCardsProviderPorts();
      const [currencyList, providers] = await Promise.all([
        ports.currency.read(activityOperations.currencies, {
          connection: mapped.connection,
          correlationId: input.requestId,
          query: { page: 1, per_page: 100 },
        }),
        ports.currency.read(activityOperations.currencyProviders, {
          connection: mapped.connection,
          correlationId: input.requestId,
          query: { page: 1, per_page: 100 },
        }),
      ]);
      if (
        currencyIds.some(
          (id) =>
            !currencyList.data.currencies.some(
              (item) => item.currency_uuid.toLowerCase() === id
            )
        )
      ) {
        throw new Error('provider_currency_mapping_mismatch');
      }
      const currencies = await Promise.all(
        currencyIds.map(async (currencyId) => {
          const [detail, cards, restrictions] = await Promise.all([
            ports.currency.read(activityOperations.currency, {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: { currency_uuid: currencyId },
            }),
            ports.currency.read(activityOperations.currencyCards, {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: { currency_uuid: currencyId },
              query: { page: 1, per_page: 100 },
            }),
            ports.currency.read(activityOperations.currencyRestrictions, {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: { currency_uuid: currencyId },
              query: { page, per_page: perPage },
            }),
          ]);
          const associated = cards.data.distributor_cards
            .map((item) => item.distributor_card_uuid.toLowerCase())
            .filter((id) => mappedPrograms.includes(id));
          if (
            detail.data.currency_uuid.toLowerCase() !== currencyId ||
            associated.length === 0
          ) {
            throw new Error('provider_child_mapping_mismatch');
          }
          return {
            id: currencyId,
            name: detail.data.currency_name,
            status: detail.data.currency_status,
            type: detail.data.currency_type,
            operatingMode: detail.data.balance_operating_mode ?? null,
            programIds: associated,
            restrictions: restrictions.data.location_restrictions,
            evidence: [
              evidence(detail.evidence),
              evidence(cards.evidence),
              evidence(restrictions.evidence),
            ],
          };
        })
      );
      let provider = null;
      if (providerId) {
        if (
          !providers.data.currency_providers.some(
            (item) => item.currency_provider_uuid.toLowerCase() === providerId
          )
        ) {
          throw new Error('provider_currency_mapping_mismatch');
        }
        const detail = await ports.currency.read(
          activityOperations.currencyProvider,
          {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { currency_provider_uuid: providerId },
          }
        );
        provider = {
          id: providerId,
          name: detail.data.currency_provider.currency_provider_name,
          evidence: evidence(detail.evidence),
        };
      }
      let card = null;
      if (input.issuedCardId) {
        const cardDetail = await ports.cards.read(
          cardsPaymentOperations.issuedCard,
          {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: {
              cardholder_card_uuid: input.issuedCardId,
            },
          }
        );
        if (
          !mappedPrograms.includes(
            cardDetail.data.cardholder_card.distributor_card_uuid.toLowerCase()
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const [balances, transactions, issuedByPrograms] = await Promise.all([
          ports.currency.read(activityOperations.balances, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: {
              cardholder_card_uuid: input.issuedCardId,
            },
            query: { page, per_page: perPage },
          }),
          ports.currency.read(activityOperations.currencyTransactions, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: {
              cardholder_card_uuid: input.issuedCardId,
            },
            query: { page, per_page: perPage },
          }),
          Promise.all(
            mappedPrograms.map((programId) =>
              ports.currency.read(activityOperations.currencyIssuedCards, {
                connection: mapped.connection,
                correlationId: input.requestId,
                pathParameters: { distributor_card_uuid: programId },
                query: { page, per_page: perPage },
              })
            )
          ),
        ]);
        const issuedIsAssociated = issuedByPrograms.some(({ data }) =>
          data.cardholder_cards.some(
            (item) =>
              item.cardholder_card_uuid.toLowerCase() ===
              input.issuedCardId?.toLowerCase()
          )
        );
        if (!issuedIsAssociated) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const balanceDetails = await Promise.all(
          balances.data.balances
            .filter((item) =>
              currencyIds.includes(item.currency_uuid.toLowerCase())
            )
            .map((item) =>
              ports.currency.read(activityOperations.balance, {
                connection: mapped.connection,
                correlationId: input.requestId,
                pathParameters: {
                  cardholder_card_uuid: input.issuedCardId!,
                  currency_uuid: item.currency_uuid,
                },
              })
            )
        );
        card = {
          id: input.issuedCardId.toLowerCase(),
          balances: balanceDetails.map(({ data }) => ({
            currencyId: data.currency_uuid.toLowerCase(),
            available: normalizeDecimalString(data.available_balance),
            current:
              data.current_balance === undefined
                ? null
                : normalizeDecimalString(data.current_balance),
          })),
          transactions: transactions.data.transactions.map((item) => ({
            id: item.cardholder_card_transaction_uuid.toLowerCase(),
            amount: normalizeDecimalString(item.total_amount),
            occurredAt: new Date(item.created_at).toISOString(),
            updatedAt: new Date(item.updated_at).toISOString(),
          })),
          evidence: [
            evidence(cardDetail.evidence),
            evidence(balances.evidence),
            evidence(transactions.evidence),
            ...issuedByPrograms.map(({ evidence: value }) => evidence(value)),
            ...balanceDetails.map(({ evidence: value }) => evidence(value)),
          ],
        };
      }
      return {
        source: 'mCards' as const,
        scope: 'mapped_currency_and_programs' as const,
        currencies,
        provider,
        card,
        coverage: {
          page,
          perPage,
          complete: false,
          explanation:
            'Currency card and transaction data is bounded by mapped currency/program association and provider pages.',
        },
      };
    }
  );
}

export async function loadMappedRoundUpActivity(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    cardholderId?: string;
    issuedCardId?: string;
    configurationId?: string;
    transactionId?: string;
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
      const mapped = await activeMapping(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: activityOperations.roundUpSettings.key,
      });
      const mappedPrograms = programs(mapped);
      const port = createMCardsProviderPorts().distributors;
      const settings = await Promise.all(
        mappedPrograms.map((programId) =>
          port.read(activityOperations.roundUpSettings, {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { distributor_card_uuid: programId },
          })
        )
      );
      let configurations = null;
      if (input.cardholderId || input.issuedCardId || input.configurationId) {
        if (!input.cardholderId || !input.issuedCardId) {
          throw new Error('round_up_parent_required');
        }
        const cardholder = await port.read(
          lyraHierarchyOperations.cardholder,
          {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { cardholder_uuid: input.cardholderId },
          }
        );
        assertCardholderBelongsToMappedPrograms(
          cardholder.data,
          mappedPrograms
        );
        if (
          !cardholder.data.cardholder_cards.some(
            (card) =>
              card.cardholder_card_uuid.toLowerCase() ===
              input.issuedCardId?.toLowerCase()
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const list = await port.read(
          activityOperations.roundUpConfigurations,
          {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: {
              cardholder_uuid: input.cardholderId,
              card_uuid: input.issuedCardId,
            },
          }
        );
        if (
          list.data.round_up_configurations.some(
            (item) =>
              item.cardholder_card_uuid.toLowerCase() !==
                input.issuedCardId?.toLowerCase() ||
              !mappedPrograms.includes(
                item.distributor_card_uuid.toLowerCase()
              )
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        let detail = null;
        if (input.configurationId) {
          if (
            !list.data.round_up_configurations.some(
              (item) =>
                item.uuid.toLowerCase() ===
                input.configurationId?.toLowerCase()
            )
          ) {
            throw new Error('provider_child_mapping_mismatch');
          }
          const result = await port.read(
            activityOperations.roundUpConfiguration,
            {
              connection: mapped.connection,
              correlationId: input.requestId,
              pathParameters: {
                cardholder_uuid: input.cardholderId,
                card_uuid: input.issuedCardId,
                uuid: input.configurationId,
              },
            }
          );
          detail = result.data.round_up_configuration;
        }
        configurations = {
          items: list.data.round_up_configurations,
          detail,
          evidence: evidence(list.evidence),
        };
      }
      let events = null;
      if (input.transactionId) {
        const transaction = await port.read(activityOperations.transaction, {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { transaction_uuid: input.transactionId },
        });
        const nestedProgram = transactionProgramId(
          transaction.data.transaction
        );
        if (
          nestedProgram === null ||
          !mappedPrograms.includes(nestedProgram)
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        const result = await port.read(
          activityOperations.transactionRoundUps,
          {
            connection: mapped.connection,
            correlationId: input.requestId,
            pathParameters: { transaction_uuid: input.transactionId },
          }
        );
        if (
          result.data.round_up_events.some(
            (event) =>
              event.card_transaction_uuid.toLowerCase() !==
              input.transactionId?.toLowerCase()
          )
        ) {
          throw new Error('provider_child_mapping_mismatch');
        }
        events = {
          items: result.data.round_up_events,
          evidence: evidence(result.evidence),
        };
      }
      return {
        source: 'mCards' as const,
        scope: 'mapped_programs' as const,
        settings: settings.map(({ data, evidence: value }) => ({
          programId: data.round_up_setting.distributor_card_uuid.toLowerCase(),
          status: data.round_up_setting.status,
          feePercentage: normalizeDecimalString(
            data.round_up_setting.fee_percentage
          ),
          evidence: evidence(value),
        })),
        configurations,
        events,
        writeCapability: 'disabled' as const,
      };
    }
  );
}
