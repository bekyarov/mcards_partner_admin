import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  configurationRoots,
  configurationVersions,
  effectiveEntitlements,
  featureCatalog,
  publishedConfigurationProjections,
} from '@/modules/program-config/infrastructure/db/schema';
import {
  normalizeAppCompositionDocument,
  recomputeEffectiveEntitlements,
} from '@/modules/program-config';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  isServerFeatureEnabled,
  type ServerFeatureFlag,
} from '@/platform/config/feature-flags';
import {
  MCardsProviderError,
  type ProviderRequestEvidence,
  type ProviderResponse,
} from '../domain/provider-adapter';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import {
  externalConnections,
  providerCommandIntents,
  providerFeatureBundleProjections,
  providerFeatureCatalogLinks,
  providerFeatureReconciliationCards,
  providerFeatureReconciliations,
} from '../infrastructure/db/schema';
import { lyraHierarchyOperations } from '../infrastructure/http/lyra-operations';
import { mensaDistributorOperations } from '../infrastructure/http/mensa-operations';
import {
  createMCardsProviderPorts,
  type MCardsProviderPorts,
} from '../infrastructure/http/provider-ports';
import { resolveMappedProviderContext } from './connection-resolution';
import { assertProviderWritesAllowed } from './provider-write-guard';

const featureFlag =
  'mcards.commands.distributor_features' as const satisfies ServerFeatureFlag;

export type DistributorFeatureCommand =
  | { action: 'add'; featureKey: string; bundled?: boolean }
  | { action: 'add_many'; featureKeys: string[]; bundled: boolean }
  | { action: 'set_bundle'; featureKey: string; bundled: boolean }
  | { action: 'remove'; featureKey: string }
  | { action: 'reorder'; featureKeys: string[] };

type Dependencies = {
  ports?: MCardsProviderPorts;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
};

type LinkedFeature = {
  key: string;
  name: string;
  availability: string;
  providerFeatureId: string;
  entitled: boolean;
};

type FeatureState = {
  providerFeatureId: string;
  bundledFeatureId: string | null;
  bundled: boolean;
  sortOrder: number | null;
  safeState: Record<string, unknown>;
};

type FeatureAuthority = {
  distributorOrganizationId: string;
  mapped: Awaited<ReturnType<typeof resolveMappedProviderContext>>;
  cardId: string;
  cardIds: string[];
  configurationVersionId: string;
  configurationHash: string;
  desiredModules: Array<{
    key: string;
    installState: 'available' | 'preinstalled';
    order: number;
  }>;
  linkedFeatures: LinkedFeature[];
};

export async function mapProviderFeatureCatalogLink(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    featureKey: string;
    providerFeatureId: string;
    requestId: string;
  },
  dependencies: Pick<Dependencies, 'ports'> = {}
) {
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const prepared = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select({
          id: externalConnections.id,
          environment: externalConnections.environment,
          apiBaseUrl: externalConnections.apiBaseUrl,
          credentialReference: externalConnections.credentialReference,
          capabilities: externalConnections.capabilities,
          connectionStatus: externalConnections.status,
          featureAvailability: featureCatalog.availability,
        })
        .from(externalConnections)
        .innerJoin(featureCatalog, eq(featureCatalog.key, input.featureKey))
        .where(eq(externalConnections.id, input.connectionId))
        .limit(1);
      const row = rows[0];
      if (
        !row
        || row.connectionStatus !== 'active'
        || row.featureAvailability === 'retired'
      ) {
        throw new ProviderCommandInvariantError(
          'The connection or local feature is unavailable',
          'provider_feature_link_target_unavailable'
        );
      }
      return {
        connection: {
          id: row.id,
          environment: row.environment,
          apiBaseUrl: row.apiBaseUrl,
          credentialReference: row.credentialReference,
          capabilities: row.capabilities,
        },
      };
    }
  );
  const provider = await ports.distributors.read(
    lyraHierarchyOperations.feature,
    {
      connection: prepared.connection,
      correlationId: input.requestId,
      pathParameters: { feature_uuid: input.providerFeatureId },
    }
  );
  if (
    provider.data.feature.feature_uuid.toLowerCase()
    !== input.providerFeatureId.toLowerCase()
  ) {
    throw new ProviderCommandInvariantError(
      'The provider returned a different feature identity',
      'provider_feature_identity_mismatch'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const existing = await transaction
        .select()
        .from(providerFeatureCatalogLinks)
        .where(
          and(
            eq(providerFeatureCatalogLinks.connectionId, input.connectionId),
            eq(providerFeatureCatalogLinks.featureKey, input.featureKey)
          )
        )
        .limit(1);
      if (
        existing[0]
        && existing[0].providerFeatureExternalId
          !== input.providerFeatureId.toLowerCase()
      ) {
        throw new ProviderCommandInvariantError(
          'The local feature is already bound to a different provider identity',
          'provider_feature_link_identity_conflict'
        );
      }
      const now = new Date();
      await transaction
        .insert(providerFeatureCatalogLinks)
        .values({
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          providerFeatureExternalId: input.providerFeatureId.toLowerCase(),
          status: 'active',
          lastObservedMetadata: provider.data.feature,
          lastObservedAt: now,
          createdAt: now,
          createdByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .onConflictDoUpdate({
          target: [
            providerFeatureCatalogLinks.connectionId,
            providerFeatureCatalogLinks.featureKey,
          ],
          set: {
            status: 'active',
            lastObservedMetadata: provider.data.feature,
            lastObservedAt: now,
            updatedAt: now,
            updatedByUserId: input.userId,
          },
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_feature_catalog_link',
        targetId: input.providerFeatureId,
        action: existing[0]
          ? 'mcards.provider_feature_link_refreshed'
          : 'mcards.provider_feature_link_created',
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          featureKey: input.featureKey,
          providerFeatureId: input.providerFeatureId,
        },
      });
      return {
        connectionId: input.connectionId,
        featureKey: input.featureKey,
        providerFeatureId: input.providerFeatureId.toLowerCase(),
        status: 'active' as const,
      };
    }
  );
}

