import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  isServerFeatureEnabled,
  type ServerFeatureFlag,
} from '@/platform/config/feature-flags';
import {
  parseProviderWebhookDesiredState,
  type ProviderWebhookAction,
  type ProviderWebhookDesiredState,
} from '../domain/provider-webhook-control';
import {
  MCardsProviderError,
  type ProviderRequestEvidence,
} from '../domain/provider-adapter';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import {
  externalConnections,
  providerCommandIntents,
  providerWebhookSubscriptions,
  providerWebhookVersions,
} from '../infrastructure/db/schema';
import {
  contractedWebhookEventTypes,
  mensaWebhookOperations,
} from '../infrastructure/http/mensa-webhook-operations';
import { distributionOperations } from '../infrastructure/http/distribution-operations';
import {
  createMCardsProviderPorts,
  type MCardsProviderPorts,
} from '../infrastructure/http/provider-ports';

const webhookFlag =
  'mcards.commands.webhook_subscriptions' as const satisfies ServerFeatureFlag;

export interface WebhookSecretResolver {
  resolve(reference: string): Promise<string>;
}

type Dependencies = {
  ports?: MCardsProviderPorts;
  flagEnabled?: (flag: ServerFeatureFlag) => boolean;
  secretResolver?: WebhookSecretResolver;
};

