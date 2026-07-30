import { and, eq, inArray } from 'drizzle-orm';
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
  parseConfigurationDocument,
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
  | { action: 'add'; featureKey: string }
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
  configurationVersionId: string;
  configurationHash: string;
  desiredModules: Array<{ key: string; enabled: boolean; order: number }>;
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
  const [catalog, current] = await Promise.all([
    ports.distributors.read(lyraHierarchyOperations.features, {
      connection: authority.mapped.connection,
      correlationId: input.requestId,
      query: { page: 1, per_page: 100 },
    }),
    readCurrentBundle(ports, authority, input.requestId),
  ]);
  const states = extractFeatureStates(current.data.card_features);
  await persistFeatureProjections(database, input, authority, states, current.evidence);
  const linkedByProviderId = new Map(
    authority.linkedFeatures.map((feature) => [
      feature.providerFeatureId.toLowerCase(),
      feature,
    ])
  );
  return {
    cardId: authority.cardId,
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
        desiredEnabled: desired?.enabled ?? null,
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
        input.distributorOrganizationId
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

async function loadFeatureAuthority(
  transaction: DatabaseTransaction,
  distributorOrganizationId: string
): Promise<FeatureAuthority> {
  const mapped = await resolveMappedProviderContext(transaction, {
    distributorOrganizationId,
    operationKey: lyraHierarchyOperations.programFeatures.key,
    requiredResources: ['distributor_card'],
  });
  const cardId = mapped.resources.get('distributor_card')?.[0];
  if (!cardId) {
    throw new ProviderCommandInvariantError(
      'A mapped Distributor card is required',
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
  const document = parseConfigurationDocument(
    'app_composition',
    configuration.schemaVersion,
    configuration.document
  ) as {
    modules: Array<{ key: string; enabled: boolean; order: number }>;
  };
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
    configurationVersionId: configuration.versionId,
    configurationHash: configuration.contentHash,
    desiredModules: [...document.modules].sort(
      (left, right) => left.order - right.order || left.key.localeCompare(right.key)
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
    command.action === 'reorder' ? command.featureKeys : [command.featureKey];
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
    if (!linked.entitled) {
      throw new ProviderCommandInvariantError(
        'The feature is not currently entitled',
        'provider_command_not_entitled'
      );
    }
  }
  const moduleFor = (key: string) =>
    authority.desiredModules.find((module) => module.key === key);
  if (command.action === 'add' && !moduleFor(command.featureKey)?.enabled) {
    desiredStateMismatch();
  }
  if (command.action === 'set_bundle') {
    const desiredModule = moduleFor(command.featureKey);
    if (!desiredModule || desiredModule.enabled !== command.bundled) {
      desiredStateMismatch();
    }
  }
  if (command.action === 'remove' && moduleFor(command.featureKey)) {
    desiredStateMismatch();
  }
  if (command.action === 'reorder') {
    const desired = authority.desiredModules
      .filter(({ enabled }) => enabled)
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
    command.action === 'reorder' ? command.featureKeys : [command.featureKey];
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
    if (state?.bundledFeatureId) {
      if (!state.bundled) {
        return {
          action: 'set_bundle' as const,
          operation: mensaDistributorOperations.updateFeature,
          commandKind: 'distributor_feature_update' as const,
          providerRequest: { bundled: true },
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
          bundled: true,
        },
        expected: command,
        noop: state.bundled,
      };
    }
    return {
      action: command.action,
      operation: mensaDistributorOperations.addFeatures,
      commandKind: 'distributor_feature_add' as const,
      providerRequest: {
        feature_uuids: [feature.providerFeatureId],
        bundled: true,
      },
      expected: command,
      noop: false,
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
        input.distributorOrganizationId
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
  if (plan.action === 'add') {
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
    return Boolean(state?.bundledFeatureId && state.bundled);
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
  return ports.distributors.read(lyraHierarchyOperations.programFeatures, {
    connection: authority.mapped.connection,
    correlationId: requestId,
    pathParameters: { distributor_card_uuid: authority.cardId },
    query: { page: 1, per_page: 100 },
  });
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
