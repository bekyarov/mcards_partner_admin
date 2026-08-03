import {
  and,
  asc,
  count,
  eq,
  ilike,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { featureCatalog } from '@/modules/program-config/infrastructure/db/schema';
import {
  isServerFeatureEnabled,
  type ServerFeatureFlag,
} from '@/platform/config/feature-flags';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  MCardsProviderError,
  type ProviderConnection,
  type ProviderRequestEvidence,
} from '../domain/provider-adapter';
import {
  adminFeatureCreateSchema,
  type AdminFeatureCreate,
} from '../domain/provider-feature-control';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import {
  providerCommandIntents,
  providerFeatureCatalogItems,
  providerFeatureCatalogLinks,
} from '../infrastructure/db/schema';
import { distributionOperations } from '../infrastructure/http/distribution-operations';
import { mensaAdminOperations } from '../infrastructure/http/mensa-admin-operations';
import {
  createMCardsProviderPorts,
  type MCardsProviderPorts,
} from '../infrastructure/http/provider-ports';
import { resolveActiveProviderConnection } from './connection-resolution';
import { commandResult } from './platform-admin-feature-control';

const featureCreateFlag =
  'mcards.commands.admin_feature_create' as const satisfies ServerFeatureFlag;
const catalogPageSize = 100;
const catalogPageLimit = 1_000;
const generatedFeaturePrefix = 'mcards.feature_';

type Dependencies = {
  ports?: MCardsProviderPorts;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
};

type ProviderFeature = Record<string, unknown> & {
  feature_uuid: string;
  display_title: string | null;
  display_subtitle?: string | null;
  display_description?: string | null;
  category?: string | null;
  type?: string | null;
  subtype?: string | null;
  status?: string | null;
  unrestricted?: boolean;
  sort_order?: number | null;
  display_icon_bg_color?: string | null;
};

export async function loadPlatformProviderFeatureCatalog(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    requestId: string;
    page?: number;
    perPage?: number;
    query?: string;
  }
) {
  const page = Math.max(1, input.page ?? 1);
  const perPage = Math.min(100, Math.max(1, input.perPage ?? 40));
  const query = input.query?.trim().slice(0, 160) ?? '';
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const search: SQL | undefined = query
        ? or(
            ilike(providerFeatureCatalogItems.displayTitle, `%${query}%`),
            ilike(providerFeatureCatalogItems.category, `%${query}%`),
            ilike(providerFeatureCatalogItems.providerType, `%${query}%`),
            ilike(providerFeatureCatalogItems.providerSubtype, `%${query}%`)
          )
        : undefined;
      const where = and(
        eq(providerFeatureCatalogItems.connectionId, input.connectionId),
        eq(providerFeatureCatalogItems.present, true),
        search
      );
      const [items, totals] = await Promise.all([
        transaction
          .select({
            id: providerFeatureCatalogItems.id,
            providerFeatureId:
              providerFeatureCatalogItems.providerFeatureExternalId,
            localFeatureKey: providerFeatureCatalogItems.localFeatureKey,
            displayTitle: providerFeatureCatalogItems.displayTitle,
            displaySubtitle: providerFeatureCatalogItems.displaySubtitle,
            displayDescription: providerFeatureCatalogItems.displayDescription,
            category: providerFeatureCatalogItems.category,
            providerType: providerFeatureCatalogItems.providerType,
            providerSubtype: providerFeatureCatalogItems.providerSubtype,
            providerStatus: providerFeatureCatalogItems.providerStatus,
            unrestricted: providerFeatureCatalogItems.unrestricted,
            sortOrder: providerFeatureCatalogItems.sortOrder,
            lastObservedAt: providerFeatureCatalogItems.lastObservedAt,
          })
          .from(providerFeatureCatalogItems)
          .where(where)
          .orderBy(
            asc(providerFeatureCatalogItems.category),
            asc(providerFeatureCatalogItems.displayTitle),
            asc(providerFeatureCatalogItems.providerFeatureExternalId)
          )
          .limit(perPage)
          .offset((page - 1) * perPage),
        transaction
          .select({ value: count() })
          .from(providerFeatureCatalogItems)
          .where(where),
      ]);
      return {
        connectionId: input.connectionId,
        items: items.map((item) => ({
          ...item,
          lastObservedAt: item.lastObservedAt.toISOString(),
        })),
        pagination: {
          page,
          perPage,
          totalCount: totals[0]?.value ?? 0,
        },
      };
    }
  );
}

