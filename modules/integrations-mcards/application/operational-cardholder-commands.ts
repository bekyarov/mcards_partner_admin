import { and, eq } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  isServerFeatureEnabled,
  type ServerFeatureFlag,
} from '@/platform/config/feature-flags';
import {
  assertCardholderBelongsToMappedPrograms,
  type ProviderCardholder,
} from '../domain/lyra-dtos';
import {
  MCardsProviderError,
  type ProviderRequestEvidence,
} from '../domain/provider-adapter';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import { providerCommandIntents } from '../infrastructure/db/schema';
import {
  cardholderProfilePatchSchema,
  mensaOperationalOperations,
} from '../infrastructure/http/mensa-operational-operations';
import { lyraHierarchyOperations } from '../infrastructure/http/lyra-operations';
import {
  createMCardsProviderPorts,
  type MCardsProviderPorts,
} from '../infrastructure/http/provider-ports';
import { resolveMappedProviderContext } from './connection-resolution';
import { assertProviderWritesAllowed } from './provider-write-guard';

const profileFlag =
  'mcards.commands.cardholder_profile' as const satisfies ServerFeatureFlag;
const cardStatusFlag =
  'mcards.commands.card_status' as const satisfies ServerFeatureFlag;

type Dependencies = {
  ports?: MCardsProviderPorts;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
};

export async function updateCardholderProfile(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    cardholderId: string;
    patch: unknown;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  const patch = cardholderProfilePatchSchema.parse(input.patch);
  assertEnabled(dependencies, profileFlag, 'Cardholder profile commands');
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const prepared = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'platform.cardholders.manage',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertSupportControlContext(context.selectedOrganization.type, decision.path);
      await assertProviderWritesAllowed(
        transaction,
        input.distributorOrganizationId
      );
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: mensaOperationalOperations.patchCardholderProfile.key,
        requiredResources: ['distributor_card'],
      });
      const currentResult = await ports.distributors.read(
        lyraHierarchyOperations.cardholder,
        {
          connection: mapped.connection,
          correlationId: `${input.requestId}:preflight`,
          pathParameters: { cardholder_uuid: input.cardholderId },
        }
      );
      const current = currentResult.data;
      assertCardholderScope(current, input.cardholderId, mapped.resources);
      const inputHash = await canonicalSha256({
        distributorOrganizationId: input.distributorOrganizationId,
        cardholderId: input.cardholderId.toLowerCase(),
        patch,
      });
      const [existing] = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(
              providerCommandIntents.operationKey,
              mensaOperationalOperations.patchCardholderProfile.key
            ),
            eq(providerCommandIntents.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing) {
        if (existing.inputHash !== inputHash) idempotencyConflict();
        return { replay: existing } as const;
      }
      const changedFields = Object.keys(patch).sort();
      const [beforeFingerprints, requestedFingerprints] = await Promise.all([
        piiFingerprints(current, changedFields),
        piiFingerprints(patch, changedFields),
      ]);
      const now = new Date();
      const [command] = await transaction
        .insert(providerCommandIntents)
        .values({
          scopeType: 'distributor',
          distributorOrganizationId: input.distributorOrganizationId,
          commandKind: 'cardholder_profile_update',
          operationKey:
            mensaOperationalOperations.patchCardholderProfile.key,
          flagKey: profileFlag,
          aggregateType: 'cardholder',
          aggregateExternalId: input.cardholderId,
          idempotencyKey: input.idempotencyKey,
          inputHash,
          safeInput: {
            changedFields,
            beforeFingerprints,
            requestedFingerprints,
            piiClassification: 'restricted',
            rawValuesPersisted: false,
          },
          status: 'dispatching',
          mappingSetId: mapped.mappingSetId,
          connectionId: mapped.connection.id,
          dispatchCount: 1,
          reconciliationStatus: 'pending',
          createdByUserId: input.userId,
          dispatchedAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_command',
        targetId: command!.id,
        action: 'mcards.cardholder_profile_dispatched',
        requestId: input.requestId,
        beforeMetadata: { fingerprints: beforeFingerprints },
        afterMetadata: {
          changedFields,
          fingerprints: requestedFingerprints,
          rawValuesPersisted: false,
        },
      });
      return {
        replay: null,
        commandId: command!.id,
        mapped,
        patch,
        changedFields,
      } as const;
    }
  );
  if (prepared.replay) return commandResult(prepared.replay);
  if (!prepared.mapped || !prepared.commandId) {
    throw new ProviderCommandInvariantError(
      'Cardholder profile command preparation is incomplete',
      'provider_command_invalid_state'
    );
  }

  let writeResult:
    | {
        data: ProviderCardholder;
        evidence: ProviderRequestEvidence;
      }
    | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = await ports.distributors.write(
      mensaOperationalOperations.patchCardholderProfile,
      {
        connection: prepared.mapped.connection,
        correlationId: input.requestId,
        pathParameters: { cardholder_uuid: input.cardholderId },
        request: { cardholder: prepared.patch },
      }
    );
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  const readback = await readCardholderAfterPossibleWrite(ports, {
    connection: prepared.mapped.connection,
    cardholderId: input.cardholderId,
    requestId: input.requestId,
    writeError,
  });
  const matched = Boolean(
    readback.data && profileMatches(prepared.patch, readback.data)
  );
  const observedFingerprints = readback.data
    ? await piiFingerprints(readback.data, prepared.changedFields)
    : null;
  return finalizeOperationalCommand(database, {
    userId: input.userId,
    distributorOrganizationId: input.distributorOrganizationId,
    requestId: input.requestId,
    commandId: prepared.commandId,
    writeResult: writeResult
      ? {
          data: {
            cardholderId: writeResult.data.cardholder_uuid.toLowerCase(),
            changedFields: prepared.changedFields,
          },
          responseHash: await canonicalSha256(writeResult.data),
          evidence: writeResult.evidence,
        }
      : null,
    writeError,
    readbackError: readback.error,
    matched,
    safeReadback: readback.data
      ? {
          cardholderId: readback.data.cardholder_uuid.toLowerCase(),
          changedFields: prepared.changedFields,
          observedFingerprints,
          matched,
          evidence: safeEvidence(readback.evidence!),
        }
      : null,
  });
}

