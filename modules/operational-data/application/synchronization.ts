import { and, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '@/lib/db';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import {
  cardsPaymentOperations,
  createMCardsProviderPorts,
  externalConnections,
  providerResourceLinks,
  type ProviderConnection,
} from '@/modules/integrations-mcards';
import { enqueueOutboxJob, type OutboxJobHandler } from '@/platform/jobs';
import { ingestProviderActivityFact } from './facts';
import {
  providerSyncRuns,
  providerSyncScopes,
} from '../infrastructure/db/schema';
import { OperationalDataInvariantError } from '../domain/activity';

const transactionOperationKey =
  cardsPaymentOperations.cardTransactions.key;

export async function scheduleDistributorTransactionSync(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const cards = await transaction
        .select({
          connectionId: providerResourceLinks.connectionId,
          cardId: providerResourceLinks.externalId,
        })
        .from(providerResourceLinks)
        .innerJoin(
          externalConnections,
          eq(externalConnections.id, providerResourceLinks.connectionId)
        )
        .where(
          and(
            eq(
              providerResourceLinks.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(providerResourceLinks.namespace, 'cards.cardholder_card'),
            eq(externalConnections.status, 'active')
          )
        );
      if (!cards.length) {
        throw new OperationalDataInvariantError(
          'mapped_card_sync_scope_required'
        );
      }
      const scopes = [];
      for (const card of cards) {
        const [scope] = await transaction
          .insert(providerSyncScopes)
          .values({
            distributorOrganizationId: input.distributorOrganizationId,
            connectionId: card.connectionId,
            operationKey: transactionOperationKey,
            resourceNamespace: 'cards.cardholder_card',
            resourceExternalId: card.cardId,
            pollingMode: 'updated_since',
          })
          .onConflictDoUpdate({
            target: [
              providerSyncScopes.distributorOrganizationId,
              providerSyncScopes.connectionId,
              providerSyncScopes.operationKey,
              providerSyncScopes.resourceNamespace,
              providerSyncScopes.resourceExternalId,
            ],
            set: { status: 'active', updatedAt: new Date() },
          })
          .returning({ id: providerSyncScopes.id });
        await enqueueOutboxJob(transaction, {
          type: 'mcards.transactions.sync',
          schemaVersion: 1,
          aggregateType: 'provider_sync_scope',
          aggregateId: scope.id,
          organizationId: input.distributorOrganizationId,
          payload: { scopeId: scope.id },
          idempotencyKey: `mcards.transactions.sync:${scope.id}:${input.requestId}`,
          maxAttempts: 8,
        });
        scopes.push(scope.id);
      }
      return { scheduled: scopes.length, scopeIds: scopes };
    }
  );
}

function boundedWindow(
  scope: typeof providerSyncScopes.$inferSelect,
  now: Date
) {
  const floor = new Date(now.valueOf() - scope.maxWindowSeconds * 1000);
  const requested = scope.watermark
    ? new Date(scope.watermark.valueOf() - scope.lookbackSeconds * 1000)
    : new Date(now.valueOf() - 7 * 24 * 60 * 60 * 1000);
  return { from: requested > floor ? requested : floor, to: now };
}