export async function syncPlatformProviderFeatureCatalog(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    requestId: string;
  },
  dependencies: Pick<Dependencies, 'ports'> = {}
) {
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const connection = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    ({ transaction }) =>
      resolveActiveProviderConnection(transaction, {
        connectionId: input.connectionId,
        operationKey: distributionOperations.adminFeatures.key,
      })
  );
  const observed = await readAllAdminFeatures(
    ports,
    connection,
    input.requestId
  );
  const syncId = crypto.randomUUID();
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const persisted = await persistObservedProviderFeatures(transaction, {
        userId: input.userId,
        connectionId: input.connectionId,
        syncId,
        features: observed.features,
        retireMissing: true,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'external_connection',
        targetId: input.connectionId,
        action: 'mcards.provider_feature_catalog_synchronized',
        requestId: input.requestId,
        afterMetadata: {
          syncId,
          observedCount: observed.features.length,
          pageCount: observed.pageCount,
          retiredCount: persisted.retiredCount,
        },
      });
      return {
        connectionId: input.connectionId,
        syncId,
        observedCount: observed.features.length,
        pageCount: observed.pageCount,
        retiredCount: persisted.retiredCount,
        synchronizedAt: persisted.observedAt.toISOString(),
      };
    }
  );
}

export async function createPlatformProviderFeature(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    idempotencyKey: string;
    requestId: string;
    feature: AdminFeatureCreate;
  },
  dependencies: Dependencies = {}
) {
  const enabled =
    dependencies.flagEnabled?.(featureCreateFlag)
    ?? isServerFeatureEnabled(featureCreateFlag);
  if (!enabled) {
    throw new ProviderCommandInvariantError(
      'Admin feature creation is disabled',
      'provider_command_disabled'
    );
  }
  const feature = adminFeatureCreateSchema.parse(input.feature);
  const inputHash = await canonicalSha256({
    connectionId: input.connectionId,
    feature,
  });
  const prepared = await prepareCreateCommand(database, {
    ...input,
    feature,
    inputHash,
  });
  if (prepared.replay) {
    return createCommandResult(prepared.command);
  }
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  let writeResult: Awaited<ReturnType<typeof ports.admin.write>> | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = await ports.admin.write(mensaAdminOperations.createFeature, {
      connection: prepared.connection,
      correlationId: input.requestId,
      request: feature,
    });
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  const created = featureFromWriteResult(writeResult?.data);
  let readback: Awaited<ReturnType<typeof ports.admin.read>> | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (created) {
    try {
      readback = await ports.admin.read(distributionOperations.adminFeature, {
        connection: prepared.connection,
        correlationId: `${input.requestId}:readback`,
        pathParameters: { feature_uuid: created.feature_uuid },
      });
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }
  return finalizeCreateCommand(database, {
    ...input,
    commandId: prepared.command.id,
    writeResult,
    writeError,
    created,
    readback: readback?.data as ProviderFeature | undefined,
    readbackEvidence: readback?.evidence,
    readbackError,
  });
}

async function prepareCreateCommand(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    idempotencyKey: string;
    requestId: string;
    feature: AdminFeatureCreate;
    inputHash: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const connection = await resolveActiveProviderConnection(transaction, {
        connectionId: input.connectionId,
        operationKey: mensaAdminOperations.createFeature.key,
      });
      const existing = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(
              providerCommandIntents.operationKey,
              mensaAdminOperations.createFeature.key
            ),
            eq(providerCommandIntents.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].inputHash !== input.inputHash) {
          throw new ProviderCommandInvariantError(
            'The idempotency key is bound to a different feature creation',
            'provider_command_idempotency_conflict'
          );
        }
        return { replay: true as const, command: existing[0], connection };
      }
      const now = new Date();
      const rows = await transaction
        .insert(providerCommandIntents)
        .values({
          scopeType: 'platform',
          distributorOrganizationId: null,
          configurationVersionId: null,
          providerFeatureVersionId: null,
          providerWebhookVersionId: null,
          providerGatedIntentId: null,
          commandKind: 'admin_feature_create',
          operationKey: mensaAdminOperations.createFeature.key,
          flagKey: featureCreateFlag,
          aggregateType: 'admin_feature_creation',
          aggregateExternalId: input.idempotencyKey,
          idempotencyKey: input.idempotencyKey,
          inputHash: input.inputHash,
          safeInput: input.feature,
          status: 'dispatching',
          mappingSetId: null,
          connectionId: input.connectionId,
          dispatchCount: 1,
          reconciliationStatus: 'pending',
          createdAt: now,
          createdByUserId: input.userId,
          dispatchedAt: now,
          updatedAt: now,
        })
        .returning();
      const command = rows[0]!;
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: command.id,
        action: 'mcards.admin_feature_create_dispatched',
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          operationKey: command.operationKey,
          inputHash: input.inputHash,
          displayTitle: input.feature.display_title,
          dispatchCount: 1,
        },
      });
      return { replay: false as const, command, connection };
    }
  );
}