export async function loadDistributorFeatureBundle(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
  },
  dependencies: Pick<Dependencies, 'ports'> = {}
) {
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const authority = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.read',
      requestId: input.requestId,
    },
    ({ transaction }) =>
      loadFeatureAuthority(transaction, input.distributorOrganizationId)
  );
  const [catalog, ...cardResponses] = await Promise.all([
    readAllProviderFeatures(ports, authority, input.requestId),
    ...authority.cardIds.map((cardId) =>
      readCurrentBundle(
        ports,
        { ...authority, cardId },
        `${input.requestId}:card:${cardId}`
      )
    ),
  ]);
  const current = cardResponses[0]!;
  const states = extractFeatureStates(current.data.card_features);
  await Promise.all(
    cardResponses.map((response, index) => {
      const cardAuthority = {
        ...authority,
        cardId: authority.cardIds[index]!,
      };
      return persistFeatureProjections(
        database,
        input,
        cardAuthority,
        extractFeatureStates(response.data.card_features),
        response.evidence
      );
    })
  );
  const linkedByProviderId = new Map(
    authority.linkedFeatures.map((feature) => [
      feature.providerFeatureId.toLowerCase(),
      feature,
    ])
  );
  return {
    cardId: authority.cardId,
    cardIds: authority.cardIds,
    cards: cardResponses.map((response, index) => ({
      cardId: authority.cardIds[index]!,
      assignedFeatureCount: extractFeatureStates(response.data.card_features)
        .size,
      observedAt: response.evidence.succeededAt,
      evidence: safeEvidence(response.evidence),
    })),
    configurationVersionId: authority.configurationVersionId,
    desiredModules: authority.desiredModules,
    catalog: catalog.data.features.map((providerFeature) => {
      const linked = linkedByProviderId.get(
        providerFeature.feature_uuid.toLowerCase()
      );
      const state = states.get(providerFeature.feature_uuid.toLowerCase());
      const desired = linked
        ? authority.desiredModules.find(({ key }) => key === linked.key)
        : null;
      return {
        featureKey: linked?.key ?? null,
        providerFeatureId: providerFeature.feature_uuid.toLowerCase(),
        title: providerFeature.display_title,
        subtitle: providerFeature.display_subtitle ?? null,
        description: providerFeature.display_description ?? null,
        category: providerFeature.category ?? null,
        unrestricted: providerFeature.unrestricted,
        supported: Boolean(linked),
        entitled: linked?.entitled ?? false,
        localAvailability: linked?.availability ?? null,
        desiredState: desired?.installState ?? ('hidden' as const),
        desiredEnabled:
          desired ? desired.installState === 'preinstalled' : null,
        desiredOrder: desired?.order ?? null,
        assigned: Boolean(state?.bundledFeatureId),
        bundled: state?.bundled ?? false,
        sortOrder: state?.sortOrder ?? null,
      };
    }),
    evidence: [safeEvidence(catalog.evidence), safeEvidence(current.evidence)],
  };
}

export async function executeDistributorFeatureCommand(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    /** Internal orchestration scope; browser routes never accept this ID. */
    distributorCardExternalId?: string;
    idempotencyKey: string;
    requestId: string;
    command: DistributorFeatureCommand;
  },
  dependencies: Dependencies = {}
) {
  const flagEnabled =
    dependencies.flagEnabled ?? ((flag) => isServerFeatureEnabled(flag));
  if (!flagEnabled(featureFlag)) {
    throw new ProviderCommandInvariantError(
      'Distributor feature commands are disabled',
      'provider_command_disabled'
    );
  }
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const authority = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      await assertProviderWritesAllowed(
        transaction,
        input.distributorOrganizationId
      );
      return loadFeatureAuthority(
        transaction,
        input.distributorOrganizationId,
        input.distributorCardExternalId
      );
    }
  );
  validateDesiredFeatureCommand(authority, input.command);
  await verifyProviderFeatureAvailability(
    ports,
    authority,
    input.command,
    input.requestId
  );
  const preflight = await readCurrentBundle(ports, authority, input.requestId);
  const currentStates = extractFeatureStates(preflight.data.card_features);
  const plan = buildCommandPlan(authority, input.command, currentStates);
  const inputHash = await canonicalSha256({
    distributorOrganizationId: input.distributorOrganizationId,
    cardId: authority.cardId,
    configurationVersionId: authority.configurationVersionId,
    configurationHash: authority.configurationHash,
    command: input.command,
    providerRequest: plan.providerRequest,
    current: [...currentStates.values()].sort((left, right) =>
      left.providerFeatureId.localeCompare(right.providerFeatureId)
    ),
  });
  const prepared = await persistFeatureCommandIntent(database, {
    ...input,
    authority,
    plan,
    inputHash,
    preflight,
  });
  if (prepared.replay) return commandResult(prepared.command);
  if (plan.noop) return commandResult(prepared.command);

  let writeResult: ProviderResponse<unknown> | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = await dispatchFeatureWrite(
      ports,
      authority,
      plan,
      input.requestId
    );
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  let readback: ProviderResponse<{
    card_features: Record<string, unknown>[];
    pagination: Record<string, unknown>;
  }> | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (!writeError || !isDefiniteWriteFailure(writeError)) {
    try {
      readback = await readCurrentBundle(
        ports,
        authority,
        `${input.requestId}:readback`
      );
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }
  return finalizeFeatureCommand(database, {
    ...input,
    authority,
    plan,
    commandId: prepared.command.id,
    writeResult,
    writeError,
    readback,
    readbackError,
  });
}

/**
 * Product-level reconciliation for the published Distributor-wide policy.
 * Each mapped card receives the same deterministic child plan. Bulk adds are
 * grouped by provider `bundled` state; transitions and cleanup retain the
 * existing one-attempt command evidence and can be safely resumed.
 */
export async function reconcileDistributorFeatureBundle(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  const flagEnabled =
    dependencies.flagEnabled ?? ((flag) => isServerFeatureEnabled(flag));
  if (!flagEnabled(featureFlag)) {
    throw new ProviderCommandInvariantError(
      'Distributor feature commands are disabled',
      'provider_command_disabled'
    );
  }
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const authority = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      await assertProviderWritesAllowed(
        transaction,
        input.distributorOrganizationId
      );
      return loadFeatureAuthority(
        transaction,
        input.distributorOrganizationId
      );
    }
  );
  const desiredByKey = new Map(
    authority.desiredModules
      .map((module) => {
        const feature = authority.linkedFeatures.find(
          ({ key }) => key === module.key
        );
        return feature?.entitled ? [module.key, module] as const : null;
      })
      .filter(
        (entry): entry is readonly [
          string,
          FeatureAuthority['desiredModules'][number],
        ] => Boolean(entry)
      )
  );
  const mappedCardIds = [...authority.cardIds].sort();
  const parentInputHash = await canonicalSha256({
    distributorOrganizationId: input.distributorOrganizationId,
    mappingSetId: authority.mapped.mappingSetId,
    mappingRevision: authority.mapped.mappingSetVersion,
    connectionId: authority.mapped.connection.id,
    configurationVersionId: authority.configurationVersionId,
    configurationHash: authority.configurationHash,
    mappedCardIds,
    desiredModules: authority.desiredModules,
  });
  let persisted = await loadFeatureReconciliation(database, {
    ...input,
    inputHash: parentInputHash,
  });
  if (!persisted) {
    const plans = await Promise.all(
      mappedCardIds.map(async (cardId) => {
        const current = await readCurrentBundle(
          ports,
          { ...authority, cardId },
          `${input.requestId}:plan:${cardId}`
        );
        const commands = buildReconciliationCommands(
          authority,
          desiredByKey,
          extractFeatureStates(current.data.card_features)
        );
        return {
          cardId,
          commands,
          planHash: await canonicalSha256(commands),
          evidence: safeEvidence(current.evidence),
        };
      })
    );
    persisted = await createFeatureReconciliation(database, {
      ...input,
      authority,
      inputHash: parentInputHash,
      plans,
    });
  }
  if (persisted.parent.status === 'reconciled') {
    return featureReconciliationResult(persisted.parent, persisted.cards);
  }

  const cardResults = [];
  for (const card of persisted.cards) {
    if (card.status === 'reconciled') {
      cardResults.push({
        cardId: card.distributorCardExternalId,
        status: card.status,
        commandIds: card.commandIds,
        commands: [],
      });
      continue;
    }
    const commands = card.plan as unknown as DistributorFeatureCommand[];
    await markFeatureReconciliationCardRunning(database, {
      ...input,
      reconciliationId: persisted.parent.id,
      cardId: card.distributorCardExternalId,
    });
    const results = [];
    let failure: { code: string; detail: string } | null = null;
    for (const [index, command] of commands.entries()) {
      const childHash = await canonicalSha256({
        parentIdempotencyKey: input.idempotencyKey,
        cardId: card.distributorCardExternalId,
        index,
        command,
      });
      try {
        const result = await executeDistributorFeatureCommand(
          database,
          {
            userId: input.userId,
            distributorOrganizationId: input.distributorOrganizationId,
            distributorCardExternalId: card.distributorCardExternalId,
            idempotencyKey: uuidFromSha256(childHash),
            requestId: `${input.requestId}:card:${card.distributorCardExternalId}:step:${index}`,
            command,
          },
          { ports, flagEnabled }
        );
        results.push(result);
        await recordFeatureReconciliationStep(database, {
          ...input,
          reconciliationId: persisted.parent.id,
          cardId: card.distributorCardExternalId,
          commandId: result.commandId,
          completedSteps: index + 1,
          result,
        });
        if (result.reconciliationStatus !== 'matched') {
          failure = {
            code: result.status === 'ambiguous'
              ? 'provider_command_ambiguous'
              : 'provider_command_divergent',
            detail: 'Authoritative provider read-back did not match the desired card state.',
          };
          break;
        }
      } catch (error) {
        failure = {
          code: error instanceof Error ? error.name : 'UnknownError',
          detail: 'A card reconciliation command could not be completed.',
        };
        break;
      }
    }
    const status = failure ? 'action_required' as const : 'reconciled' as const;
    const updated = await completeFeatureReconciliationCard(database, {
      ...input,
      reconciliationId: persisted.parent.id,
      cardId: card.distributorCardExternalId,
      status,
      commandIds: results.map(({ commandId }) => commandId),
      completedSteps: results.length,
      failure,
    });
    cardResults.push({
      cardId: card.distributorCardExternalId,
      status,
      commandIds: updated.commandIds,
      commands: results,
    });
  }
  const finalized = await finalizeFeatureReconciliation(database, {
    ...input,
    reconciliationId: persisted.parent.id,
  });
  return {
    reconciliationId: persisted.parent.id,
    distributorOrganizationId: input.distributorOrganizationId,
    configurationVersionId: authority.configurationVersionId,
    mappedCardCount: authority.cardIds.length,
    status: finalized.parent.status === 'reconciled'
      ? ('reconciled' as const)
      : ('action_required' as const),
    cards: cardResults,
  };
}

