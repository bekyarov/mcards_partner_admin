import { and, desc, eq, ne } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import {
  type ProviderDistributor,
  type ProviderDistributorCard,
} from '../domain/lyra-dtos';
import { MCardsIntegrationInvariantError } from '../domain/integration';
import {
  MCardsProviderError,
  type ProviderConnection,
  type ProviderRequestEvidence,
} from '../domain/provider-adapter';
import {
  externalMappings,
  mCardsMappingSets,
} from '../infrastructure/db/schema';
import { activityOperations } from '../infrastructure/http/activity-operations';
import { lyraHierarchyOperations } from '../infrastructure/http/lyra-operations';
import { executeProviderRead } from '../infrastructure/http/provider-client';
import { createMCardsProviderPorts } from '../infrastructure/http/provider-ports';
import { resolveActiveProviderConnection } from './connection-resolution';

const pageSize = 100;
const maximumPages = 1_000;

type ProviderDistributorPage = {
  distributors: ProviderDistributor[];
  pagination: {
    page?: number;
    per_page?: number;
    count?: number;
    total_count?: number;
  };
};

type ProviderDistributorCardPage = {
  distributor_cards: ProviderDistributorCard[];
  pagination: {
    page?: number;
    per_page?: number;
    count?: number;
    total_count?: number;
  };
};

export type UatMCardsDistributor = {
  id: string;
  name: string;
  marketer: {
    id: string;
    name: string | null;
  } | null;
  linkedOrganization: {
    id: string;
    name: string;
    mappingSetId: string;
    mappingStatus: string;
  } | null;
};

export type UatMCardsDistributorCard = {
  id: string;
  title: string;
  imageUrl: string | null;
  status: string;
};

export type UatMCardsDistributorActivity = {
  id: string;
  transactionCount: number | null;
  lastActivityAt: string | null;
  status: 'available' | 'unavailable';
};

const activityCache = new Map<
  string,
  {
    expiresAt: number;
    fetchedAt: string;
    items: UatMCardsDistributorActivity[];
  }
>();
const activityCacheMilliseconds = 5 * 60 * 1_000;

export async function collectAllMCardsDistributors(
  readPage: (page: number, perPage: number) => Promise<ProviderDistributorPage>
) {
  const distributors = new Map<string, ProviderDistributor>();

  for (let page = 1; page <= maximumPages; page += 1) {
    const result = await readPage(page, pageSize);
    for (const distributor of result.distributors) {
      distributors.set(
        distributor.distributor_uuid.toLowerCase(),
        distributor
      );
    }

    const totalCount = result.pagination.total_count;
    if (typeof totalCount === 'number') {
      const lastExpectedPage = Math.max(1, Math.ceil(totalCount / pageSize));
      if (page >= lastExpectedPage) {
        if (distributors.size < totalCount) {
          throw new MCardsIntegrationInvariantError(
            'The mCards Distributor pagination response was incomplete'
          );
        }
        return [...distributors.values()];
      }
      if (result.distributors.length < pageSize) {
        throw new MCardsIntegrationInvariantError(
          'The mCards Distributor pagination response ended early'
        );
      }
    } else if (result.distributors.length < pageSize) {
      return [...distributors.values()];
    }
  }

  throw new MCardsIntegrationInvariantError(
    'The mCards Distributor result exceeded the supported pagination limit'
  );
}

export async function collectAllMCardsDistributorCards(
  readPage: (
    page: number,
    perPage: number
  ) => Promise<ProviderDistributorCardPage>
) {
  const cards = new Map<string, ProviderDistributorCard>();

  for (let page = 1; page <= maximumPages; page += 1) {
    const result = await readPage(page, pageSize);
    for (const card of result.distributor_cards) {
      cards.set(card.distributor_card_uuid.toLowerCase(), card);
    }

    const totalCount = result.pagination.total_count;
    if (typeof totalCount === 'number') {
      const lastExpectedPage = Math.max(1, Math.ceil(totalCount / pageSize));
      if (page >= lastExpectedPage) {
        if (cards.size < totalCount) {
          throw new MCardsIntegrationInvariantError(
            'The mCards Distributor Card pagination response was incomplete'
          );
        }
        return [...cards.values()];
      }
      if (result.distributor_cards.length < pageSize) {
        throw new MCardsIntegrationInvariantError(
          'The mCards Distributor Card pagination response ended early'
        );
      }
    } else if (result.distributor_cards.length < pageSize) {
      return [...cards.values()];
    }
  }

  throw new MCardsIntegrationInvariantError(
    'The mCards Distributor Card result exceeded the supported pagination limit'
  );
}

