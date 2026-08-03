import { and, eq } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import {
  isServerFeatureEnabled,
  type ServerFeatureFlag,
} from '@/platform/config/feature-flags';
import { canonicalSha256 } from '@/platform/idempotency';
import { agencyFeatureProviderProjections } from '@/modules/program-config/infrastructure/db/schema';
import {
  parseGatedProviderIntent,
  type MarketerAssignmentIntent,
} from '../domain/gated-provider-intent';
import {
  MCardsProviderError,
  type ProviderConnection,
  type ProviderRequestEvidence,
  type ProviderResponse,
} from '../domain/provider-adapter';
import {
  ProviderCommandInvariantError,
  type ProviderCommandKind,
} from '../domain/provider-command';
import {
  externalConnections,
  providerCommandIntents,
  providerFeatureCatalogLinks,
  providerGatedIntents,
} from '../infrastructure/db/schema';
import { distributionOperations } from '../infrastructure/http/distribution-operations';
import { mensaMarketerOperations } from '../infrastructure/http/mensa-marketer-operations';
import {
  createMCardsProviderPorts,
  type MCardsProviderPorts,
} from '../infrastructure/http/provider-ports';
import { assertProviderWritesAllowed } from './provider-write-guard';

type Dependencies = {
  ports?: MCardsProviderPorts;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
};

type MarketerAuthority = {
  intentId: string;
  distributorOrganizationId: string;
  connection: ProviderConnection;
  connectionId: string;
  document: MarketerAssignmentIntent;
  contentHash: string;
};