function buildReconciliationCommands(
  authority: FeatureAuthority,
  desiredByKey: ReadonlyMap<
    string,
    FeatureAuthority['desiredModules'][number]
  >,
  states: ReadonlyMap<string, FeatureState>
) {
  const commands: DistributorFeatureCommand[] = [];
  for (const installState of ['available', 'preinstalled'] as const) {
    const featureKeys = [...desiredByKey.values()]
      .filter((module) => module.installState === installState)
      .filter((module) => {
        const feature = requireLinkedFeature(authority, module.key);
        return !states.get(feature.providerFeatureId.toLowerCase())
          ?.bundledFeatureId;
      })
      .sort(
        (left, right) =>
          left.order - right.order || left.key.localeCompare(right.key)
      )
      .map(({ key }) => key);
    if (featureKeys.length > 0) {
      commands.push({
        action: 'add_many',
        featureKeys,
        bundled: installState === 'preinstalled',
      });
    }
  }
  const linkedByProviderId = new Map(
    authority.linkedFeatures.map((feature) => [
      feature.providerFeatureId.toLowerCase(),
      feature,
    ])
  );
  const removals: DistributorFeatureCommand[] = [];
  for (const state of [...states.values()].sort((left, right) =>
    left.providerFeatureId.localeCompare(right.providerFeatureId)
  )) {
    if (!state.bundledFeatureId) continue;
    const feature = linkedByProviderId.get(state.providerFeatureId);
    if (!feature) continue;
    const desired = desiredByKey.get(feature.key);
    if (!desired) {
      removals.push({ action: 'remove', featureKey: feature.key });
    } else if (state.bundled !== (desired.installState === 'preinstalled')) {
      commands.push({
        action: 'set_bundle',
        featureKey: feature.key,
        bundled: desired.installState === 'preinstalled',
      });
    }
  }
  commands.push(...removals);
  commands.push({
    action: 'reorder',
    featureKeys: [...desiredByKey.values()]
      .filter(({ installState }) => installState === 'preinstalled')
      .sort(
        (left, right) =>
          left.order - right.order || left.key.localeCompare(right.key)
      )
      .map(({ key }) => key),
  });
  return commands;
}

type ReconciliationPlan = {
  cardId: string;
  commands: DistributorFeatureCommand[];
  planHash: string;
  evidence: Record<string, unknown>;
};

async function loadFeatureReconciliation(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    idempotencyKey: string;
    inputHash: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const parents = await transaction
        .select()
        .from(providerFeatureReconciliations)
        .where(
          and(
            eq(
              providerFeatureReconciliations.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(
              providerFeatureReconciliations.idempotencyKey,
              input.idempotencyKey
            )
          )
        )
        .limit(1);
      const parent = parents[0];
      if (!parent) return null;
      if (parent.inputHash !== input.inputHash) {
        throw new ProviderCommandInvariantError(
          'The reconciliation idempotency key is bound to different authority',
          'provider_command_idempotency_conflict'
        );
      }
      const cards = await transaction
        .select()
        .from(providerFeatureReconciliationCards)
        .where(
          eq(providerFeatureReconciliationCards.reconciliationId, parent.id)
        );
      return { parent, cards };
    }
  );
}