export async function changeCardStatus(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    cardholderId: string;
    cardId: string;
    action: 'enable' | 'disable';
    confirmed: boolean;
    reason: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  if (!input.confirmed) {
    throw new ProviderCommandInvariantError(
      'Explicit card-status confirmation is required',
      'provider_command_confirmation_required'
    );
  }
  const reason = input.reason.trim();
  if (reason.length < 8 || reason.length > 1_000) {
    throw new ProviderCommandInvariantError(
      'Card-status reason must be between 8 and 1,000 characters',
      'provider_command_reason_invalid'
    );
  }
  assertEnabled(dependencies, cardStatusFlag, 'Card-status commands');
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const operation =
    input.action === 'enable'
      ? mensaOperationalOperations.enableCard
      : mensaOperationalOperations.disableCard;
  const prepared = await withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'platform.cardholders.manage',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      assertSupportControlContext(context.selectedOrganization.type, decision.path);
      await assertProviderWritesAllowed(
        transaction,
        input.distributorOrganizationId
      );
      const mapped = await resolveMappedProviderContext(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        operationKey: operation.key,
        requiredResources: ['distributor_card'],
      });
      const currentResult = await ports.distributors.read(
        lyraHierarchyOperations.cardholder,
        {
          connection: mapped.connection,
          correlationId: `${input.requestId}:preflight`,
          pathParameters: { cardholder_uuid: input.cardholderId },
        }
      );
      const current = currentResult.data;
      assertCardholderScope(current, input.cardholderId, mapped.resources);
      const card = current.cardholder_cards.find(
        ({ cardholder_card_uuid }) =>
          cardholder_card_uuid.toLowerCase() === input.cardId.toLowerCase()
      );
      if (!card) {
        throw new ProviderCommandInvariantError(
          'The selected card does not belong to the mapped cardholder',
          'provider_command_mapping_mismatch'
        );
      }
      const inputHash = await canonicalSha256({
        distributorOrganizationId: input.distributorOrganizationId,
        cardholderId: input.cardholderId.toLowerCase(),
        cardId: input.cardId.toLowerCase(),
        action: input.action,
        reason,
      });
      const [existing] = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(providerCommandIntents.operationKey, operation.key),
            eq(providerCommandIntents.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing) {
        if (existing.inputHash !== inputHash) idempotencyConflict();
        return { replay: existing } as const;
      }
      const alreadyMatched =
        input.action === 'enable'
          ? card.status === 'active'
          : card.status === 'disabled' || card.status === 'inactive';
      const now = new Date();
      const [command] = await transaction
        .insert(providerCommandIntents)
        .values({
          scopeType: 'distributor',
          distributorOrganizationId: input.distributorOrganizationId,
          commandKind: 'card_status_update',
          operationKey: operation.key,
          flagKey: cardStatusFlag,
          aggregateType: 'cardholder_card',
          aggregateExternalId: input.cardId,
          idempotencyKey: input.idempotencyKey,
          inputHash,
          safeInput: {
            cardholderId: input.cardholderId.toLowerCase(),
            cardId: input.cardId.toLowerCase(),
            action: input.action,
            reason,
            previousStatus: card.status,
            confirmed: true,
          },
          status: alreadyMatched ? 'succeeded' : 'dispatching',
          mappingSetId: mapped.mappingSetId,
          connectionId: mapped.connection.id,
          dispatchCount: alreadyMatched ? 0 : 1,
          reconciliationStatus: alreadyMatched ? 'matched' : 'pending',
          safeReadback: alreadyMatched
            ? { cardId: input.cardId.toLowerCase(), status: card.status }
            : null,
          createdByUserId: input.userId,
          dispatchedAt: alreadyMatched ? null : now,
          completedAt: alreadyMatched ? now : null,
          reconciledAt: alreadyMatched ? now : null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_command',
        targetId: command!.id,
        action: alreadyMatched
          ? 'mcards.card_status_noop'
          : 'mcards.card_status_dispatched',
        requestId: input.requestId,
        beforeMetadata: {
          cardholderId: input.cardholderId.toLowerCase(),
          cardId: input.cardId.toLowerCase(),
          status: card.status,
        },
        afterMetadata: {
          action: input.action,
          reason,
          confirmed: true,
          providerDispatch: !alreadyMatched,
        },
      });
      return {
        replay: alreadyMatched ? command! : null,
        commandId: command!.id,
        mapped,
      } as const;
    }
  );
  if (prepared.replay) return commandResult(prepared.replay);
  if (!prepared.mapped || !prepared.commandId) {
    throw new ProviderCommandInvariantError(
      'Card-status command preparation is incomplete',
      'provider_command_invalid_state'
    );
  }

  let writeResult:
    | {
        data: { uuid: string; status: string; disabled: boolean };
        evidence: ProviderRequestEvidence;
      }
    | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = await ports.distributors.write(operation, {
      connection: prepared.mapped.connection,
      correlationId: input.requestId,
      pathParameters: {
        cardholder_uuid: input.cardholderId,
        card_uuid: input.cardId,
      },
      request: {},
    });
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  const readback = await readCardholderAfterPossibleWrite(ports, {
    connection: prepared.mapped.connection,
    cardholderId: input.cardholderId,
    requestId: input.requestId,
    writeError,
  });
  const observedCard = readback.data?.cardholder_cards.find(
    ({ cardholder_card_uuid }) =>
      cardholder_card_uuid.toLowerCase() === input.cardId.toLowerCase()
  );
  const matched = Boolean(
    observedCard
    && (input.action === 'enable'
      ? observedCard.status === 'active'
      : observedCard.status === 'disabled'
        || observedCard.status === 'inactive')
  );
  return finalizeOperationalCommand(database, {
    userId: input.userId,
    distributorOrganizationId: input.distributorOrganizationId,
    requestId: input.requestId,
    commandId: prepared.commandId,
    writeResult: writeResult
      ? {
          data: {
            cardId: writeResult.data.uuid.toLowerCase(),
            status: writeResult.data.status,
            disabled: writeResult.data.disabled,
          },
          responseHash: await canonicalSha256(writeResult.data),
          evidence: writeResult.evidence,
        }
      : null,
    writeError,
    readbackError: readback.error,
    matched,
    safeReadback: observedCard
      ? {
          cardholderId: input.cardholderId.toLowerCase(),
          cardId: observedCard.cardholder_card_uuid.toLowerCase(),
          status: observedCard.status,
          matched,
          evidence: safeEvidence(readback.evidence!),
        }
      : null,
  });
}