export async function executeApprovedMarketerAssignmentIntent(
  database: Database,
  input: {
    userId: string;
    intentId: string;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const authority = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select({
          intentId: providerGatedIntents.id,
          intentKind: providerGatedIntents.intentKind,
          status: providerGatedIntents.status,
          distributorOrganizationId:
            providerGatedIntents.distributorOrganizationId,
          connectionId: externalConnections.id,
          environment: externalConnections.environment,
          apiBaseUrl: externalConnections.apiBaseUrl,
          credentialReference: externalConnections.credentialReference,
          capabilities: externalConnections.capabilities,
          document: providerGatedIntents.document,
          contentHash: providerGatedIntents.contentHash,
        })
        .from(providerGatedIntents)
        .innerJoin(
          externalConnections,
          eq(externalConnections.id, providerGatedIntents.connectionId)
        )
        .where(eq(providerGatedIntents.id, input.intentId))
        .limit(1);
      const row = rows[0];
      if (
        !row ||
        row.intentKind !== 'marketer_assignment' ||
        row.status !== 'approved'
      ) {
        throw new ProviderCommandInvariantError(
          'An approved Marketer assignment intent is required',
          'gated_provider_intent_not_approved'
        );
      }
      const document = parseGatedProviderIntent(
        'marketer_assignment',
        row.document
      ) as MarketerAssignmentIntent;
      const [featureLink] = await transaction
        .select({ featureKey: providerFeatureCatalogLinks.featureKey })
        .from(providerFeatureCatalogLinks)
        .where(
          and(
            eq(providerFeatureCatalogLinks.connectionId, row.connectionId),
            eq(
              providerFeatureCatalogLinks.providerFeatureExternalId,
              document.featureId
            ),
            eq(providerFeatureCatalogLinks.status, 'active')
          )
        )
        .limit(1);
      const [projection] = featureLink
        ? await transaction
            .select({
              desiredAllowed: agencyFeatureProviderProjections.desiredAllowed,
              expectedOperation:
                agencyFeatureProviderProjections.expectedOperation,
              reconciliationStatus:
                agencyFeatureProviderProjections.reconciliationStatus,
              providerAssignmentId:
                agencyFeatureProviderProjections.providerAssignmentId,
            })
            .from(agencyFeatureProviderProjections)
            .where(
              and(
                eq(
                  agencyFeatureProviderProjections.distributorOrganizationId,
                  row.distributorOrganizationId
                ),
                eq(
                  agencyFeatureProviderProjections.featureKey,
                  featureLink.featureKey
                )
              )
            )
            .limit(1)
        : [];
      if (
        document.operation.action === 'remove'
        && (
          !projection
          || projection.desiredAllowed
          || projection.expectedOperation !== 'marketer_assignment_reconcile'
          || projection.reconciliationStatus !== 'assignment_required'
          || projection.providerAssignmentId?.toLowerCase()
            !== document.operation.assignmentId.toLowerCase()
        )
      ) {
        throw new ProviderCommandInvariantError(
          'The approved assignment removal is stale or card cleanup is incomplete',
          'provider_assignment_removal_not_safe'
        );
      }
      if (document.operation.action !== 'remove' && projection?.desiredAllowed === false) {
        throw new ProviderCommandInvariantError(
          'The approved assignment expansion is no longer entitled',
          'provider_assignment_intent_stale'
        );
      }
      await assertProviderWritesAllowed(
        transaction,
        row.distributorOrganizationId
      );
      return {
        intentId: row.intentId,
        distributorOrganizationId: row.distributorOrganizationId,
        connection: {
          id: row.connectionId,
          environment: row.environment,
          apiBaseUrl: row.apiBaseUrl,
          credentialReference: row.credentialReference,
          capabilities: row.capabilities,
        },
        connectionId: row.connectionId,
        document,
        contentHash: row.contentHash,
      } satisfies MarketerAuthority;
    }
  );
  const operation = operationFor(authority.document);
  const flag = flagFor(authority.document);
  const enabled =
    dependencies.flagEnabled?.(flag) ?? isServerFeatureEnabled(flag);
  if (!enabled) {
    throw new ProviderCommandInvariantError(
      'This Marketer operation is disabled',
      'provider_command_disabled'
    );
  }

  const preflight = await readCompleteAssignments(
    ports,
    authority,
    `${input.requestId}:preflight`
  );
  const syndicationPreflight =
    authority.document.operation.action === 'update_syndication_settings'
      ? await readCompleteSyndications(
          ports,
          authority,
          `${input.requestId}:preflight:syndications`
        )
      : null;
  const current = assignmentForIntent(authority.document, preflight.data.assignments);
  const noop =
    authority.document.operation.action === 'update_syndication_settings'
      ? syndicationSettingsMatch(
          authority.document,
          syndicationPreflight?.data.syndications ?? []
        )
      : intentMatches(authority.document, current);
  const inputHash = await canonicalSha256({
    intentId: authority.intentId,
    contentHash: authority.contentHash,
    operationKey: operation.key,
    current: current ?? null,
  });
  const prepared = await persistMarketerCommand(database, {
    ...input,
    authority,
    operationKey: operation.key,
    commandKind: commandKindFor(authority.document),
    flag,
    inputHash,
    preflight,
    syndicationPreflight,
    noop,
  });
  if (prepared.replay || noop) return commandResult(prepared.command);

  let writeResult: ProviderResponse<unknown> | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    writeResult = await dispatchMarketerWrite(
      ports,
      authority,
      input.requestId
    );
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  let readback: Awaited<ReturnType<typeof readCompleteAssignments>> | null = null;
  let syndicationReadback: Awaited<
    ReturnType<typeof readCompleteSyndications>
  > | null = null;
  let readbackError: MCardsProviderError | null = null;
  if (!writeError || !isDefiniteWriteFailure(writeError)) {
    try {
      readback = await readCompleteAssignments(
        ports,
        authority,
        `${input.requestId}:readback`
      );
      if (
        authority.document.operation.action ===
        'update_syndication_settings'
      ) {
        syndicationReadback = await readCompleteSyndications(
          ports,
          authority,
          `${input.requestId}:readback:syndications`
        );
      }
    } catch (error) {
      if (!(error instanceof MCardsProviderError)) throw error;
      readbackError = error;
    }
  }
  const assignment = readback
    ? assignmentForIntent(authority.document, readback.data.assignments)
    : null;
  const coverage = assignment
    ? await readAssignmentCoverage(
        ports,
        authority,
        assignment.assignment_uuid,
        `${input.requestId}:coverage`
      )
    : null;
  return finalizeMarketerCommand(database, {
    ...input,
    authority,
    commandId: prepared.command.id,
    writeResult,
    writeError,
    readback,
    readbackError,
    syndicationReadback,
    coverage,
  });
}