async function finalizeCreateCommand(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    requestId: string;
    commandId: string;
    writeResult: { data: unknown; evidence: ProviderRequestEvidence } | null;
    writeError: MCardsProviderError | null;
    created: ProviderFeature | null;
    readback?: ProviderFeature;
    readbackEvidence?: ProviderRequestEvidence;
    readbackError: MCardsProviderError | null;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const rows = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.id, input.commandId),
            eq(providerCommandIntents.connectionId, input.connectionId),
            eq(providerCommandIntents.commandKind, 'admin_feature_create')
          )
        )
        .limit(1)
        .for('update');
      const command = rows[0];
      if (!command) {
        throw new ProviderCommandInvariantError(
          'Provider command was not found',
          'provider_command_not_found'
        );
      }
      if (command.status !== 'dispatching') return createCommandResult(command);
      const completedAt = new Date();
      const observed = input.readback ?? input.created;
      const matched = Boolean(
        input.created
        && input.readback
        && input.created.feature_uuid.toLowerCase()
          === input.readback.feature_uuid.toLowerCase()
      );
      const definiteFailure = Boolean(
        input.writeError && isDefiniteWriteFailure(input.writeError)
      );
      const status = input.writeError
        ? definiteFailure
          ? ('failed' as const)
          : ('ambiguous' as const)
        : ('succeeded' as const);
      const reconciliationStatus = input.writeError
        ? definiteFailure
          ? ('not_started' as const)
          : ('manual_required' as const)
        : matched
          ? ('matched' as const)
          : input.readbackError
            ? ('manual_required' as const)
            : ('divergent' as const);
      let catalogItem: Awaited<ReturnType<typeof persistObservedProviderFeatures>>['items'][number] | null = null;
      if (observed) {
        const persisted = await persistObservedProviderFeatures(transaction, {
          userId: input.userId,
          connectionId: input.connectionId,
          syncId: crypto.randomUUID(),
          features: [observed],
          retireMissing: false,
          observedAt: completedAt,
        });
        catalogItem = persisted.items[0] ?? null;
      }
      await transaction
        .update(providerCommandIntents)
        .set({
          status,
          providerResponseHash: input.writeResult
            ? await canonicalSha256(input.writeResult.data)
            : null,
          safeProviderResult:
            (input.writeResult?.data as Record<string, unknown> | undefined)
            ?? null,
          errorCode:
            input.writeError?.code ?? input.readbackError?.code ?? null,
          requestEvidence:
            input.writeResult?.evidence ?? input.writeError?.evidence ?? null,
          reconciliationStatus,
          safeReadback: input.readback
            ? {
                data: input.readback,
                evidence: input.readbackEvidence
                  ? safeEvidence(input.readbackEvidence)
                  : null,
              }
            : null,
          completedAt,
          reconciledAt: matched ? completedAt : null,
          updatedAt: completedAt,
        })
        .where(eq(providerCommandIntents.id, command.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: command.id,
        action: `mcards.admin_feature_create_${status}`,
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          status,
          reconciliationStatus,
          providerFeatureId: observed?.feature_uuid ?? null,
          catalogItemId: catalogItem?.id ?? null,
          providerRequestId:
            input.writeResult?.evidence.providerRequestId
            ?? input.writeError?.evidence.providerRequestId
            ?? null,
        },
      });
      const updated = await transaction
        .select()
        .from(providerCommandIntents)
        .where(eq(providerCommandIntents.id, command.id))
        .limit(1);
      return {
        ...createCommandResult(updated[0]!),
        providerFeatureId: observed?.feature_uuid ?? null,
        catalogItemId: catalogItem?.id ?? null,
        featureKey: catalogItem?.localFeatureKey ?? null,
      };
    }
  );
}