async function createFeatureReconciliation(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    idempotencyKey: string;
    inputHash: string;
    requestId: string;
    authority: FeatureAuthority;
    plans: ReconciliationPlan[];
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await assertProviderWritesAllowed(
        transaction,
        input.distributorOrganizationId
      );
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`${input.distributorOrganizationId}:${input.idempotencyKey}`}, 0))`
      );
      const existing = await transaction
        .select()
        .from(providerFeatureReconciliations)
        .where(
          and(
            eq(
              providerFeatureReconciliations.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(
              providerFeatureReconciliations.idempotencyKey,
              input.idempotencyKey
            )
          )
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].inputHash !== input.inputHash) {
          throw new ProviderCommandInvariantError(
            'The reconciliation idempotency key is bound to different authority',
            'provider_command_idempotency_conflict'
          );
        }
        const cards = await transaction
          .select()
          .from(providerFeatureReconciliationCards)
          .where(
            eq(
              providerFeatureReconciliationCards.reconciliationId,
              existing[0].id
            )
          );
        return { parent: existing[0], cards };
      }
      const now = new Date();
      const parents = await transaction
        .insert(providerFeatureReconciliations)
        .values({
          distributorOrganizationId: input.distributorOrganizationId,
          mappingSetId: input.authority.mapped.mappingSetId,
          connectionId: input.authority.mapped.connection.id,
          configurationVersionId: input.authority.configurationVersionId,
          configurationHash: input.authority.configurationHash,
          mappingRevision: input.authority.mapped.mappingSetVersion,
          mappedCardIds: input.plans.map(({ cardId }) => cardId),
          desiredModules: input.authority.desiredModules,
          idempotencyKey: input.idempotencyKey,
          inputHash: input.inputHash,
          status: 'running',
          totalCards: input.plans.length,
          completedCards: 0,
          createdAt: now,
          createdByUserId: input.userId,
          startedAt: now,
          updatedAt: now,
        })
        .returning();
      const parent = parents[0]!;
      const cards = await transaction
        .insert(providerFeatureReconciliationCards)
        .values(
          input.plans.map((plan) => ({
            reconciliationId: parent.id,
            distributorCardExternalId: plan.cardId,
            plan: plan.commands as unknown as Record<string, unknown>[],
            planHash: plan.planHash,
            status: 'pending' as const,
            safeEvidence: { preflight: plan.evidence },
            updatedAt: now,
          }))
        )
        .returning();
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_feature_reconciliation',
        targetId: parent.id,
        action: 'mcards.distributor_feature_reconciliation_started',
        requestId: input.requestId,
        afterMetadata: {
          configurationVersionId: parent.configurationVersionId,
          mappingSetId: parent.mappingSetId,
          mappingRevision: parent.mappingRevision,
          mappedCardCount: parent.totalCards,
          inputHash: parent.inputHash,
        },
      });
      return { parent, cards };
    }
  );
}

async function markFeatureReconciliationCardRunning(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    reconciliationId: string;
    cardId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    ({ transaction }) => transaction
      .update(providerFeatureReconciliationCards)
      .set({ status: 'running', startedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(
            providerFeatureReconciliationCards.reconciliationId,
            input.reconciliationId
          ),
          eq(
            providerFeatureReconciliationCards.distributorCardExternalId,
            input.cardId
          )
        )
      )
  );
}

async function recordFeatureReconciliationStep(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    reconciliationId: string;
    cardId: string;
    commandId: string;
    completedSteps: number;
    result: {
      commandId: string;
      status: string;
      reconciliationStatus: string;
      operationKey: string;
      providerRequestId: string | null;
    };
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select({ commandIds: providerFeatureReconciliationCards.commandIds })
        .from(providerFeatureReconciliationCards)
        .where(
          and(
            eq(
              providerFeatureReconciliationCards.reconciliationId,
              input.reconciliationId
            ),
            eq(
              providerFeatureReconciliationCards.distributorCardExternalId,
              input.cardId
            )
          )
        )
        .limit(1)
        .for('update');
      const commandIds = [...new Set([...(rows[0]?.commandIds ?? []), input.commandId])];
      await transaction
        .update(providerFeatureReconciliationCards)
        .set({
          commandIds,
          completedSteps: input.completedSteps,
          safeEvidence: { latestCommand: input.result },
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(
              providerFeatureReconciliationCards.reconciliationId,
              input.reconciliationId
            ),
            eq(
              providerFeatureReconciliationCards.distributorCardExternalId,
              input.cardId
            )
          )
        );
    }
  );
}

async function completeFeatureReconciliationCard(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    reconciliationId: string;
    cardId: string;
    status: 'reconciled' | 'action_required';
    commandIds: string[];
    completedSteps: number;
    failure: { code: string; detail: string } | null;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const current = await transaction
        .select({ commandIds: providerFeatureReconciliationCards.commandIds })
        .from(providerFeatureReconciliationCards)
        .where(
          and(
            eq(
              providerFeatureReconciliationCards.reconciliationId,
              input.reconciliationId
            ),
            eq(
              providerFeatureReconciliationCards.distributorCardExternalId,
              input.cardId
            )
          )
        )
        .limit(1)
        .for('update');
      const rows = await transaction
        .update(providerFeatureReconciliationCards)
        .set({
          status: input.status,
          commandIds: [...new Set([...(current[0]?.commandIds ?? []), ...input.commandIds])],
          completedSteps: input.completedSteps,
          lastErrorCode: input.failure?.code ?? null,
          lastErrorDetail: input.failure?.detail ?? null,
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(
              providerFeatureReconciliationCards.reconciliationId,
              input.reconciliationId
            ),
            eq(
              providerFeatureReconciliationCards.distributorCardExternalId,
              input.cardId
            )
          )
        )
        .returning();
      if (!rows[0]) throw new ProviderCommandInvariantError(
        'The reconciliation card plan is unavailable',
        'provider_feature_reconciliation_not_found'
      );
      return rows[0];
    }
  );
}

async function finalizeFeatureReconciliation(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    reconciliationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const parents = await transaction
        .select()
        .from(providerFeatureReconciliations)
        .where(eq(providerFeatureReconciliations.id, input.reconciliationId))
        .limit(1)
        .for('update');
      const parent = parents[0];
      if (!parent) throw new ProviderCommandInvariantError(
        'The feature reconciliation is unavailable',
        'provider_feature_reconciliation_not_found'
      );
      const cards = await transaction
        .select()
        .from(providerFeatureReconciliationCards)
        .where(
          eq(
            providerFeatureReconciliationCards.reconciliationId,
            input.reconciliationId
          )
        );
      const completedCards = cards.filter(
        ({ status }) => status === 'reconciled'
      ).length;
      const ambiguous = cards.some(
        ({ lastErrorCode }) => lastErrorCode === 'provider_command_ambiguous'
      );
      const status = completedCards === cards.length
        ? ('reconciled' as const)
        : ambiguous
          ? ('ambiguous' as const)
          : completedCards > 0
            ? ('partial' as const)
            : ('failed' as const);
      const firstFailure = cards.find(({ status: childStatus }) =>
        childStatus !== 'reconciled'
      );
      const now = new Date();
      const updated = await transaction
        .update(providerFeatureReconciliations)
        .set({
          status,
          completedCards,
          lastErrorCode: firstFailure?.lastErrorCode ?? null,
          lastErrorDetail: firstFailure?.lastErrorDetail ?? null,
          completedAt: status === 'reconciled' ? now : null,
          updatedAt: now,
        })
        .where(eq(providerFeatureReconciliations.id, parent.id))
        .returning();
      if (status === 'reconciled') {
        const evidence = JSON.stringify({
          reconciliationId: parent.id,
          configurationVersionId: parent.configurationVersionId,
          mappingSetId: parent.mappingSetId,
          mappedCardIds: parent.mappedCardIds,
          completedAt: now.toISOString(),
        });
        await transaction.execute(sql`
          select "internal"."complete_agency_feature_card_reconciliation"(
            ${input.distributorOrganizationId}::uuid,
            ${input.userId}::uuid,
            ${evidence}::jsonb
          )
        `);
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_feature_reconciliation',
        targetId: parent.id,
        action: `mcards.distributor_feature_reconciliation_${status}`,
        requestId: input.requestId,
        afterMetadata: {
          status,
          completedCards,
          totalCards: cards.length,
          configurationVersionId: parent.configurationVersionId,
        },
      });
      return { parent: updated[0]!, cards };
    }
  );
}

function featureReconciliationResult(
  parent: typeof providerFeatureReconciliations.$inferSelect,
  cards: Array<typeof providerFeatureReconciliationCards.$inferSelect>
) {
  return {
    reconciliationId: parent.id,
    distributorOrganizationId: parent.distributorOrganizationId,
    configurationVersionId: parent.configurationVersionId,
    mappedCardCount: parent.totalCards,
    status: parent.status === 'reconciled'
      ? ('reconciled' as const)
      : ('action_required' as const),
    cards: cards.map((card) => ({
      cardId: card.distributorCardExternalId,
      status: card.status,
      commandIds: card.commandIds,
      commands: [],
    })),
  };
}

function uuidFromSha256(hash: string) {
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    hash.slice(12, 16),
    hash.slice(16, 20),
    hash.slice(20, 32),
  ].join('-');
}

async function loadFeatureAuthority(
  transaction: DatabaseTransaction,
  distributorOrganizationId: string,
  requestedCardId?: string
): Promise<FeatureAuthority> {
  const mapped = await resolveMappedProviderContext(transaction, {
    distributorOrganizationId,
    operationKey: lyraHierarchyOperations.programFeatures.key,
    requiredResources: ['distributor_card'],
  });
  const cardIds = [...(mapped.resources.get('distributor_card') ?? [])];
  if (cardIds.length === 0) {
    throw new ProviderCommandInvariantError(
      'A mapped Distributor card is required',
      'provider_command_mapping_required'
    );
  }
  const cardId = requestedCardId ?? cardIds[0]!;
  if (!cardIds.includes(cardId)) {
    throw new ProviderCommandInvariantError(
      'The Distributor card is not part of the active reviewed mapping',
      'provider_command_mapping_required'
    );
  }
  const configurations = await transaction
    .select({
      versionId: configurationVersions.id,
      schemaVersion: configurationVersions.schemaVersion,
      contentHash: configurationVersions.contentHash,
      document: configurationVersions.document,
    })
    .from(configurationRoots)
    .innerJoin(
      publishedConfigurationProjections,
      eq(publishedConfigurationProjections.rootId, configurationRoots.id)
    )
    .innerJoin(
      configurationVersions,
      eq(
        configurationVersions.id,
        publishedConfigurationProjections.versionId
      )
    )
    .where(
      and(
        eq(
          configurationRoots.distributorOrganizationId,
          distributorOrganizationId
        ),
        eq(configurationRoots.kind, 'app_composition')
      )
    )
    .limit(1);
  const configuration = configurations[0];
  if (!configuration) {
    throw new ProviderCommandInvariantError(
      'Published app composition is required',
      'provider_command_configuration_required'
    );
  }
  const document = normalizeAppCompositionDocument(
    configuration.schemaVersion,
    configuration.document
  );
  const links = await transaction
    .select({
      key: providerFeatureCatalogLinks.featureKey,
      providerFeatureId:
        providerFeatureCatalogLinks.providerFeatureExternalId,
      name: featureCatalog.name,
      availability: featureCatalog.availability,
    })
    .from(providerFeatureCatalogLinks)
    .innerJoin(
      featureCatalog,
      eq(featureCatalog.key, providerFeatureCatalogLinks.featureKey)
    )
    .where(
      and(
        eq(providerFeatureCatalogLinks.connectionId, mapped.connection.id),
        eq(providerFeatureCatalogLinks.status, 'active')
      )
    );
  const entitlementKeys = [
    'configuration.app_composition',
    ...links.map(({ key }) => key),
  ];
  await recomputeEffectiveEntitlements(transaction, {
    subjectOrganizationId: distributorOrganizationId,
    featureKeys: entitlementKeys,
  });
  const entitlements = await transaction
      .select({
        featureKey: effectiveEntitlements.featureKey,
        status: effectiveEntitlements.status,
      })
      .from(effectiveEntitlements)
      .where(
        and(
          eq(
            effectiveEntitlements.subjectOrganizationId,
            distributorOrganizationId
          ),
          inArray(
            effectiveEntitlements.featureKey,
            entitlementKeys
          )
        )
      );
  if (
    entitlements.find(
      ({ featureKey }) => featureKey === 'configuration.app_composition'
    )?.status !== 'entitled'
  ) {
    throw new ProviderCommandInvariantError(
      'Published app composition is no longer entitled',
      'provider_command_not_entitled'
    );
  }
  return {
    distributorOrganizationId,
    mapped,
    cardId,
    cardIds,
    configurationVersionId: configuration.versionId,
    configurationHash: configuration.contentHash,
    desiredModules: document.modules
      .map(({ key, installState, order }) => ({ key, installState, order }))
      .sort(
        (left, right) =>
          left.order - right.order || left.key.localeCompare(right.key)
      ),
    linkedFeatures: links.map((link) => ({
      ...link,
      entitled:
        entitlements.find(({ featureKey }) => featureKey === link.key)?.status
        === 'entitled',
    })),
  };
}

function validateDesiredFeatureCommand(
  authority: FeatureAuthority,
  command: DistributorFeatureCommand
) {
  const requestedKeys =
    command.action === 'reorder' || command.action === 'add_many'
      ? command.featureKeys
      : [command.featureKey];
  if (new Set(requestedKeys).size !== requestedKeys.length) {
    throw new ProviderCommandInvariantError(
      'Feature command contains duplicate keys',
      'provider_feature_duplicate_key'
    );
  }
  for (const key of requestedKeys) {
    const linked = authority.linkedFeatures.find((feature) => feature.key === key);
    if (!linked || linked.availability === 'retired') {
      throw new ProviderCommandInvariantError(
        'The feature is not supported on the active provider connection',
        'provider_feature_unsupported'
      );
    }
    if (!linked.entitled && command.action !== 'remove') {
      throw new ProviderCommandInvariantError(
        'The feature is not currently entitled',
        'provider_command_not_entitled'
      );
    }
  }
  const moduleFor = (key: string) =>
    authority.desiredModules.find((module) => module.key === key);
  if (command.action === 'add') {
    const desiredModule = moduleFor(command.featureKey);
    const requestedBundled =
      command.bundled ?? desiredModule?.installState === 'preinstalled';
    if (
      !desiredModule ||
      requestedBundled !== (desiredModule.installState === 'preinstalled')
    ) {
      desiredStateMismatch();
    }
  }
  if (command.action === 'add_many') {
    for (const key of command.featureKeys) {
      const desiredModule = moduleFor(key);
      if (
        !desiredModule ||
        (desiredModule.installState === 'preinstalled') !== command.bundled
      ) {
        desiredStateMismatch();
      }
    }
  }
  if (command.action === 'set_bundle') {
    const desiredModule = moduleFor(command.featureKey);
    if (
      !desiredModule ||
      (desiredModule.installState === 'preinstalled') !== command.bundled
    ) {
      desiredStateMismatch();
    }
  }
  if (command.action === 'remove') {
    const linked = requireLinkedFeature(authority, command.featureKey);
    if (moduleFor(command.featureKey) && linked.entitled) desiredStateMismatch();
  }
  if (command.action === 'reorder') {
    const desired = authority.desiredModules
      .filter(
        ({ key, installState }) =>
          installState === 'preinstalled' &&
          authority.linkedFeatures.some(
            (feature) => feature.key === key && feature.entitled
          )
      )
      .map(({ key }) => key);
    if (
      desired.length !== command.featureKeys.length
      || desired.some((key, index) => command.featureKeys[index] !== key)
    ) {
      desiredStateMismatch();
    }
  }
}

function desiredStateMismatch(): never {
  throw new ProviderCommandInvariantError(
    'The command does not match the approved published app composition',
    'provider_feature_desired_state_mismatch'
  );
}

async function verifyProviderFeatureAvailability(
  ports: MCardsProviderPorts,
  authority: FeatureAuthority,
  command: DistributorFeatureCommand,
  requestId: string
) {
  const keys =
    command.action === 'reorder' || command.action === 'add_many'
      ? command.featureKeys
      : [command.featureKey];
  await Promise.all(
    keys.map(async (key) => {
      const linked = requireLinkedFeature(authority, key);
      const response = await ports.distributors.read(
        lyraHierarchyOperations.feature,
        {
          connection: authority.mapped.connection,
          correlationId: `${requestId}:feature:${key}`,
          pathParameters: { feature_uuid: linked.providerFeatureId },
        }
      );
      if (
        response.data.feature.feature_uuid.toLowerCase()
        !== linked.providerFeatureId.toLowerCase()
      ) {
        throw new ProviderCommandInvariantError(
          'Provider feature identity changed during preflight',
          'provider_feature_identity_mismatch'
        );
      }
    })
  );
}

function buildCommandPlan(
  authority: FeatureAuthority,
  command: DistributorFeatureCommand,
  current: Map<string, FeatureState>
) {
  const linked = (key: string) => requireLinkedFeature(authority, key);
  if (command.action === 'add') {
    const feature = linked(command.featureKey);
    const state = current.get(feature.providerFeatureId.toLowerCase());
    const desired = authority.desiredModules.find(
      ({ key }) => key === command.featureKey
    )!;
    const bundled =
      command.bundled ?? desired.installState === 'preinstalled';
    if (state?.bundledFeatureId) {
      if (state.bundled !== bundled) {
        return {
          action: 'set_bundle' as const,
          operation: mensaDistributorOperations.updateFeature,
          commandKind: 'distributor_feature_update' as const,
          providerRequest: { bundled },
          bundledFeatureId: state.bundledFeatureId,
          expected: command,
          noop: false,
        };
      }
      return {
        action: command.action,
        operation: mensaDistributorOperations.addFeatures,
        commandKind: 'distributor_feature_add' as const,
        providerRequest: {
          feature_uuids: [feature.providerFeatureId],
          bundled,
        },
        expected: command,
        noop: state.bundled === bundled,
      };
    }
    return {
      action: command.action,
      operation: mensaDistributorOperations.addFeatures,
      commandKind: 'distributor_feature_add' as const,
      providerRequest: {
        feature_uuids: [feature.providerFeatureId],
        bundled,
      },
      expected: command,
      noop: false,
    };
  }
  if (command.action === 'add_many') {
    const features = command.featureKeys.map(linked);
    const assigned = features.filter((feature) =>
      current.get(feature.providerFeatureId.toLowerCase())?.bundledFeatureId
    );
    if (assigned.length > 0) {
      throw new ProviderCommandInvariantError(
        'Bulk add accepts only currently unassigned features',
        'provider_feature_bulk_add_precondition'
      );
    }
    return {
      action: command.action,
      operation: mensaDistributorOperations.addFeatures,
      commandKind: 'distributor_feature_add' as const,
      providerRequest: {
        feature_uuids: features.map(({ providerFeatureId }) => providerFeatureId),
        bundled: command.bundled,
      },
      expected: command,
      noop: features.length === 0,
    };
  }
  if (command.action === 'set_bundle') {
    const feature = linked(command.featureKey);
    const state = current.get(feature.providerFeatureId.toLowerCase());
    if (!state?.bundledFeatureId) {
      throw new ProviderCommandInvariantError(
        'The feature is not assigned to the mapped card',
        'provider_feature_assignment_required'
      );
    }
    return {
      action: command.action,
      operation: mensaDistributorOperations.updateFeature,
      commandKind: 'distributor_feature_update' as const,
      providerRequest: { bundled: command.bundled },
      bundledFeatureId: state.bundledFeatureId,
      expected: command,
      noop: state.bundled === command.bundled,
    };
  }
  if (command.action === 'remove') {
    const feature = linked(command.featureKey);
    const state = current.get(feature.providerFeatureId.toLowerCase());
    return {
      action: command.action,
      operation: mensaDistributorOperations.removeFeature,
      commandKind: 'distributor_feature_remove' as const,
      providerRequest: {},
      bundledFeatureId: state?.bundledFeatureId ?? null,
      expected: command,
      noop: !state?.bundledFeatureId,
    };
  }
  const bundleIds = command.featureKeys.map((key) => {
    const feature = linked(key);
    const state = current.get(feature.providerFeatureId.toLowerCase());
    if (!state?.bundledFeatureId || !state.bundled) {
      throw new ProviderCommandInvariantError(
        'Every ordered feature must already be bundled',
        'provider_feature_bundle_required'
      );
    }
    return state.bundledFeatureId;
  });
  const currentOrder = [...current.values()]
    .filter((state) => state.bundled && state.bundledFeatureId)
    .sort(
      (left, right) =>
        (left.sortOrder ?? Number.MAX_SAFE_INTEGER)
        - (right.sortOrder ?? Number.MAX_SAFE_INTEGER)
    )
    .map(({ bundledFeatureId }) => bundledFeatureId);
  if (currentOrder.length !== bundleIds.length) {
    throw new ProviderCommandInvariantError(
      'The provider bundle contains features outside the approved local order',
      'provider_feature_unmanaged_bundle'
    );
  }
  return {
    action: command.action,
    operation: mensaDistributorOperations.reorderFeatures,
    commandKind: 'distributor_feature_order' as const,
    providerRequest: { bundled_feature_uuids: bundleIds },
    expected: command,
    noop:
      bundleIds.length === currentOrder.length
      && bundleIds.every((id, index) => currentOrder[index] === id),
  };
}

async function persistFeatureCommandIntent(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    idempotencyKey: string;
    requestId: string;
    command: DistributorFeatureCommand;
    authority: FeatureAuthority;
    plan: ReturnType<typeof buildCommandPlan>;
    inputHash: string;
    preflight: ProviderResponse<{
      card_features: Record<string, unknown>[];
      pagination: Record<string, unknown>;
    }>;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      await assertProviderWritesAllowed(
        transaction,
        input.distributorOrganizationId
      );
      const currentAuthority = await loadFeatureAuthority(
        transaction,
        input.distributorOrganizationId,
        input.authority.cardId
      );
      if (
        currentAuthority.configurationVersionId
          !== input.authority.configurationVersionId
        || currentAuthority.configurationHash !== input.authority.configurationHash
        || currentAuthority.mapped.mappingSetId
          !== input.authority.mapped.mappingSetId
      ) {
        throw new ProviderCommandInvariantError(
          'Approved feature state changed during provider preflight',
          'provider_feature_preflight_stale'
        );
      }
      validateDesiredFeatureCommand(currentAuthority, input.command);
      const existing = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(
              providerCommandIntents.operationKey,
              input.plan.operation.key
            ),
            eq(providerCommandIntents.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].inputHash !== input.inputHash) {
          throw new ProviderCommandInvariantError(
            'The idempotency key is bound to different feature intent',
            'provider_command_idempotency_conflict'
          );
        }
        return { replay: true, command: existing[0] } as const;
      }
      const now = new Date();
      const status = input.plan.noop ? 'reconciled' : 'dispatching';
      const rows = await transaction
        .insert(providerCommandIntents)
        .values({
          distributorOrganizationId: input.distributorOrganizationId,
          configurationVersionId:
            currentAuthority.configurationVersionId,
          commandKind: input.plan.commandKind,
          operationKey: input.plan.operation.key,
          flagKey: featureFlag,
          aggregateType: 'distributor_card',
          aggregateExternalId: currentAuthority.cardId,
          idempotencyKey: input.idempotencyKey,
          inputHash: input.inputHash,
          safeInput: {
            command: input.command,
            providerRequest: input.plan.providerRequest,
            currentFeatures: input.preflight.data.card_features,
          },
          status,
          mappingSetId: currentAuthority.mapped.mappingSetId,
          connectionId: currentAuthority.mapped.connection.id,
          dispatchCount: input.plan.noop ? 0 : 1,
          reconciliationStatus: input.plan.noop ? 'matched' : 'pending',
          createdAt: now,
          createdByUserId: input.userId,
          dispatchedAt: input.plan.noop ? null : now,
          completedAt: input.plan.noop ? now : null,
          reconciledAt: input.plan.noop ? now : null,
          safeReadback: input.plan.noop
            ? { card_features: input.preflight.data.card_features }
            : null,
          requestEvidence: input.plan.noop
            ? safeEvidence(input.preflight.evidence)
            : null,
          updatedAt: now,
        })
        .returning();
      const command = rows[0]!;
      if (input.plan.noop) {
        await upsertFeatureProjections(
          transaction,
          currentAuthority,
          extractFeatureStates(input.preflight.data.card_features),
          input.preflight.evidence
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_command',
        targetId: command.id,
        action: input.plan.noop
          ? 'mcards.distributor_feature_reconciled_without_dispatch'
          : 'mcards.distributor_feature_dispatched',
        requestId: input.requestId,
        afterMetadata: {
          operationKey: input.plan.operation.key,
          command: input.command,
          inputHash: input.inputHash,
        },
      });
      return { replay: false, command } as const;
    }
  );
}

async function dispatchFeatureWrite(
  ports: MCardsProviderPorts,
  authority: FeatureAuthority,
  plan: ReturnType<typeof buildCommandPlan>,
  requestId: string
): Promise<ProviderResponse<unknown>> {
  const common = {
    connection: authority.mapped.connection,
    correlationId: requestId,
    pathParameters: { distributor_card_uuid: authority.cardId },
  };
  if (plan.action === 'add' || plan.action === 'add_many') {
    return ports.distributors.write(mensaDistributorOperations.addFeatures, {
      ...common,
      request: plan.providerRequest,
    });
  }
  if (plan.action === 'set_bundle') {
    return ports.distributors.write(mensaDistributorOperations.updateFeature, {
      ...common,
      pathParameters: {
        ...common.pathParameters,
        bundled_feature_uuid: plan.bundledFeatureId,
      },
      request: plan.providerRequest,
    });
  }
  if (plan.action === 'remove') {
    return ports.distributors.write(mensaDistributorOperations.removeFeature, {
      ...common,
      pathParameters: {
        ...common.pathParameters,
        bundled_feature_uuid: plan.bundledFeatureId!,
      },
      request: {},
    });
  }
  return ports.distributors.write(mensaDistributorOperations.reorderFeatures, {
    ...common,
    request: plan.providerRequest,
  });
}

async function finalizeFeatureCommand(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    commandId: string;
    command: DistributorFeatureCommand;
    authority: FeatureAuthority;
    plan: ReturnType<typeof buildCommandPlan>;
    writeResult: ProviderResponse<unknown> | null;
    writeError: MCardsProviderError | null;
    readback: ProviderResponse<{
      card_features: Record<string, unknown>[];
      pagination: Record<string, unknown>;
    }> | null;
    readbackError: MCardsProviderError | null;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const rows = await transaction
        .select()
        .from(providerCommandIntents)
        .where(eq(providerCommandIntents.id, input.commandId))
        .limit(1)
        .for('update');
      const command = rows[0];
      if (!command) {
        throw new ProviderCommandInvariantError(
          'Provider command was not found',
          'provider_command_not_found'
        );
      }
      if (command.status !== 'dispatching') return commandResult(command);
      const definiteFailure =
        input.writeError && isDefiniteWriteFailure(input.writeError);
      const states = input.readback
        ? extractFeatureStates(input.readback.data.card_features)
        : new Map<string, FeatureState>();
      const matched = input.readback
        ? featureCommandMatches(input.authority, input.command, states)
        : false;
      const status = input.writeError
        ? definiteFailure
          ? 'failed'
          : matched
            ? 'reconciled'
            : 'ambiguous'
        : 'succeeded';
      const reconciliationStatus = definiteFailure
        ? 'not_started'
        : matched
          ? 'matched'
          : input.readback
            ? 'divergent'
            : 'manual_required';
      const now = new Date();
      await transaction
        .update(providerCommandIntents)
        .set({
          status,
          providerResponseHash: input.writeResult
            ? await canonicalSha256(input.writeResult.data)
            : null,
          safeProviderResult:
            asSafeJson(input.writeResult?.data) ?? null,
          errorCode:
            input.writeError?.code ?? input.readbackError?.code ?? null,
          requestEvidence:
            input.writeResult?.evidence
            ?? input.writeError?.evidence
            ?? null,
          reconciliationStatus,
          safeReadback: input.readback
            ? {
                card_features: input.readback.data.card_features,
                evidence: safeEvidence(input.readback.evidence),
              }
            : null,
          completedAt: now,
          reconciledAt: matched ? now : null,
          updatedAt: now,
        })
        .where(eq(providerCommandIntents.id, command.id));
      if (input.readback) {
        await upsertFeatureProjections(
          transaction,
          input.authority,
          states,
          input.readback.evidence
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_command',
        targetId: command.id,
        action: `mcards.distributor_feature_${status}`,
        requestId: input.requestId,
        afterMetadata: {
          operationKey: command.operationKey,
          status,
          reconciliationStatus,
          providerRequestId:
            input.writeResult?.evidence.providerRequestId
            ?? input.writeError?.evidence.providerRequestId
            ?? null,
        },
      });
      return {
        commandId: command.id,
        status,
        reconciliationStatus,
        operationKey: command.operationKey,
        providerRequestId:
          input.writeResult?.evidence.providerRequestId
          ?? input.writeError?.evidence.providerRequestId
          ?? null,
      };
    }
  );
}

function featureCommandMatches(
  authority: FeatureAuthority,
  command: DistributorFeatureCommand,
  states: Map<string, FeatureState>
) {
  const stateFor = (key: string) => {
    const feature = requireLinkedFeature(authority, key);
    return states.get(feature.providerFeatureId.toLowerCase());
  };
  if (command.action === 'add') {
    const state = stateFor(command.featureKey);
    const desired = authority.desiredModules.find(
      ({ key }) => key === command.featureKey
    );
    const bundled =
      command.bundled ?? desired?.installState === 'preinstalled';
    return Boolean(
      state?.bundledFeatureId && state.bundled === bundled
    );
  }
  if (command.action === 'add_many') {
    return command.featureKeys.every((key) => {
      const state = stateFor(key);
      return Boolean(
        state?.bundledFeatureId && state.bundled === command.bundled
      );
    });
  }
  if (command.action === 'set_bundle') {
    const state = stateFor(command.featureKey);
    return Boolean(
      state?.bundledFeatureId && state.bundled === command.bundled
    );
  }
  if (command.action === 'remove') {
    return !stateFor(command.featureKey)?.bundledFeatureId;
  }
  const observed = [...states.values()]
    .filter((state) => state.bundled && state.bundledFeatureId)
    .sort(
      (left, right) =>
        (left.sortOrder ?? Number.MAX_SAFE_INTEGER)
        - (right.sortOrder ?? Number.MAX_SAFE_INTEGER)
    )
    .map((state) =>
      authority.linkedFeatures.find(
        (feature) =>
          feature.providerFeatureId.toLowerCase()
          === state.providerFeatureId.toLowerCase()
      )?.key
    )
    .filter((key): key is string => Boolean(key));
  return (
    observed.length === command.featureKeys.length
    && observed.every((key, index) => command.featureKeys[index] === key)
  );
}

async function readCurrentBundle(
  ports: MCardsProviderPorts,
  authority: FeatureAuthority,
  requestId: string
) {
  let page = 1;
  let response = await ports.distributors.read(
    lyraHierarchyOperations.programFeatures,
    {
      connection: authority.mapped.connection,
      correlationId: `${requestId}:page:${page}`,
      pathParameters: { distributor_card_uuid: authority.cardId },
      query: { page, per_page: 100 },
    }
  );
  const cardFeatures = [...response.data.card_features];
  while (
    providerPageHasNext(
      response.data.pagination,
      cardFeatures.length,
      response.data.card_features.length
    )
  ) {
    page += 1;
    if (page > 100) {
      throw new ProviderCommandInvariantError(
        'Provider feature pagination exceeded the safety limit',
        'provider_pagination_limit'
      );
    }
    response = await ports.distributors.read(
      lyraHierarchyOperations.programFeatures,
      {
        connection: authority.mapped.connection,
        correlationId: `${requestId}:page:${page}`,
        pathParameters: { distributor_card_uuid: authority.cardId },
        query: { page, per_page: 100 },
      }
    );
    cardFeatures.push(...response.data.card_features);
  }
  return {
    ...response,
    data: {
      card_features: cardFeatures,
      pagination: {
        ...response.data.pagination,
        page,
        count: cardFeatures.length,
        total_count:
          response.data.pagination.total_count ?? cardFeatures.length,
      },
    },
  };
}

async function readAllProviderFeatures(
  ports: MCardsProviderPorts,
  authority: FeatureAuthority,
  requestId: string
) {
  let page = 1;
  let response = await ports.distributors.read(lyraHierarchyOperations.features, {
    connection: authority.mapped.connection,
    correlationId: `${requestId}:catalog:page:${page}`,
    query: { page, per_page: 100 },
  });
  const features = [...response.data.features];
  while (
    providerPageHasNext(
      response.data.pagination,
      features.length,
      response.data.features.length
    )
  ) {
    page += 1;
    if (page > 100) {
      throw new ProviderCommandInvariantError(
        'Provider catalog pagination exceeded the safety limit',
        'provider_pagination_limit'
      );
    }
    response = await ports.distributors.read(lyraHierarchyOperations.features, {
      connection: authority.mapped.connection,
      correlationId: `${requestId}:catalog:page:${page}`,
      query: { page, per_page: 100 },
    });
    features.push(...response.data.features);
  }
  return {
    ...response,
    data: {
      features,
      pagination: {
        ...response.data.pagination,
        page,
        count: features.length,
        total_count: response.data.pagination.total_count ?? features.length,
      },
    },
  };
}

function providerPageHasNext(
  pagination: { per_page?: number; total_count?: number },
  accumulatedCount: number,
  lastPageCount: number
) {
  if (pagination.total_count !== undefined) {
    return accumulatedCount < pagination.total_count;
  }
  return lastPageCount === (pagination.per_page ?? 100);
}

function extractFeatureStates(records: Record<string, unknown>[]) {
  const states = new Map<string, FeatureState>();
  for (const record of records) {
    const feature = objectValue(record.feature) ?? record;
    const providerFeatureId = uuidValue(feature.feature_uuid);
    if (!providerFeatureId) continue;
    const bundle = objectValue(record.bundled_feature);
    const bundledFeatureId =
      uuidValue(bundle?.bundled_feature_uuid)
      ?? uuidValue(bundle?.feature_bundle_entry_uuid)
      ?? null;
    states.set(providerFeatureId.toLowerCase(), {
      providerFeatureId: providerFeatureId.toLowerCase(),
      bundledFeatureId: bundledFeatureId?.toLowerCase() ?? null,
      bundled:
        bundle?.bundled === true
        || bundle?.status === 'bundled'
        || bundle?.status === 'active',
      sortOrder:
        typeof bundle?.sort_order === 'number'
          ? bundle.sort_order
          : typeof record.sort_order === 'number'
            ? record.sort_order
            : null,
      safeState: record,
    });
  }
  return states;
}

async function persistFeatureProjections(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
  },
  authority: FeatureAuthority,
  states: Map<string, FeatureState>,
  evidence: ProviderRequestEvidence
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.read',
      requestId: input.requestId,
    },
    ({ transaction }) =>
      upsertFeatureProjections(transaction, authority, states, evidence)
  );
}

async function upsertFeatureProjections(
  transaction: DatabaseTransaction,
  authority: FeatureAuthority,
  states: Map<string, FeatureState>,
  evidence: ProviderRequestEvidence
) {
  const now = new Date();
  for (const feature of authority.linkedFeatures) {
    const state = states.get(feature.providerFeatureId.toLowerCase());
    await transaction
      .insert(providerFeatureBundleProjections)
      .values({
        mappingSetId: authority.mapped.mappingSetId,
        distributorOrganizationId: authority.distributorOrganizationId,
        connectionId: authority.mapped.connection.id,
        distributorCardExternalId: authority.cardId,
        featureKey: feature.key,
        providerFeatureExternalId: feature.providerFeatureId,
        bundledFeatureExternalId: state?.bundledFeatureId ?? null,
        bundled: state?.bundled ?? false,
        sortOrder: state?.sortOrder ?? null,
        safeProviderState: state?.safeState ?? {},
        observedAt: now,
        requestEvidence: safeEvidence(evidence),
      })
      .onConflictDoUpdate({
        target: [
          providerFeatureBundleProjections.mappingSetId,
          providerFeatureBundleProjections.distributorCardExternalId,
          providerFeatureBundleProjections.featureKey,
        ],
        set: {
          bundledFeatureExternalId: state?.bundledFeatureId ?? null,
          bundled: state?.bundled ?? false,
          sortOrder: state?.sortOrder ?? null,
          safeProviderState: state?.safeState ?? {},
          observedAt: now,
          requestEvidence: safeEvidence(evidence),
        },
      });
  }
}

function requireLinkedFeature(authority: FeatureAuthority, key: string) {
  const feature = authority.linkedFeatures.find((candidate) => candidate.key === key);
  if (!feature) {
    throw new ProviderCommandInvariantError(
      'The feature is not linked on the active connection',
      'provider_feature_unsupported'
    );
  }
  return feature;
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function uuidValue(value: unknown) {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      .test(value)
    ? value
    : null;
}

function asSafeJson(value: unknown): Record<string, unknown> | null {
  return objectValue(value);
}

function safeEvidence(value: ProviderRequestEvidence) {
  return {
    operationKey: value.operationKey,
    connectionId: value.connectionId,
    correlationId: value.correlationId,
    providerRequestId: value.providerRequestId,
    attemptedAt: value.attemptedAt,
    succeededAt: value.succeededAt,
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

function commandResult(command: typeof providerCommandIntents.$inferSelect) {
  return {
    commandId: command.id,
    status: command.status,
    reconciliationStatus: command.reconciliationStatus,
    operationKey: command.operationKey,
    providerRequestId:
      command.requestEvidence
      && typeof command.requestEvidence.providerRequestId === 'string'
        ? command.requestEvidence.providerRequestId
        : null,
  };
}