function operationFor(document: MarketerAssignmentIntent) {
  switch (document.operation.action) {
    case 'create':
      return mensaMarketerOperations.createAssignment;
    case 'update':
      return mensaMarketerOperations.updateAssignment;
    case 'remove':
      return mensaMarketerOperations.removeAssignment;
    case 'update_syndication_settings':
      return mensaMarketerOperations.updateSyndicationSettings;
  }
}

function flagFor(document: MarketerAssignmentIntent): ServerFeatureFlag {
  switch (document.operation.action) {
    case 'create':
      return 'mcards.commands.marketer_assignment_create';
    case 'update':
      return 'mcards.commands.marketer_assignment_update';
    case 'remove':
      return 'mcards.commands.marketer_assignment_remove';
    case 'update_syndication_settings':
      return 'mcards.commands.marketer_syndication_settings';
  }
}

function commandKindFor(
  document: MarketerAssignmentIntent
): ProviderCommandKind {
  switch (document.operation.action) {
    case 'create':
      return 'marketer_assignment_create';
    case 'update':
      return 'marketer_assignment_update';
    case 'remove':
      return 'marketer_assignment_remove';
    case 'update_syndication_settings':
      return 'marketer_syndication_settings_update';
  }
}

async function readCompleteAssignments(
  ports: MCardsProviderPorts,
  authority: MarketerAuthority,
  requestId: string
) {
  let page = 1;
  let response = await ports.marketer.read(
    distributionOperations.marketerAssignments,
    {
      connection: authority.connection,
      correlationId: `${requestId}:page:${page}`,
      pathParameters: {
        feature_uuid: authority.document.featureId,
        syndication_uuid: authority.document.syndicationId,
      },
      query: { page, per_page: 100 },
    }
  );
  const assignments = [...response.data.assignments];
  while (assignments.length < response.data.pagination.total_count) {
    page += 1;
    if (page > 100) paginationLimit();
    response = await ports.marketer.read(
      distributionOperations.marketerAssignments,
      {
        connection: authority.connection,
        correlationId: `${requestId}:page:${page}`,
        pathParameters: {
          feature_uuid: authority.document.featureId,
          syndication_uuid: authority.document.syndicationId,
        },
        query: { page, per_page: 100 },
      }
    );
    assignments.push(...response.data.assignments);
  }
  return {
    ...response,
    data: {
      assignments,
      pagination: {
        ...response.data.pagination,
        page,
        count: assignments.length,
      },
    },
  };
}

async function readCompleteSyndications(
  ports: MCardsProviderPorts,
  authority: MarketerAuthority,
  requestId: string
) {
  let page = 1;
  let response = await ports.marketer.read(
    distributionOperations.marketerSyndications,
    {
      connection: authority.connection,
      correlationId: `${requestId}:page:${page}`,
      pathParameters: { feature_uuid: authority.document.featureId },
      query: { page, per_page: 100 },
    }
  );
  const syndications = [...response.data.syndications];
  while (syndications.length < response.data.pagination.total_count) {
    page += 1;
    if (page > 100) paginationLimit();
    response = await ports.marketer.read(
      distributionOperations.marketerSyndications,
      {
        connection: authority.connection,
        correlationId: `${requestId}:page:${page}`,
        pathParameters: { feature_uuid: authority.document.featureId },
        query: { page, per_page: 100 },
      }
    );
    syndications.push(...response.data.syndications);
  }
  return {
    ...response,
    data: {
      syndications,
      pagination: {
        ...response.data.pagination,
        page,
        count: syndications.length,
      },
    },
  };
}

function assignmentForIntent(
  document: MarketerAssignmentIntent,
  assignments: Array<{
    assignment_uuid: string;
    distributor_uuid: string;
    card_assignment_mode?: string | null;
  }>
) {
  const operation = document.operation;
  if (
    operation.action === 'update' ||
    operation.action === 'remove'
  ) {
    return assignments.find(
      ({ assignment_uuid }) =>
        assignment_uuid.toLowerCase() ===
        operation.assignmentId.toLowerCase()
    );
  }
  if (operation.action === 'create') {
    return assignments.find(
      ({ distributor_uuid }) =>
        distributor_uuid.toLowerCase() ===
        operation.distributorId.toLowerCase()
    );
  }
  return null;
}

