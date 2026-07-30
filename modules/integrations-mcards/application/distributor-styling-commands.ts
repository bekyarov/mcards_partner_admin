import { and, eq, inArray } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  configurationRoots,
  configurationVersions,
  effectiveEntitlements,
  publishedConfigurationProjections,
} from '@/modules/program-config/infrastructure/db/schema';
import {
  configurationRegistry,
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
} from '../domain/provider-adapter';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import {
  providerCommandIntents,
} from '../infrastructure/db/schema';
import {
  mensaDistributorOperations,
} from '../infrastructure/http/mensa-operations';
import { lyraHierarchyOperations } from '../infrastructure/http/lyra-operations';
import {
  createMCardsProviderPorts,
  type MCardsProviderPorts,
} from '../infrastructure/http/provider-ports';
import { resolveMappedProviderContext } from './connection-resolution';
import { assertProviderWritesAllowed } from './provider-write-guard';

const stylingFlag =
  'mcards.commands.distributor_styling' as const satisfies ServerFeatureFlag;

type StylingPatch = {
  mcash_title?: string | null;
  gradient_start?: string | null;
  gradient_middle?: string | null;
  gradient_end?: string | null;
};

type StylingCommandDependencies = {
  ports?: MCardsProviderPorts;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
};

export async function publishDistributorStyling(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: StylingCommandDependencies = {}
) {
  const flagEnabled =
    dependencies.flagEnabled ?? ((flag) => isServerFeatureEnabled(flag));
  if (!flagEnabled(stylingFlag)) {
    throw new ProviderCommandInvariantError(
      'Distributor styling commands are disabled',
      'provider_command_disabled'
    );
  }
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const prepared = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.publish',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'distributor') {
        throw new ProviderCommandInvariantError(
          'A Distributor workspace is required',
          'distributor_workspace_required'
        );
      }
      await assertProviderWritesAllowed(
        transaction,
        input.distributorOrganizationId
      );
      const target = await loadPublishedStylingTarget(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
      });
      const inputHash = await canonicalSha256({
        distributorOrganizationId: input.distributorOrganizationId,
        configurationVersions: target.configurationVersionIds,
        patch: target.patch,
      });
      const existing = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(
              providerCommandIntents.operationKey,
              mensaDistributorOperations.patchStyling.key
            ),
            eq(
              providerCommandIntents.idempotencyKey,
              input.idempotencyKey
            )
          )
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].inputHash !== inputHash) {
          throw new ProviderCommandInvariantError(
            'The idempotency key is already bound to different styling intent',
            'provider_command_idempotency_conflict'
          );
        }
        return { replay: existing[0] } as const;
      }
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: mensaDistributorOperations.patchStyling.key,
        requiredResources: ['distributor_card'],
      });
      const programId = mapped.resources.get('distributor_card')?.[0];
      if (!programId) {
        throw new ProviderCommandInvariantError(
          'A mapped Distributor card is required',
          'provider_command_mapping_required'
        );
      }
      const current = await ports.distributors.read(
        lyraHierarchyOperations.programStyling,
        {
          connection: mapped.connection,
          correlationId: input.requestId,
          pathParameters: { distributor_card_uuid: programId },
        }
      );
      const now = new Date();
      const rows = await transaction
        .insert(providerCommandIntents)
        .values({
          distributorOrganizationId: input.distributorOrganizationId,
          configurationVersionId: target.primaryConfigurationVersionId,
          commandKind: 'distributor_styling',
          operationKey: mensaDistributorOperations.patchStyling.key,
          flagKey: stylingFlag,
          aggregateType: 'distributor_card',
          aggregateExternalId: programId,
          idempotencyKey: input.idempotencyKey,
          inputHash,
          safeInput: {
            patch: target.patch,
            configurationVersionIds: target.configurationVersionIds,
            currentStyling: current.data.styling,
          },
          status: 'dispatching',
          mappingSetId: mapped.mappingSetId,
          connectionId: mapped.connection.id,
          dispatchCount: 1,
          reconciliationStatus: 'pending',
          createdAt: now,
          createdByUserId: input.userId,
          dispatchedAt: now,
          updatedAt: now,
        })
        .returning({ id: providerCommandIntents.id });
      const commandId = rows[0]!.id;
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_command',
        targetId: commandId,
        action: 'mcards.distributor_styling_dispatched',
        requestId: input.requestId,
        afterMetadata: {
          operationKey: mensaDistributorOperations.patchStyling.key,
          programId,
          inputHash,
          configurationVersionIds: target.configurationVersionIds,
        },
      });
      return {
        replay: null,
        commandId,
        mapped,
        programId,
        patch: target.patch,
      } as const;
    }
  );

  if (prepared.replay) return commandResult(prepared.replay);

  let writeResult: {
    data: { styling: Record<string, unknown> };
    evidence: ProviderRequestEvidence;
  } | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = await ports.distributors.write(
      mensaDistributorOperations.patchStyling,
      {
        connection: prepared.mapped.connection,
        correlationId: input.requestId,
        pathParameters: {
          distributor_card_uuid: prepared.programId,
        },
        request: prepared.patch,
      }
    );
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }

  let readback:
    | {
        styling: Record<string, unknown>;
        evidence: ProviderRequestEvidence;
      }
    | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (!writeError || !isDefiniteWriteFailure(writeError)) {
    try {
      const response = await ports.distributors.read(
        lyraHierarchyOperations.programStyling,
        {
          connection: prepared.mapped.connection,
          correlationId: `${input.requestId}:readback`,
          pathParameters: {
            distributor_card_uuid: prepared.programId,
          },
        }
      );
      readback = {
        styling: response.data.styling,
        evidence: response.evidence,
      };
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }

  return finalizeStylingCommand(database, {
    ...input,
    commandId: prepared.commandId,
    patch: prepared.patch,
    writeResult,
    writeError,
    readback,
    readbackError,
  });
}