export async function executeProviderWebhookCommand(
  database: Database,
  input: {
    userId: string;
    connectionId: string;
    action: ProviderWebhookAction;
    subscriptionId?: string;
    expectedRevision?: number;
    desiredState?: unknown;
    idempotencyKey: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  const flagEnabled =
    dependencies.flagEnabled?.(webhookFlag)
    ?? isServerFeatureEnabled(webhookFlag);
  if (!flagEnabled) {
    throw new ProviderCommandInvariantError(
      'Webhook subscription commands are disabled',
      'provider_command_disabled'
    );
  }
  const document =
    input.action === 'delete'
      ? null
      : parseProviderWebhookDesiredState(input.desiredState);
  if (
    input.action !== 'create'
    && (!input.subscriptionId || !Number.isSafeInteger(input.expectedRevision))
  ) {
    throw new ProviderCommandInvariantError(
      'Webhook update/delete requires a subscription and expected revision',
      'provider_webhook_revision_required'
    );
  }
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  const resolver = dependencies.secretResolver ?? environmentWebhookSecrets;
  const operation = {
    create: mensaWebhookOperations.create,
    update: mensaWebhookOperations.update,
    delete: mensaWebhookOperations.remove,
  }[input.action];

  const prepared = await withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const [connection] = await transaction
        .select()
        .from(externalConnections)
        .where(
          and(
            eq(externalConnections.id, input.connectionId),
            eq(externalConnections.status, 'active')
          )
        )
        .limit(1);
      if (!connection) {
        throw new ProviderCommandInvariantError(
          'An active provider connection is required',
          'connection_unavailable'
        );
      }
      const inputHash = await canonicalSha256({
        connectionId: input.connectionId,
        action: input.action,
        subscriptionId: input.subscriptionId ?? null,
        expectedRevision: input.expectedRevision ?? null,
        document,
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

      let supportedEventTypes: string[] = [];
      let resolvedSecrets:
        | { basicAuthSecret: string; hmacSecret: string }
        | null = null;
      if (document) {
        const supported = await ports.webhooks.read(
          distributionOperations.supportedWebhookEvents,
          {
            connection,
            correlationId: `${input.requestId}:supported-events`,
          }
        );
        supportedEventTypes = supported.data.supported_event_types;
        if (
          !contractedWebhookEventTypes.includes(
            document.eventType as (typeof contractedWebhookEventTypes)[number]
          )
          || !supportedEventTypes.includes(document.eventType)
        ) {
          throw new ProviderCommandInvariantError(
            'The selected webhook event is not contracted and currently supported',
            'provider_webhook_event_unsupported'
          );
        }
        const [basicAuthSecret, hmacSecret] = await Promise.all([
          resolver.resolve(document.basicAuthSecretReference),
          resolver.resolve(document.hmacSecretReference),
        ]);
        if (
          !basicAuthSecret
          || !hmacSecret
          || basicAuthSecret === hmacSecret
        ) {
          throw new ProviderCommandInvariantError(
            'Webhook secret references did not resolve to separate values',
            'provider_webhook_secret_unavailable'
          );
        }
        resolvedSecrets = { basicAuthSecret, hmacSecret };
      }

      let subscription:
        typeof providerWebhookSubscriptions.$inferSelect;
      if (input.action === 'create') {
        const [created] = await transaction
          .insert(providerWebhookSubscriptions)
          .values({
            connectionId: input.connectionId,
            status: 'draft',
            revision: 1,
            createdByUserId: input.userId,
            updatedByUserId: input.userId,
          })
          .returning();
        subscription = created!;
      } else {
        const [current] = await transaction
          .select()
          .from(providerWebhookSubscriptions)
          .where(
            and(
              eq(providerWebhookSubscriptions.id, input.subscriptionId!),
              eq(
                providerWebhookSubscriptions.connectionId,
                input.connectionId
              )
            )
          )
          .limit(1)
          .for('update');
        if (!current || current.status === 'deleted') {
          throw new ProviderCommandInvariantError(
            'Webhook subscription was not found',
            'provider_webhook_not_found'
          );
        }
        if (
          current.revision !== input.expectedRevision
          || !current.providerWebhookExternalId
        ) {
          throw new ProviderCommandInvariantError(
            'Webhook desired state changed or has no reconciled provider identity',
            'provider_webhook_revision_conflict'
          );
        }
        const [updated] = await transaction
          .update(providerWebhookSubscriptions)
          .set({
            revision: current.revision + 1,
            status: 'draft',
            updatedAt: new Date(),
            updatedByUserId: input.userId,
          })
          .where(eq(providerWebhookSubscriptions.id, current.id))
          .returning();
        subscription = updated!;
      }
      const contentHash = await canonicalSha256({
        action: input.action,
        document,
      });
      const [version] = await transaction
        .insert(providerWebhookVersions)
        .values({
          subscriptionId: subscription.id,
          version: subscription.revision,
          action: input.action,
          schemaVersion: 1,
          document,
          contentHash,
          createdByUserId: input.userId,
        })
        .returning();
      const now = new Date();
      const [command] = await transaction
        .insert(providerCommandIntents)
        .values({
          scopeType: 'platform',
          distributorOrganizationId: null,
          providerWebhookVersionId: version!.id,
          commandKind: `webhook_${input.action}` as const,
          operationKey: operation.key,
          flagKey: webhookFlag,
          aggregateType: 'webhook_subscription',
          aggregateExternalId: subscription.id,
          idempotencyKey: input.idempotencyKey,
          inputHash,
          safeInput: {
            action: input.action,
            subscriptionId: subscription.id,
            revision: subscription.revision,
            providerWebhookId:
              subscription.providerWebhookExternalId ?? null,
            eventType: document?.eventType ?? null,
            webhookUrl: document?.webhookUrl ?? null,
            secretReferences: document
              ? {
                  basicAuth: document.basicAuthSecretReference,
                  hmac: document.hmacSecretReference,
                }
              : null,
            secretValuesPersisted: false,
            supportedEventTypes,
          },
          status: 'dispatching',
          mappingSetId: null,
          connectionId: input.connectionId,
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
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: command!.id,
        action: `mcards.webhook_${input.action}_dispatched`,
        requestId: input.requestId,
        afterMetadata: {
          connectionId: input.connectionId,
          subscriptionId: subscription.id,
          revision: subscription.revision,
          contentHash,
          eventType: document?.eventType ?? null,
          secretReferencesOnly: true,
        },
      });
      return {
        replay: null,
        commandId: command!.id,
        connection,
        subscription,
        document,
        resolvedSecrets,
      } as const;
    }
  );
  if (prepared.replay) return commandResult(prepared.replay);
  if (!prepared.connection || !prepared.subscription || !prepared.commandId) {
    invalidPreparedState();
  }
  const providerWebhookId =
    prepared.subscription.providerWebhookExternalId ?? null;
  const request = prepared.document && prepared.resolvedSecrets
    ? providerWebhookRequest(prepared.document, prepared.resolvedSecrets)
    : {};
  let writeResult:
    | {
        data: {
          webhook_uuid: string;
          webhook_url: string;
          status?: string | null;
          webhook_name?: string | null;
          originator_identifier?: string | null;
          webhook_event_type: string;
        };
        evidence: ProviderRequestEvidence;
      }
    | null = null;
  let writeError: MCardsProviderError | null = null;
  try {
    if (input.action === 'create') {
      writeResult = await ports.webhooks.write(mensaWebhookOperations.create, {
        connection: prepared.connection,
        correlationId: input.requestId,
        pathParameters: {},
        request: request as ReturnType<typeof providerWebhookRequest>,
      });
    } else if (input.action === 'update') {
      writeResult = await ports.webhooks.write(mensaWebhookOperations.update, {
        connection: prepared.connection,
        correlationId: input.requestId,
        pathParameters: { webhook_uuid: providerWebhookId! },
        request: request as ReturnType<typeof providerWebhookRequest>,
      });
    } else {
      writeResult = await ports.webhooks.write(mensaWebhookOperations.remove, {
        connection: prepared.connection,
        correlationId: input.requestId,
        pathParameters: { webhook_uuid: providerWebhookId! },
        request: {},
      });
    }
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    writeError = error;
  }
  const observedId =
    writeResult?.data.webhook_uuid ?? providerWebhookId;
  const readback = await readWebhookAfterWrite(ports, {
    connection: prepared.connection,
    webhookId: observedId,
    action: input.action,
    requestId: input.requestId,
    writeError,
  });
  const matched =
    input.action === 'delete'
      ? readback.deleted
      : Boolean(
          prepared.document
          && readback.data
          && webhookMatches(prepared.document, readback.data)
        );
  return finalizeWebhookCommand(database, {
    userId: input.userId,
    requestId: input.requestId,
    commandId: prepared.commandId,
    subscriptionId: prepared.subscription.id,
    action: input.action,
    desiredStatus: prepared.document?.status ?? 'deleted',
    providerWebhookId: observedId,
    writeResult,
    writeError,
    readbackError: readback.error,
    matched,
    safeReadback: readback.data
      ? {
          webhook: readback.data,
          matched,
          evidence: safeEvidence(readback.evidence!),
        }
      : readback.deleted
        ? { deleted: true, matched: true }
        : null,
  });
}

export async function listProviderWebhookDesiredState(
  database: Database,
  input: { userId: string; connectionId?: string; requestId: string }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const roots = await transaction
        .select()
        .from(providerWebhookSubscriptions)
        .where(
          input.connectionId
            ? eq(
                providerWebhookSubscriptions.connectionId,
                input.connectionId
              )
            : undefined
        )
        .orderBy(desc(providerWebhookSubscriptions.updatedAt))
        .limit(200);
      const results = [];
      for (const root of roots) {
        const [version] = await transaction
          .select()
          .from(providerWebhookVersions)
          .where(eq(providerWebhookVersions.subscriptionId, root.id))
          .orderBy(desc(providerWebhookVersions.version))
          .limit(1);
        results.push({
          subscriptionId: root.id,
          connectionId: root.connectionId,
          providerWebhookId: root.providerWebhookExternalId,
          status: root.status,
          revision: root.revision,
          lastReconciledAt: root.lastReconciledAt?.toISOString() ?? null,
          action: version?.action ?? null,
          desiredState: version?.document
            ? parseProviderWebhookDesiredState(version.document)
            : null,
          contentHash: version?.contentHash ?? null,
          secretValuesExposed: false,
        });
      }
      return {
        subscriptions: results,
        deliveryProcessing: {
          enabled: false,
          gate: 'D10',
          reason:
            'Signed envelope, replay, retry, and response contracts remain unresolved.',
        },
      };
    }
  );
}