function intentMatches(
  document: MarketerAssignmentIntent,
  assignment: ReturnType<typeof assignmentForIntent>
) {
  if (document.operation.action === 'remove') return !assignment;
  if (document.operation.action === 'update_syndication_settings') return false;
  if (!assignment) return false;
  return (
    assignment.card_assignment_mode === document.operation.cardAssignmentMode
  );
}

function syndicationSettingsMatch(
  document: MarketerAssignmentIntent,
  syndications: Array<{ syndication_uuid: string; assignment_mode?: string | null }>
) {
  if (document.operation.action !== 'update_syndication_settings') return false;
  const syndication = syndications.find(
    ({ syndication_uuid }) =>
      syndication_uuid.toLowerCase() === document.syndicationId.toLowerCase()
  );
  return syndication?.assignment_mode === document.operation.assignmentMode;
}

async function dispatchMarketerWrite(
  ports: MCardsProviderPorts,
  authority: MarketerAuthority,
  requestId: string
) {
  const pathParameters: Record<string, string> = {
    feature_uuid: authority.document.featureId,
    syndication_uuid: authority.document.syndicationId,
  };
  const operation = authority.document.operation;
  switch (operation.action) {
    case 'create':
      return ports.marketer.write(mensaMarketerOperations.createAssignment, {
        connection: authority.connection,
        correlationId: requestId,
        pathParameters,
        request: {
          distributor_uuid: operation.distributorId,
          card_assignment_mode: operation.cardAssignmentMode,
        },
      });
    case 'update':
      return ports.marketer.write(mensaMarketerOperations.updateAssignment, {
        connection: authority.connection,
        correlationId: requestId,
        pathParameters: {
          ...pathParameters,
          assignment_uuid: operation.assignmentId,
        },
        request: { card_assignment_mode: operation.cardAssignmentMode },
      });
    case 'remove':
      return ports.marketer.write(mensaMarketerOperations.removeAssignment, {
        connection: authority.connection,
        correlationId: requestId,
        pathParameters: {
          ...pathParameters,
          assignment_uuid: operation.assignmentId,
        },
        request: {},
      });
    case 'update_syndication_settings':
      return ports.marketer.write(
        mensaMarketerOperations.updateSyndicationSettings,
        {
          connection: authority.connection,
          correlationId: requestId,
          pathParameters,
          request: { assignment_mode: operation.assignmentMode },
        }
      );
  }
}

async function readAssignmentCoverage(
  ports: MCardsProviderPorts,
  authority: MarketerAuthority,
  assignmentId: string,
  requestId: string
) {
  const input = {
    connection: authority.connection,
    pathParameters: {
      feature_uuid: authority.document.featureId,
      syndication_uuid: authority.document.syndicationId,
      assignment_uuid: assignmentId,
    },
  };
  const [cards, summary] = await Promise.all([
    ports.marketer.read(distributionOperations.assignmentCards, {
      ...input,
      correlationId: `${requestId}:cards`,
    }),
    ports.marketer.read(distributionOperations.assignmentSummary, {
      ...input,
      correlationId: `${requestId}:summary`,
    }),
  ]);
  return {
    assignmentId,
    cards: cards.data.cards,
    summary: summary.data,
    evidence: [safeEvidence(cards.evidence), safeEvidence(summary.evidence)],
  };
}