async function finalizeStylingCommand(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    commandId: string;
    patch: StylingPatch;
    writeResult: {
      data: { styling: Record<string, unknown> };
      evidence: ProviderRequestEvidence;
    } | null;
    writeError: MCardsProviderError | null;
    readback: {
      styling: Record<string, unknown>;
      evidence: ProviderRequestEvidence;
    } | null;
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

      const completedAt = new Date();
      const definiteFailure =
        input.writeError && isDefiniteWriteFailure(input.writeError);
      const matched =
        input.readback
        ? stylingMatches(input.patch, input.readback.styling)
        : false;
      const status = input.writeError
        ? definiteFailure
          ? ('failed' as const)
          : matched
            ? ('reconciled' as const)
            : ('ambiguous' as const)
        : ('succeeded' as const);
      const reconciliationStatus = input.writeError
        ? definiteFailure
          ? ('not_started' as const)
          : matched
            ? ('matched' as const)
            : input.readback
              ? ('divergent' as const)
              : ('manual_required' as const)
        : input.readbackError
          ? ('manual_required' as const)
          : matched
            ? ('matched' as const)
            : ('divergent' as const);
      const responseHash = input.writeResult
        ? await canonicalSha256(input.writeResult.data)
        : null;
      await transaction
        .update(providerCommandIntents)
        .set({
          status,
          providerResponseHash: responseHash,
          safeProviderResult: input.writeResult?.data ?? null,
          errorCode:
            input.writeError?.code ?? input.readbackError?.code ?? null,
          requestEvidence:
            input.writeResult?.evidence
            ?? input.writeError?.evidence
            ?? null,
          reconciliationStatus,
          safeReadback: input.readback
            ? {
                styling: input.readback.styling,
                evidence: safeEvidence(input.readback.evidence),
              }
            : null,
          completedAt,
          reconciledAt: matched ? completedAt : null,
          updatedAt: completedAt,
        })
        .where(eq(providerCommandIntents.id, input.commandId));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_command',
        targetId: input.commandId,
        action: `mcards.distributor_styling_${status}`,
        requestId: input.requestId,
        afterMetadata: {
          status,
          reconciliationStatus,
          operationKey: command.operationKey,
          providerRequestId:
            input.writeResult?.evidence.providerRequestId
            ?? input.writeError?.evidence.providerRequestId
            ?? null,
        },
      });
      return {
        commandId: input.commandId,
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

async function loadPublishedStylingTarget(
  transaction: DatabaseTransaction,
  input: { distributorOrganizationId: string }
) {
  const kinds = ['card_product', 'currency_display'] as const;
  await recomputeEffectiveEntitlements(transaction, {
    subjectOrganizationId: input.distributorOrganizationId,
    featureKeys: kinds.map(
      (kind) => configurationRegistry[kind].entitlementKey
    ),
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
          input.distributorOrganizationId
        ),
        inArray(
          effectiveEntitlements.featureKey,
          kinds.map((kind) => configurationRegistry[kind].entitlementKey)
        )
      )
    );
  if (
    kinds.some(
      (kind) =>
        entitlements.find(
          ({ featureKey }) =>
            featureKey === configurationRegistry[kind].entitlementKey
        )?.status !== 'entitled'
    )
  ) {
    throw new ProviderCommandInvariantError(
      'Published styling is no longer fully entitled',
      'provider_command_not_entitled'
    );
  }
  const rows = await transaction
    .select({
      kind: configurationRoots.kind,
      versionId: configurationVersions.id,
      schemaVersion: configurationVersions.schemaVersion,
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
          input.distributorOrganizationId
        ),
        inArray(configurationRoots.kind, kinds)
      )
    );
  const cardRow = rows.find(({ kind }) => kind === 'card_product');
  const currencyRow = rows.find(({ kind }) => kind === 'currency_display');
  if (!cardRow || !currencyRow) {
    throw new ProviderCommandInvariantError(
      'Published card-product and currency-display configuration are required',
      'provider_command_configuration_required'
    );
  }
  const card = parseConfigurationDocument(
    'card_product',
    cardRow.schemaVersion,
    cardRow.document
  ) as {
    providerStyling?: {
      gradientStart: string | null;
      gradientMiddle: string | null;
      gradientEnd: string | null;
    };
  };
  const currency = parseConfigurationDocument(
    'currency_display',
    currencyRow.schemaVersion,
    currencyRow.document
  ) as { singularName: string };
  const patch: StylingPatch = {
    mcash_title: currency.singularName,
    ...(card.providerStyling
      ? {
          gradient_start: card.providerStyling.gradientStart,
          gradient_middle: card.providerStyling.gradientMiddle,
          gradient_end: card.providerStyling.gradientEnd,
        }
      : {}),
  };
  return {
    patch,
    primaryConfigurationVersionId: cardRow.versionId,
    configurationVersionIds: [cardRow.versionId, currencyRow.versionId].sort(),
  };
}

function stylingMatches(
  expected: StylingPatch,
  observed: Record<string, unknown>
) {
  return Object.entries(expected).every(
    ([key, value]) => observed[key] === value
  );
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