async function finalizeOperationalCommand(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    commandId: string;
    writeResult: {
      data: Record<string, unknown>;
      responseHash: string;
      evidence: ProviderRequestEvidence;
    } | null;
    writeError: MCardsProviderError | null;
    readbackError: MCardsProviderError | null;
    matched: boolean;
    safeReadback: Record<string, unknown> | null;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'platform.cardholders.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const [command] = await transaction
        .select()
        .from(providerCommandIntents)
        .where(eq(providerCommandIntents.id, input.commandId))
        .limit(1)
        .for('update');
      if (!command) {
        throw new ProviderCommandInvariantError(
          'Provider command was not found',
          'provider_command_not_found'
        );
      }
      if (command.status !== 'dispatching') return commandResult(command);
      const definiteFailure =
        input.writeError && isDefiniteWriteFailure(input.writeError);
      const status = input.writeError
        ? definiteFailure
          ? ('failed' as const)
          : input.matched
            ? ('reconciled' as const)
            : ('ambiguous' as const)
        : ('succeeded' as const);
      const reconciliationStatus = input.writeError
        ? definiteFailure
          ? ('not_started' as const)
          : input.matched
            ? ('matched' as const)
            : input.safeReadback
              ? ('divergent' as const)
              : ('manual_required' as const)
        : input.readbackError
          ? ('manual_required' as const)
          : input.matched
            ? ('matched' as const)
            : ('divergent' as const);
      const now = new Date();
      await transaction
        .update(providerCommandIntents)
        .set({
          status,
          providerResponseHash: input.writeResult?.responseHash ?? null,
          safeProviderResult: input.writeResult?.data ?? null,
          errorCode:
            input.writeError?.code ?? input.readbackError?.code ?? null,
          requestEvidence:
            input.writeResult?.evidence ?? input.writeError?.evidence ?? null,
          reconciliationStatus,
          safeReadback: input.safeReadback,
          completedAt: now,
          reconciledAt:
            reconciliationStatus === 'matched' ? now : null,
          updatedAt: now,
        })
        .where(eq(providerCommandIntents.id, command.id));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'provider_command',
        targetId: command.id,
        action: `mcards.${command.commandKind}_completed`,
        requestId: input.requestId,
        afterMetadata: {
          status,
          reconciliationStatus,
          errorCode:
            input.writeError?.code ?? input.readbackError?.code ?? null,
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

async function readCardholderAfterPossibleWrite(
  ports: MCardsProviderPorts,
  input: {
    connection: Parameters<
      MCardsProviderPorts['distributors']['read']
    >[1]['connection'];
    cardholderId: string;
    requestId: string;
    writeError: MCardsProviderError | null;
  }
) {
  if (input.writeError && isDefiniteWriteFailure(input.writeError)) {
    return {
      data: null,
      evidence: null,
      error: null,
    };
  }
  try {
    const result = await ports.distributors.read(
      lyraHierarchyOperations.cardholder,
      {
        connection: input.connection,
        correlationId: `${input.requestId}:readback`,
        pathParameters: { cardholder_uuid: input.cardholderId },
      }
    );
    return { data: result.data, evidence: result.evidence, error: null };
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    return { data: null, evidence: null, error };
  }
}

function assertCardholderScope(
  cardholder: ProviderCardholder,
  cardholderId: string,
  resources: ReadonlyMap<string, readonly string[]>
) {
  if (
    cardholder.cardholder_uuid.toLowerCase() !== cardholderId.toLowerCase()
  ) {
    throw new ProviderCommandInvariantError(
      'The provider returned a different cardholder',
      'provider_command_mapping_mismatch'
    );
  }
  try {
    assertCardholderBelongsToMappedPrograms(
      cardholder,
      resources.get('distributor_card') ?? []
    );
  } catch {
    throw new ProviderCommandInvariantError(
      'The cardholder is outside the mapped Distributor programs',
      'provider_command_mapping_mismatch'
    );
  }
}

function assertSupportControlContext(
  organizationType: string,
  accessPath: string
) {
  if (organizationType !== 'distributor' || accessPath !== 'platform') {
    throw new ProviderCommandInvariantError(
      'Cardholder controls require a platform or elevated-support context',
      'provider_command_support_context_required'
    );
  }
}

function assertEnabled(
  dependencies: Dependencies,
  flag: ServerFeatureFlag,
  label: string
) {
  const enabled =
    dependencies.flagEnabled?.(flag) ?? isServerFeatureEnabled(flag);
  if (!enabled) {
    throw new ProviderCommandInvariantError(
      `${label} are disabled`,
      'provider_command_disabled'
    );
  }
}

async function piiFingerprints(
  value: Record<string, unknown>,
  fields: readonly string[]
) {
  return Object.fromEntries(
    await Promise.all(
      fields.map(async (field) => [
        field,
        await canonicalSha256({ field, value: value[field] ?? null }),
      ])
    )
  );
}

function profileMatches(
  expected: Record<string, unknown>,
  observed: ProviderCardholder
) {
  return Object.entries(expected).every(
    ([field, value]) => observed[field] === value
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
    'provider_validation',
  ].includes(error.code);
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

function idempotencyConflict(): never {
  throw new ProviderCommandInvariantError(
    'The idempotency key is already bound to different command intent',
    'provider_command_idempotency_conflict'
  );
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