async function persistMarketerCommand(
  database: Database,
  input: {
    userId: string;
    intentId: string;
    idempotencyKey: string;
    requestId: string;
    authority: MarketerAuthority;
    operationKey: string;
    commandKind: ProviderCommandKind;
    flag: ServerFeatureFlag;
    inputHash: string;
    preflight: Awaited<ReturnType<typeof readCompleteAssignments>>;
    syndicationPreflight: Awaited<
      ReturnType<typeof readCompleteSyndications>
    > | null;
    noop: boolean;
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
      const existing = await transaction
        .select()
        .from(providerCommandIntents)
        .where(
          and(
            eq(providerCommandIntents.createdByUserId, input.userId),
            eq(providerCommandIntents.operationKey, input.operationKey),
            eq(providerCommandIntents.idempotencyKey, input.idempotencyKey)
          )
        )
        .limit(1);
      if (existing[0]) {
        if (existing[0].inputHash !== input.inputHash) {
          throw new ProviderCommandInvariantError(
            'The idempotency key is bound to different Marketer intent',
            'provider_command_idempotency_conflict'
          );
        }
        return { replay: true as const, command: existing[0] };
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
          providerGatedIntentId: input.intentId,
          commandKind: input.commandKind,
          operationKey: input.operationKey,
          flagKey: input.flag,
          aggregateType: 'marketer_assignment',
          aggregateExternalId: input.authority.document.featureId,
          idempotencyKey: input.idempotencyKey,
          inputHash: input.inputHash,
          safeInput: {
            document: input.authority.document,
            assignments: input.preflight.data.assignments,
            syndications: input.syndicationPreflight?.data.syndications ?? [],
          },
          status: input.noop ? 'reconciled' : 'dispatching',
          mappingSetId: null,
          connectionId: input.authority.connectionId,
          dispatchCount: input.noop ? 0 : 1,
          reconciliationStatus: input.noop ? 'matched' : 'pending',
          safeReadback: input.noop
            ? { assignments: input.preflight.data.assignments }
            : null,
          createdAt: now,
          createdByUserId: input.userId,
          dispatchedAt: input.noop ? null : now,
          completedAt: input.noop ? now : null,
          reconciledAt: input.noop ? now : null,
          updatedAt: now,
        })
        .returning();
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: rows[0]!.id,
        action: input.noop
          ? 'mcards.marketer_command_noop'
          : 'mcards.marketer_command_dispatched',
        requestId: input.requestId,
        afterMetadata: {
          intentId: input.intentId,
          operationKey: input.operationKey,
          inputHash: input.inputHash,
        },
      });
      return { replay: false as const, command: rows[0]! };
    }
  );
}