export async function executeTransactionSyncScope(
  database: Database,
  input: { scopeId: string; requestId: string; now?: Date }
) {
  const now = input.now ?? new Date();
  const [scope] = await database
    .select()
    .from(providerSyncScopes)
    .where(eq(providerSyncScopes.id, input.scopeId))
    .limit(1);
  if (!scope || scope.status !== 'active') {
    throw new OperationalDataInvariantError('sync_scope_unavailable');
  }
  const [connectionRow] = await database
    .select()
    .from(externalConnections)
    .where(
      and(
        eq(externalConnections.id, scope.connectionId),
        eq(externalConnections.status, 'active')
      )
    )
    .limit(1);
  if (!connectionRow) {
    throw new OperationalDataInvariantError('connection_unavailable');
  }
  const window = boundedWindow(scope, now);
  const [run] = await database
    .insert(providerSyncRuns)
    .values({
      scopeId: scope.id,
      requestId: input.requestId,
      cursorBefore: scope.cursor,
      watermarkBefore: scope.watermark,
      windowFrom: window.from,
      windowTo: window.to,
      coverageStatement:
        'Per-card updated_since polling with a bounded lookback; completeness is limited to the provider pages reached during this run.',
    })
    .returning();
  await database
    .update(providerSyncScopes)
    .set({ lastAttemptAt: now, updatedAt: now })
    .where(eq(providerSyncScopes.id, scope.id));
  const connection: ProviderConnection = {
    id: connectionRow.id,
    environment: connectionRow.environment,
    apiBaseUrl: connectionRow.apiBaseUrl,
    credentialReference: connectionRow.credentialReference,
    capabilities: connectionRow.capabilities,
  };
  let page = 1;
  let observedCount = 0;
  let insertedFactCount = 0;
  let projectionChangeCount = 0;
  let replayCount = 0;
  let latestWatermark = scope.watermark ?? window.from;
  let naturallyComplete = false;
  try {
    while (page <= scope.maxPagesPerRun) {
      const result = await createMCardsProviderPorts().cards.read(
        cardsPaymentOperations.cardTransactions,
        {
          connection,
          correlationId: `${input.requestId}:${page}`,
          pathParameters: {
            cardholder_card_uuid: scope.resourceExternalId,
          },
          query: {
            page,
            per_page: 100,
            start_date: window.from.toISOString(),
            end_date: window.to.toISOString(),
            updated_since: window.from.toISOString(),
            sort: 'updated_at',
          },
        }
      );
      const items = result.data.cardholder_card_transactions;
      observedCount += items.length;
      for (const item of items) {
        const updatedAt = new Date(item.updated_at);
        const ingestion = await ingestProviderActivityFact(database, {
          distributorOrganizationId: scope.distributorOrganizationId,
          connectionId: scope.connectionId,
          operationKey: scope.operationKey,
          providerResourceNamespace: scope.resourceNamespace,
          providerResourceId: scope.resourceExternalId,
          providerEventId: item.cardholder_card_transaction_uuid.toLowerCase(),
          versionKey: item.updated_at,
          occurredAt: new Date(item.created_at),
          providerUpdatedAt: updatedAt,
          observedAt: now,
          amount: String(item.total_amount),
          currency: null,
          safePayload: {
            transaction_title_present: Boolean(item.transaction_title),
          },
          syncRunId: run.id,
        });
        insertedFactCount += Number(ingestion.inserted);
        projectionChangeCount += Number(ingestion.projectionChanged);
        replayCount += Number(ingestion.replay);
        if (updatedAt > latestWatermark) latestWatermark = updatedAt;
      }
      page += 1;
      if (
        items.length < 100 ||
        result.data.pagination.page * result.data.pagination.per_page >=
          result.data.pagination.total_count
      ) {
        naturallyComplete = true;
        break;
      }
    }
    const completedAt = new Date();
    const status = naturallyComplete ? 'succeeded' : 'partial';
    const coverageStatement = naturallyComplete
      ? `Read ${page - 1} bounded page(s) for one mapped card through ${window.to.toISOString()}.`
      : `Stopped at the configured ${scope.maxPagesPerRun}-page safety bound; reconciliation is required.`;
    await database
      .update(providerSyncRuns)
      .set({
        status,
        watermarkAfter: latestWatermark,
        observedCount,
        insertedFactCount,
        projectionChangeCount,
        replayCount,
        pageCount: page - 1,
        coverageComplete: naturallyComplete,
        coverageStatement,
        completedAt,
      })
      .where(eq(providerSyncRuns.id, run.id));
    await database
      .update(providerSyncScopes)
      .set({
        watermark: latestWatermark,
        lastSuccessAt: completedAt,
        lastErrorCode: null,
        updatedAt: completedAt,
      })
      .where(eq(providerSyncScopes.id, scope.id));
    return {
      runId: run.id,
      status,
      observedCount,
      insertedFactCount,
      projectionChangeCount,
      replayCount,
      coverageComplete: naturallyComplete,
      coverageStatement,
    };
  } catch (error) {
    const completedAt = new Date();
    const errorCode =
      error instanceof Error ? error.name.slice(0, 100) : 'UnknownError';
    await database
      .update(providerSyncRuns)
      .set({
        status: 'failed',
        observedCount,
        insertedFactCount,
        projectionChangeCount,
        replayCount,
        pageCount: page - 1,
        coverageComplete: false,
        coverageStatement:
          'The provider read failed; no complete or zero-activity claim is made.',
        errorCode,
        completedAt,
      })
      .where(eq(providerSyncRuns.id, run.id));
    await database
      .update(providerSyncScopes)
      .set({
        lastFailureAt: completedAt,
        lastErrorCode: errorCode,
        updatedAt: completedAt,
      })
      .where(eq(providerSyncScopes.id, scope.id));
    throw error;
  }
}

const syncPayloadSchema = z.object({ scopeId: z.uuid() });

export function createTransactionSyncHandler(
  database: Database
): OutboxJobHandler {
  return async (job) => {
    const payload = syncPayloadSchema.parse(job.payload);
    if (job.schemaVersion !== 1 || payload.scopeId !== job.aggregateId) {
      throw new OperationalDataInvariantError('unsupported_sync_payload');
    }
    await executeTransactionSyncScope(database, {
      scopeId: payload.scopeId,
      requestId: job.id,
    });
    return { outcome: 'succeeded' };
  };
}

export async function loadPlatformSyncDiagnostics(
  database: Database,
  input: { userId: string; requestId: string }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const scopes = await transaction
        .select()
        .from(providerSyncScopes)
        .orderBy(
          sql`${providerSyncScopes.lastSuccessAt} desc nulls last`,
          providerSyncScopes.id
        )
        .limit(200);
      const scopeIds = scopes.map(({ id }) => id);
      const runs = scopeIds.length
        ? await transaction
            .select()
            .from(providerSyncRuns)
            .where(inArray(providerSyncRuns.scopeId, scopeIds))
            .orderBy(sql`${providerSyncRuns.startedAt} desc`)
            .limit(200)
        : [];
      return {
        generatedAt: new Date().toISOString(),
        scopes: scopes.map((scope) => ({
          ...scope,
          lagSeconds: scope.watermark
            ? Math.max(
                0,
                Math.floor(
                  (Date.now() - scope.watermark.valueOf()) / 1000
                )
              )
            : null,
        })),
        runs,
      };
    }
  );
}