async function readAllAdminFeatures(
  ports: MCardsProviderPorts,
  connection: ProviderConnection,
  requestId: string
) {
  const byId = new Map<string, ProviderFeature>();
  let page = 1;
  for (;;) {
    const response = await ports.admin.read(distributionOperations.adminFeatures, {
      connection,
      correlationId: `${requestId}:catalog:page:${page}`,
      query: { page, per_page: catalogPageSize },
    });
    for (const feature of response.data.features) {
      byId.set(feature.feature_uuid.toLowerCase(), feature as ProviderFeature);
    }
    if (byId.size >= response.data.pagination.total_count) break;
    page += 1;
    if (page > catalogPageLimit) {
      throw new ProviderCommandInvariantError(
        'Provider catalog pagination exceeded the safety limit',
        'provider_pagination_limit'
      );
    }
  }
  return { features: [...byId.values()], pageCount: page };
}

async function persistObservedProviderFeatures(
  transaction: DatabaseTransaction,
  input: {
    userId: string;
    connectionId: string;
    syncId: string;
    features: ProviderFeature[];
    retireMissing: boolean;
    observedAt?: Date;
  }
) {
  const observedAt = input.observedAt ?? new Date();
  const [existingLinks, existingItems] = await Promise.all([
    transaction
      .select({
        featureKey: providerFeatureCatalogLinks.featureKey,
        providerFeatureId:
          providerFeatureCatalogLinks.providerFeatureExternalId,
      })
      .from(providerFeatureCatalogLinks)
      .where(eq(providerFeatureCatalogLinks.connectionId, input.connectionId)),
    transaction
      .select({
        localFeatureKey: providerFeatureCatalogItems.localFeatureKey,
        providerFeatureId:
          providerFeatureCatalogItems.providerFeatureExternalId,
      })
      .from(providerFeatureCatalogItems)
      .where(eq(providerFeatureCatalogItems.connectionId, input.connectionId)),
  ]);
  const localKeyByProviderId = new Map(
    [...existingLinks, ...existingItems].map((item) => [
      item.providerFeatureId.toLowerCase(),
      item.featureKey ?? item.localFeatureKey,
    ])
  );
  const normalized = await Promise.all(
    input.features.map(async (feature) => {
      const providerFeatureId = feature.feature_uuid.toLowerCase();
      const localFeatureKey =
        localKeyByProviderId.get(providerFeatureId)
        ?? localFeatureKeyFor(providerFeatureId);
      const title =
        feature.display_title?.trim()
        || `mCards feature ${providerFeatureId.slice(0, 8)}`;
      const availability = providerAvailability(feature.status);
      return {
        feature,
        providerFeatureId,
        localFeatureKey,
        title,
        availability,
        metadataHash: await canonicalSha256(feature),
      };
    })
  );
  for (const batch of batches(normalized, 200)) {
    await transaction
      .insert(featureCatalog)
      .values(
        batch.map((item) => ({
          key: item.localFeatureKey,
          name: item.title,
          description: item.feature.display_description ?? null,
          category: item.feature.category?.trim() || 'mCards apps',
          surface: 'cardholder_app' as const,
          required: false,
          presentation: {
            ...(validColor(item.feature.display_icon_bg_color)
              ? { fallbackColor: item.feature.display_icon_bg_color! }
              : {}),
          },
          availability: item.availability,
          configurationSchemaVersion: 1,
          archivedAt: null,
          updatedAt: observedAt,
        }))
      )
      .onConflictDoUpdate({
        target: featureCatalog.key,
        set: {
          name: sql`excluded."name"`,
          description: sql`excluded."description"`,
          category: sql`excluded."category"`,
          surface: 'cardholder_app',
          presentation: sql`excluded."presentation"`,
          availability: sql`excluded."availability"`,
          archivedAt: null,
          updatedAt: observedAt,
        },
      });
    await transaction
      .insert(providerFeatureCatalogLinks)
      .values(
        batch.map((item) => ({
          connectionId: input.connectionId,
          featureKey: item.localFeatureKey,
          providerFeatureExternalId: item.providerFeatureId,
          status: item.availability === 'retired' ? 'retired' : 'active',
          lastObservedMetadata: item.feature,
          lastObservedAt: observedAt,
          createdByUserId: input.userId,
          updatedAt: observedAt,
          updatedByUserId: input.userId,
        }))
      )
      .onConflictDoUpdate({
        target: [
          providerFeatureCatalogLinks.connectionId,
          providerFeatureCatalogLinks.featureKey,
        ],
        set: {
          status: sql`excluded."status"`,
          lastObservedMetadata: sql`excluded."last_observed_metadata"`,
          lastObservedAt: observedAt,
          updatedAt: observedAt,
          updatedByUserId: input.userId,
        },
      });
    await transaction
      .insert(providerFeatureCatalogItems)
      .values(
        batch.map((item) => ({
          connectionId: input.connectionId,
          providerFeatureExternalId: item.providerFeatureId,
          localFeatureKey: item.localFeatureKey,
          displayTitle: item.title,
          displaySubtitle: item.feature.display_subtitle ?? null,
          displayDescription: item.feature.display_description ?? null,
          category: item.feature.category ?? null,
          providerType: item.feature.type ?? null,
          providerSubtype: item.feature.subtype ?? null,
          providerStatus: item.feature.status ?? null,
          unrestricted: item.feature.unrestricted ?? false,
          sortOrder: item.feature.sort_order ?? null,
          metadata: item.feature,
          metadataHash: item.metadataHash,
          present: true,
          lastSyncId: input.syncId,
          lastObservedAt: observedAt,
          unavailableAt: null,
          updatedAt: observedAt,
          updatedByUserId: input.userId,
        }))
      )
      .onConflictDoUpdate({
        target: [
          providerFeatureCatalogItems.connectionId,
          providerFeatureCatalogItems.providerFeatureExternalId,
        ],
        set: {
          localFeatureKey: sql`excluded."local_feature_key"`,
          displayTitle: sql`excluded."display_title"`,
          displaySubtitle: sql`excluded."display_subtitle"`,
          displayDescription: sql`excluded."display_description"`,
          category: sql`excluded."category"`,
          providerType: sql`excluded."provider_type"`,
          providerSubtype: sql`excluded."provider_subtype"`,
          providerStatus: sql`excluded."provider_status"`,
          unrestricted: sql`excluded."unrestricted"`,
          sortOrder: sql`excluded."sort_order"`,
          metadata: sql`excluded."metadata"`,
          metadataHash: sql`excluded."metadata_hash"`,
          present: true,
          lastSyncId: input.syncId,
          lastObservedAt: observedAt,
          unavailableAt: null,
          updatedAt: observedAt,
          updatedByUserId: input.userId,
        },
      });
  }
  let retiredCount = 0;
  if (input.retireMissing) {
    const retired = await transaction
      .update(providerFeatureCatalogItems)
      .set({
        present: false,
        unavailableAt: observedAt,
        updatedAt: observedAt,
        updatedByUserId: input.userId,
      })
      .where(
        and(
          eq(providerFeatureCatalogItems.connectionId, input.connectionId),
          ne(providerFeatureCatalogItems.lastSyncId, input.syncId),
          eq(providerFeatureCatalogItems.present, true)
        )
      )
      .returning({
        localFeatureKey: providerFeatureCatalogItems.localFeatureKey,
      });
    retiredCount = retired.length;
    if (retired.length) {
      const keys = retired.map((item) => item.localFeatureKey);
      await transaction
        .update(featureCatalog)
        .set({ availability: 'retired', updatedAt: observedAt })
        .where(sql`${featureCatalog.key} = any(${keys})`);
      await transaction
        .update(providerFeatureCatalogLinks)
        .set({
          status: 'unavailable',
          updatedAt: observedAt,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(providerFeatureCatalogLinks.connectionId, input.connectionId),
            sql`${providerFeatureCatalogLinks.featureKey} = any(${keys})`
          )
        );
    }
  }
  const itemIds = await transaction
    .select({
      id: providerFeatureCatalogItems.id,
      providerFeatureId:
        providerFeatureCatalogItems.providerFeatureExternalId,
      localFeatureKey: providerFeatureCatalogItems.localFeatureKey,
    })
    .from(providerFeatureCatalogItems)
    .where(
      and(
        eq(providerFeatureCatalogItems.connectionId, input.connectionId),
        eq(providerFeatureCatalogItems.lastSyncId, input.syncId)
      )
    );
  return { items: itemIds, retiredCount, observedAt };
}