export async function fetchAllMCardsDistributorCards(input: {
  connection: ProviderConnection;
  distributorId: string;
  requestId: string;
  readPage?: (
    page: number,
    perPage: number
  ) => Promise<ProviderDistributorCardPage>;
}) {
  const port = createMCardsProviderPorts().distributors;
  return collectAllMCardsDistributorCards(
    input.readPage ??
      (async (page, perPage) => {
        const response = await port.read(
          lyraHierarchyOperations.distributorCards,
          {
            connection: input.connection,
            correlationId: input.requestId,
            query: {
              page,
              per_page: perPage,
              distributor_uuid: input.distributorId,
            },
          }
        );
        return response.data;
      })
  );
}

export async function listUatMCardsDistributorCards(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    distributorId: string;
    requestId: string;
  },
  fetchCards = fetchAllMCardsDistributorCards
): Promise<{
  connectionId: string;
  distributorId: string;
  fetchedAt: string;
  items: UatMCardsDistributorCard[];
}> {
  const connection = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const resolved = await resolveActiveProviderConnection(transaction, {
        connectionId: input.connectionId,
        operationKey: lyraHierarchyOperations.distributorCards.key,
      });
      if (resolved.environment !== 'uat') {
        throw new MCardsIntegrationInvariantError(
          'Distributor Card discovery is limited to UAT connections'
        );
      }
      return resolved;
    }
  );
  const cards = await fetchCards({
    connection,
    distributorId: input.distributorId,
    requestId: input.requestId,
  });
  return {
    connectionId: connection.id,
    distributorId: input.distributorId.toLowerCase(),
    fetchedAt: new Date().toISOString(),
    items: cards
      .map((card) => ({
        id: card.distributor_card_uuid.toLowerCase(),
        title: card.distributor_card_title,
        imageUrl: card.distributor_card_image_url ?? null,
        status: card.status ?? 'unknown',
      }))
      .sort((left, right) =>
        left.title.localeCompare(right.title, undefined, {
          sensitivity: 'base',
        })
      ),
  };
}

export async function fetchAllMCardsDistributors(input: {
  connection: ProviderConnection;
  requestId: string;
  readPage?: (
    page: number,
    perPage: number
  ) => Promise<ProviderDistributorPage>;
}): Promise<{
  distributors: ProviderDistributor[];
  evidence: ProviderRequestEvidence[];
}> {
  const evidence: ProviderRequestEvidence[] = [];
  const port = createMCardsProviderPorts().distributors;
  const distributors = await collectAllMCardsDistributors(
    input.readPage ??
      (async (page, perPage) => {
        const response = await port.read(lyraHierarchyOperations.distributors, {
          connection: input.connection,
          correlationId: input.requestId,
          query: { page, per_page: perPage },
        });
        evidence.push(response.evidence);
        return response.data;
      })
  );
  return { distributors, evidence };
}

export async function listUatMCardsDistributors(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    requestId: string;
  }
): Promise<{
  connectionId: string;
  fetchedAt: string;
  items: UatMCardsDistributor[];
}>;
export async function listUatMCardsDistributors(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    requestId: string;
  },
  fetchDistributors: typeof fetchAllMCardsDistributors
): Promise<{
  connectionId: string;
  fetchedAt: string;
  items: UatMCardsDistributor[];
}>;
export async function listUatMCardsDistributors(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    requestId: string;
  },
  fetchDistributors = fetchAllMCardsDistributors
) {
  const scope = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const connection = await resolveActiveProviderConnection(transaction, {
        connectionId: input.connectionId,
        operationKey: lyraHierarchyOperations.distributors.key,
      });
      if (connection.environment !== 'uat') {
        throw new MCardsIntegrationInvariantError(
          'Distributor discovery is limited to UAT connections'
        );
      }
      const mappingRows = await transaction
        .select({
          externalId: externalMappings.externalId,
          mappingSetId: mCardsMappingSets.id,
          mappingStatus: mCardsMappingSets.status,
          mappingVersion: mCardsMappingSets.version,
          organizationId: organizations.id,
          organizationName: organizations.name,
        })
        .from(externalMappings)
        .innerJoin(
          mCardsMappingSets,
          eq(mCardsMappingSets.id, externalMappings.mappingSetId)
        )
        .innerJoin(
          organizations,
          eq(organizations.id, mCardsMappingSets.distributorOrganizationId)
        )
        .where(
          and(
            eq(mCardsMappingSets.connectionId, input.connectionId),
            eq(externalMappings.resourceType, 'distributor'),
            ne(mCardsMappingSets.status, 'retired')
          )
        )
        .orderBy(desc(mCardsMappingSets.version));

      const links = new Map<
        string,
        {
          id: string;
          name: string;
          mappingSetId: string;
          mappingStatus: string;
        }
      >();
      for (const row of mappingRows) {
        const externalId = row.externalId.toLowerCase();
        if (!links.has(externalId)) {
          links.set(externalId, {
            id: row.organizationId,
            name: row.organizationName,
            mappingSetId: row.mappingSetId,
            mappingStatus: row.mappingStatus,
          });
        }
      }
      return { connection, links };
    }
  );

  const result = await fetchDistributors({
    connection: scope.connection,
    requestId: input.requestId,
  });
  const items = result.distributors
    .map((distributor) => {
      const id = distributor.distributor_uuid.toLowerCase();
      return {
        id,
        name: distributor.distributor_name,
        marketer: distributor.marketer
          ? {
              id: distributor.marketer.marketer_uuid.toLowerCase(),
              name: distributor.marketer.name,
            }
          : null,
        linkedOrganization: scope.links.get(id) ?? null,
      };
    })
    .sort((left, right) =>
      left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
    );

  return {
    connectionId: scope.connection.id,
    fetchedAt: new Date().toISOString(),
    items,
  };
}