async function finalizeMarketerCommand(
  database: Database,
  input: {
    userId: string;
    requestId: string;
    commandId: string;
    authority: MarketerAuthority;
    writeResult: ProviderResponse<unknown> | null;
    writeError: MCardsProviderError | null;
    readback: Awaited<ReturnType<typeof readCompleteAssignments>> | null;
    readbackError: MCardsProviderError | null;
    syndicationReadback: Awaited<
      ReturnType<typeof readCompleteSyndications>
    > | null;
    coverage: Awaited<ReturnType<typeof readAssignmentCoverage>> | null;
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
        .where(eq(providerCommandIntents.id, input.commandId))
        .limit(1)
        .for('update');
      const command = rows[0];
      if (!command) throw new ProviderCommandInvariantError('Command not found');
      if (command.status !== 'dispatching') return commandResult(command);
      const assignment = input.readback
        ? assignmentForIntent(
            input.authority.document,
            input.readback.data.assignments
          )
        : null;
      let matched =
        input.authority.document.operation.action ===
        'update_syndication_settings'
          ? syndicationSettingsMatch(
              input.authority.document,
              input.syndicationReadback?.data.syndications ?? []
            )
          : intentMatches(input.authority.document, assignment);
      if (
        matched &&
        input.coverage &&
        input.authority.document.selectedCardIds.length > 0
      ) {
        const covered = new Set(
          input.coverage.cards.map(({ distributor_card_uuid }) =>
            distributor_card_uuid.toLowerCase()
          )
        );
        matched = input.authority.document.selectedCardIds.every((cardId) =>
          covered.has(cardId.toLowerCase())
        );
      }
      const definiteFailure =
        input.writeError && isDefiniteWriteFailure(input.writeError);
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
            (input.writeResult?.data as Record<string, unknown> | undefined) ??
            null,
          errorCode:
            input.writeError?.code ?? input.readbackError?.code ?? null,
          requestEvidence:
            input.writeResult?.evidence ?? input.writeError?.evidence ?? null,
          reconciliationStatus,
          safeReadback: input.readback
            ? {
                assignments: input.readback.data.assignments,
                syndications:
                  input.syndicationReadback?.data.syndications ?? [],
                coverage: input.coverage,
              }
            : null,
          completedAt: now,
          reconciledAt: matched ? now : null,
          updatedAt: now,
        })
        .where(eq(providerCommandIntents.id, command.id));
      const [featureLink] = await transaction
        .select({ featureKey: providerFeatureCatalogLinks.featureKey })
        .from(providerFeatureCatalogLinks)
        .where(
          and(
            eq(
              providerFeatureCatalogLinks.connectionId,
              input.authority.connectionId
            ),
            eq(
              providerFeatureCatalogLinks.providerFeatureExternalId,
              input.authority.document.featureId
            ),
            eq(providerFeatureCatalogLinks.status, 'active')
          )
        )
        .limit(1);
      if (featureLink) {
        const removing = input.authority.document.operation.action === 'remove';
        await transaction
          .update(agencyFeatureProviderProjections)
          .set({
            providerAssignmentId: assignment?.assignment_uuid ?? null,
            expectedOperation: removing
              ? 'read_only_observation'
              : 'distributor_card_reconcile',
            reconciliationStatus: matched
              ? removing
                ? 'reconciled'
                : 'card_reconciliation_required'
              : 'divergent',
            lastAttemptAt: now,
            lastEvidence: {
              commandId: command.id,
              reconciliationStatus,
              assignmentId: assignment?.assignment_uuid ?? null,
              coverageObserved: Boolean(input.coverage),
              ...(removing
                ? {
                    cardCleanupVerifiedBeforeAssignmentRemoval: true,
                    adminSyndicationTreatment: 'retained_shared_by_default',
                  }
                : {}),
            },
            safeErrorCode:
              input.writeError?.code ?? input.readbackError?.code ?? null,
            safeErrorMessage: null,
            updatedAt: now,
            updatedByUserId: input.userId,
          })
          .where(
            and(
              eq(
                agencyFeatureProviderProjections.distributorOrganizationId,
                input.authority.distributorOrganizationId
              ),
              eq(
                agencyFeatureProviderProjections.featureKey,
                featureLink.featureKey
              )
            )
          );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: command.id,
        action: `mcards.marketer_${status}`,
        requestId: input.requestId,
        afterMetadata: {
          intentId: input.authority.intentId,
          operationKey: command.operationKey,
          status,
          reconciliationStatus,
          assignmentId: assignment?.assignment_uuid ?? null,
          coverageObserved: Boolean(input.coverage),
        },
      });
      const updated = await transaction
        .select()
        .from(providerCommandIntents)
        .where(eq(providerCommandIntents.id, command.id))
        .limit(1);
      return commandResult(updated[0]!);
    }
  );
}

function commandResult(command: typeof providerCommandIntents.$inferSelect) {
  return {
    commandId: command.id,
    status: command.status,
    reconciliationStatus: command.reconciliationStatus,
    operationKey: command.operationKey,
    providerRequestId:
      (command.requestEvidence as { providerRequestId?: string } | null)
        ?.providerRequestId ?? null,
  };
}

function paginationLimit(): never {
  throw new ProviderCommandInvariantError(
    'Provider assignment pagination exceeded the safety limit',
    'provider_pagination_limit'
  );
}

function safeEvidence(evidence: ProviderRequestEvidence) {
  return {
    operationKey: evidence.operationKey,
    connectionId: evidence.connectionId,
    correlationId: evidence.correlationId,
    providerRequestId: evidence.providerRequestId,
    attemptedAt: evidence.attemptedAt,
    succeededAt: evidence.succeededAt,
    attempts: evidence.attempts,
  };
}

function isDefiniteWriteFailure(error: MCardsProviderError) {
  return [
    'operation_unavailable',
    'connection_unavailable',
    'mapping_unavailable',
    'host_not_allowed',
    'credential_unavailable',
    'provider_authentication',
    'provider_authorization',
    'provider_not_found',
  ].includes(error.code);
}