async function finalizeWebhookCommand(
  database: Database,
  input: {
    userId: string;
    requestId: string;
    commandId: string;
    subscriptionId: string;
    action: ProviderWebhookAction;
    desiredStatus: 'active' | 'inactive' | 'deleted';
    providerWebhookId: string | null;
    writeResult: {
      data: Record<string, unknown>;
      evidence: ProviderRequestEvidence;
    } | null;
    writeError: MCardsProviderError | null;
    readbackError: MCardsProviderError | null;
    matched: boolean;
    safeReadback: Record<string, unknown> | null;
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
      const [command] = await transaction
        .select()
        .from(providerCommandIntents)
        .where(eq(providerCommandIntents.id, input.commandId))
        .limit(1)
        .for('update');
      if (!command) invalidPreparedState();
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
          providerResponseHash: input.writeResult
            ? await canonicalSha256(input.writeResult.data)
            : null,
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
      await transaction
        .update(providerWebhookSubscriptions)
        .set({
          providerWebhookExternalId:
            input.providerWebhookId ?? undefined,
          status:
            reconciliationStatus === 'matched'
              ? input.desiredStatus
              : status === 'failed'
                ? 'draft'
                : 'ambiguous',
          lastReconciledAt:
            reconciliationStatus === 'matched' ? now : null,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(providerWebhookSubscriptions.id, input.subscriptionId));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: null,
        targetType: 'provider_command',
        targetId: command.id,
        action: `mcards.webhook_${input.action}_completed`,
        requestId: input.requestId,
        afterMetadata: {
          status,
          reconciliationStatus,
          providerWebhookId: input.providerWebhookId,
          secretValuesPersisted: false,
        },
      });
      return {
        commandId: command.id,
        subscriptionId: input.subscriptionId,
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

async function readWebhookAfterWrite(
  ports: MCardsProviderPorts,
  input: {
    connection: Parameters<
      MCardsProviderPorts['webhooks']['read']
    >[1]['connection'];
    webhookId: string | null;
    action: ProviderWebhookAction;
    requestId: string;
    writeError: MCardsProviderError | null;
  }
) {
  if (
    !input.webhookId
    || (input.writeError && isDefiniteWriteFailure(input.writeError))
  ) {
    return { data: null, evidence: null, error: null, deleted: false };
  }
  try {
    const result = await ports.webhooks.read(distributionOperations.webhook, {
      connection: input.connection,
      correlationId: `${input.requestId}:readback`,
      pathParameters: { webhook_uuid: input.webhookId },
    });
    return {
      data: result.data.webhook,
      evidence: result.evidence,
      error: null,
      deleted: false,
    };
  } catch (error) {
    if (!(error instanceof MCardsProviderError)) throw error;
    if (input.action === 'delete' && error.code === 'provider_not_found') {
      return { data: null, evidence: null, error: null, deleted: true };
    }
    return { data: null, evidence: null, error, deleted: false };
  }
}

function providerWebhookRequest(
  document: ProviderWebhookDesiredState,
  secrets: { basicAuthSecret: string; hmacSecret: string }
) {
  return {
    webhook_url: document.webhookUrl,
    webhook_name: document.webhookName,
    originator_identifier: document.originatorIdentifier,
    status: document.status,
    webhook_event_type:
      document.eventType as (typeof contractedWebhookEventTypes)[number],
    basic_auth_username: document.basicAuthUsername,
    basic_auth_secret: secrets.basicAuthSecret,
    hmac_secret: secrets.hmacSecret,
  };
}

function webhookMatches(
  expected: ProviderWebhookDesiredState,
  observed: {
    webhook_url: string;
    webhook_name?: string | null;
    originator_identifier?: string | null;
    status?: string | null;
    webhook_event_type: string;
  }
) {
  return (
    observed.webhook_url === expected.webhookUrl
    && observed.webhook_name === expected.webhookName
    && observed.originator_identifier === expected.originatorIdentifier
    && observed.status === expected.status
    && observed.webhook_event_type === expected.eventType
  );
}

function isDefiniteWriteFailure(error: MCardsProviderError) {
  return [
    'operation_unavailable',
    'connection_unavailable',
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

const environmentWebhookSecrets: WebhookSecretResolver = {
  async resolve(reference) {
    if (!reference.startsWith('env:')) {
      throw new ProviderCommandInvariantError(
        'No secret-manager resolver is configured for this reference',
        'provider_webhook_secret_unavailable'
      );
    }
    const name = reference.slice(4);
    const value = process.env[name];
    if (!value) {
      throw new ProviderCommandInvariantError(
        'Webhook secret is unavailable',
        'provider_webhook_secret_unavailable'
      );
    }
    return value;
  },
};

function idempotencyConflict(): never {
  throw new ProviderCommandInvariantError(
    'The idempotency key is already bound to different webhook intent',
    'provider_command_idempotency_conflict'
  );
}

function invalidPreparedState(): never {
  throw new ProviderCommandInvariantError(
    'Webhook command preparation is incomplete',
    'provider_command_invalid_state'
  );
}

function commandResult(command: typeof providerCommandIntents.$inferSelect) {
  return {
    commandId: command.id,
    subscriptionId: command.aggregateExternalId,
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