function activityTimestamp(
  activity: Record<string, unknown> | undefined
): string | null {
  for (const key of ['created_at', 'occurred_at', 'updated_at']) {
    const value = activity?.[key];
    if (
      typeof value === 'string' &&
      !Number.isNaN(Date.parse(value))
    ) {
      return new Date(value).toISOString();
    }
  }
  return null;
}

function transactionDistributorId(value: unknown): string | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = transactionDistributorId(item);
      if (found) return found;
    }
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  for (const [key, nested] of Object.entries(value)) {
    if (key === 'distributor_uuid' && typeof nested === 'string') {
      return nested.toLowerCase();
    }
    const found = transactionDistributorId(nested);
    if (found) return found;
  }
  return null;
}

export function summarizeUatDistributorTransactions(
  distributors: readonly Pick<
    ProviderDistributor,
    'distributor_uuid'
  >[],
  transactions: readonly Record<string, unknown>[]
): UatMCardsDistributorActivity[] {
  const items = distributors.map<UatMCardsDistributorActivity>(
    (distributor) => ({
      id: distributor.distributor_uuid.toLowerCase(),
      transactionCount: 0,
      lastActivityAt: null,
      status: 'available',
    })
  );
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const transaction of transactions) {
    const distributorId = transactionDistributorId(transaction);
    const item = distributorId ? byId.get(distributorId) : null;
    if (!item) continue;
    item.transactionCount = (item.transactionCount ?? 0) + 1;
    const occurredAt = activityTimestamp(transaction);
    if (
      occurredAt &&
      (!item.lastActivityAt || occurredAt > item.lastActivityAt)
    ) {
      item.lastActivityAt = occurredAt;
    }
  }
  return items;
}

export async function loadUatMCardsDistributorActivity(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    requestId: string;
  }
): Promise<{
  connectionId: string;
  fetchedAt: string;
  items: UatMCardsDistributorActivity[];
}> {
  const connection = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const resolved = await resolveActiveProviderConnection(transaction, {
        connectionId: input.connectionId,
        operationKey: activityOperations.transactions.key,
      });
      if (resolved.environment !== 'uat') {
        throw new MCardsIntegrationInvariantError(
          'Distributor activity discovery is limited to UAT connections'
        );
      }
      return resolved;
    }
  );

  const { distributors } = await fetchAllMCardsDistributors({
    connection,
    requestId: input.requestId,
  });
  const cached = activityCache.get(connection.id);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      connectionId: connection.id,
      fetchedAt: cached.fetchedAt,
      items: cached.items,
    };
  }
  async function readTransactionPage(page: number) {
    const read = () =>
      executeProviderRead({
        context: {
          connection,
          correlationId: `${input.requestId}:transactions:${page}`,
        },
        operation: activityOperations.transactions,
        query: { page, per_page: 100 },
        maximumAttempts: 1,
      });
    try {
      return await read();
    } catch (error) {
      if (
        !(error instanceof MCardsProviderError) ||
        error.code !== 'rate_limited' ||
        error.evidence.rateLimit.retryAfterSeconds === null
      ) {
        throw error;
      }
      const retryAfterSeconds =
        error.evidence.rateLimit.retryAfterSeconds;
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          (retryAfterSeconds + 1) * 1_000
        )
      );
      return read();
    }
  }

  const firstPage = await readTransactionPage(1);
  const pageCount = Math.max(
    1,
    Math.ceil(firstPage.data.pagination.total_count / 100)
  );
  if (pageCount > 50) {
    throw new MCardsIntegrationInvariantError(
      'The UAT transaction feed exceeds the activity summary limit'
    );
  }
  const pages = [firstPage.data.transactions];
  let nextPage = 2;
  await Promise.all(
    Array.from({ length: Math.min(4, pageCount - 1) }, async () => {
      while (nextPage <= pageCount) {
        const page = nextPage;
        nextPage += 1;
        const result = await readTransactionPage(page);
        pages[page - 1] = result.data.transactions;
      }
    })
  );
  const transactions = pages.flat();
  const items = summarizeUatDistributorTransactions(
    distributors,
    transactions
  );

  const fetchedAt = new Date().toISOString();
  activityCache.set(connection.id, {
    expiresAt: Date.now() + activityCacheMilliseconds,
    fetchedAt,
    items,
  });
  return {
    connectionId: connection.id,
    fetchedAt,
    items,
  };
}