function featureFromWriteResult(value: unknown): ProviderFeature | null {
  if (!value || typeof value !== 'object' || !('feature' in value)) return null;
  const feature = value.feature;
  if (
    !feature
    || typeof feature !== 'object'
    || !('feature_uuid' in feature)
    || typeof feature.feature_uuid !== 'string'
  ) return null;
  return feature as ProviderFeature;
}

function createCommandResult(
  command: typeof providerCommandIntents.$inferSelect
) {
  const result = commandResult(command);
  const created = featureFromWriteResult(command.safeProviderResult);
  return {
    ...result,
    providerFeatureId: created?.feature_uuid ?? null,
    catalogItemId: null,
    featureKey: created ? localFeatureKeyFor(created.feature_uuid) : null,
  };
}

export function localFeatureKeyFor(providerFeatureId: string) {
  const compact = providerFeatureId.toLowerCase().replaceAll('-', '');
  if (!/^[0-9a-f]{32}$/.test(compact)) {
    throw new ProviderCommandInvariantError(
      'Provider feature identity is invalid',
      'provider_feature_identity_invalid'
    );
  }
  return `${generatedFeaturePrefix}${compact}`;
}

function providerAvailability(status: string | null | undefined) {
  const normalized = status?.trim().toLowerCase();
  if (['retired', 'deleted', 'archived'].includes(normalized ?? '')) {
    return 'retired' as const;
  }
  if (!normalized || ['active', 'available', 'published', 'live'].includes(normalized)) {
    return 'available' as const;
  }
  return 'restricted' as const;
}

function validColor(value: string | null | undefined) {
  return Boolean(value && /^#[0-9a-f]{6}$/i.test(value));
}

function batches<T>(values: T[], size: number) {
  const result: T[][] = [];
  for (let offset = 0; offset < values.length; offset += size) {
    result.push(values.slice(offset, offset + size));
  }
  return result;
}

function safeEvidence(value: ProviderRequestEvidence) {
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

function isDefiniteWriteFailure(error: MCardsProviderError) {
  return [
    'operation_unavailable',
    'connection_unavailable',
    'mapping_unavailable',
    'mapping_connection_mismatch',
    'host_not_allowed',
    'credential_unavailable',
    'provider_authentication',
    'provider_authorization',
    'provider_not_found',
  ].includes(error.code);
}
