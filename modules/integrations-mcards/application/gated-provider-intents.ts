import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import type { AuthorizationDecision } from '@/modules/identity-access/domain/authorization';
import { agencyFeatureProviderProjections } from '@/modules/program-config/infrastructure/db/schema';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  parseGatedProviderIntent,
  type CurrencyRestrictionIntent,
  type GatedProviderIntentDocument,
  type MarketerAssignmentIntent,
  type RoundUpIntent,
} from '../domain/gated-provider-intent';
import { ProviderCommandInvariantError } from '../domain/provider-command';
import {
  agencyMarketerMappings,
  externalConnections,
  externalMappings,
  mCardsMappingSets,
  providerFeatureCatalogLinks,
  providerGatedIntents,
} from '../infrastructure/db/schema';
import type { MCardsProviderPorts } from '../infrastructure/http/provider-ports';
import { createMCardsProviderPorts } from '../infrastructure/http/provider-ports';
import { lyraHierarchyOperations } from '../infrastructure/http/lyra-operations';
import { assertCardholderBelongsToMappedPrograms } from '../domain/lyra-dtos';
import { loadAgencyDistributionDiagnostics } from './distribution-diagnostics';
import {
  assertProviderWritesAllowed,
  ProviderWritesBlockedError,
} from './provider-write-guard';

type Dependencies = {
  ports?: MCardsProviderPorts;
};

export async function requestMarketerAssignmentIntent(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    distributorOrganizationId: string;
    connectionId: string;
    document: unknown;
    requestNote: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  const document = parseGatedProviderIntent(
    'marketer_assignment',
    input.document
  ) as MarketerAssignmentIntent;
  const requestNote = validNote(input.requestNote, 'request');
  const assignmentId =
    document.operation.action === 'update'
    || document.operation.action === 'remove'
      ? document.operation.assignmentId
      : undefined;
  const diagnostics = await loadAgencyDistributionDiagnostics(
    database,
    {
      userId: input.userId,
      partnerOrganizationId: input.partnerOrganizationId,
      featureId: document.featureId,
      syndicationId: document.syndicationId,
      assignmentId,
      requestId: `${input.requestId}:preflight`,
      page: 1,
      perPage: 100,
    },
    dependencies
  );
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const [agencyMapping] = await transaction
        .select()
        .from(agencyMarketerMappings)
        .where(
          and(
            eq(
              agencyMarketerMappings.partnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(agencyMarketerMappings.connectionId, input.connectionId),
            eq(
              agencyMarketerMappings.marketerExternalId,
              document.marketerId
            ),
            eq(agencyMarketerMappings.status, 'active')
          )
        )
        .limit(1);
      if (
        !agencyMapping
        || agencyMapping.id !== diagnostics.mapping.id
        || diagnostics.mapping.connectionId !== input.connectionId
      ) {
        invalidChain('The reviewed Agency and Marketer mapping is unavailable');
      }
      const [mappingSet] = await transaction
        .select()
        .from(mCardsMappingSets)
        .where(
          and(
            eq(
              mCardsMappingSets.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(mCardsMappingSets.connectionId, input.connectionId),
            eq(mCardsMappingSets.status, 'active')
          )
        )
        .limit(1);
      if (!mappingSet) {
        invalidChain('The governed Distributor has no active provider mapping');
      }
      const resources = await transaction
        .select({
          resourceType: externalMappings.resourceType,
          externalId: externalMappings.externalId,
        })
        .from(externalMappings)
        .where(eq(externalMappings.mappingSetId, mappingSet.id));
      const providerDistributorId = resourceId(resources, 'distributor');
      const [featureLink] = await transaction
        .select({ featureKey: providerFeatureCatalogLinks.featureKey })
        .from(providerFeatureCatalogLinks)
        .where(
          and(
            eq(providerFeatureCatalogLinks.connectionId, input.connectionId),
            eq(
              providerFeatureCatalogLinks.providerFeatureExternalId,
              document.featureId
            ),
            eq(providerFeatureCatalogLinks.status, 'active')
          )
        )
        .limit(1);
      if (!featureLink) {
        invalidChain('The provider feature has no reviewed local catalog link');
      }
      const cardIds = new Set(
        resources
          .filter(({ resourceType }) => resourceType === 'distributor_card')
          .map(({ externalId }) => externalId.toLowerCase())
      );
      const selectedCards = document.selectedCardIds.map((id) =>
        id.toLowerCase()
      );
      if (
        selectedCards.some((cardId) => !cardIds.has(cardId))
        || selectedCards.some(
          (cardId) =>
            !diagnostics.programs.some(
              ({ distributor_card_uuid }) =>
                distributor_card_uuid.toLowerCase() === cardId
            )
        )
      ) {
        invalidChain('Every selected card must be locally governed and mapped');
      }
      const syndication = diagnostics.selectedFeature?.syndications.find(
        ({ syndication_uuid }) =>
          syndication_uuid.toLowerCase()
          === document.syndicationId.toLowerCase()
      );
      if (
        !syndication
        || syndication.business_uuid.toLowerCase()
          !== document.marketerId.toLowerCase()
      ) {
        invalidChain('The syndication does not belong to the mapped Marketer');
      }
      if (document.operation.action === 'create') {
        if (
          document.operation.distributorId.toLowerCase()
          !== providerDistributorId
        ) {
          invalidChain('The assignment targets a different Distributor');
        }
      } else if (
        document.operation.action === 'update'
        || document.operation.action === 'remove'
      ) {
        const selected =
          diagnostics.selectedFeature?.selectedSyndication?.selectedAssignment;
        if (
          !selected
          || selected.assignment_uuid.toLowerCase()
            !== document.operation.assignmentId.toLowerCase()
          || selected.distributor_uuid.toLowerCase() !== providerDistributorId
        ) {
          invalidChain('The assignment does not belong to the mapped chain');
        }
      }
      let transferWritesAllowed = true;
      try {
        await assertProviderWritesAllowed(
          transaction,
          input.distributorOrganizationId
        );
      } catch (error) {
        if (!(error instanceof ProviderWritesBlockedError)) throw error;
        transferWritesAllowed = false;
      }
      const contentHash = await canonicalSha256(document);
      const existing = await transaction
        .select()
        .from(providerGatedIntents)
        .where(
          and(
            eq(providerGatedIntents.intentKind, 'marketer_assignment'),
            eq(
              providerGatedIntents.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(
              providerGatedIntents.aggregateExternalId,
              document.featureId
            ),
            eq(providerGatedIntents.contentHash, contentHash)
          )
        )
        .limit(1);
      if (existing[0]) return gatedIntentResult(existing[0]);
      const gateCode =
        document.operation.action === 'remove'
          ? 'D04_D05'
          : 'D04_D05_D11';
      const rows = await transaction
        .insert(providerGatedIntents)
        .values({
          intentKind: 'marketer_assignment',
          partnerOrganizationId: input.partnerOrganizationId,
          distributorOrganizationId: input.distributorOrganizationId,
          connectionId: input.connectionId,
          mappingSetId: mappingSet.id,
          agencyMarketerMappingId: agencyMapping.id,
          aggregateExternalId: document.featureId,
          schemaVersion: 1,
          document,
          contentHash,
          status: 'requested',
          gateCode,
          safePreflight: {
            providerDistributorId,
            selectedCardIds: selectedCards,
            marketerId: diagnostics.marketer.id,
            syndicationId: document.syndicationId,
            assignmentId: assignmentId ?? null,
            transferWritesAllowed,
            coverage: diagnostics.coverage,
            evidence: diagnostics.evidence,
          },
          requestNote,
          requestedByUserId: input.userId,
        })
        .returning();
      const intent = rows[0]!;
      const attemptedAt = new Date();
      await transaction
        .update(agencyFeatureProviderProjections)
        .set({
          connectionId: input.connectionId,
          agencyMarketerMappingId: agencyMapping.id,
          mappingSetId: mappingSet.id,
          providerFeatureId: document.featureId,
          providerSyndicationId: document.syndicationId,
          providerDistributorId,
          providerAssignmentId: assignmentId ?? null,
          expectedOperation: 'marketer_assignment_reconcile',
          reconciliationStatus: 'assignment_required',
          lastAttemptAt: attemptedAt,
          lastEvidence: {
            intentId: intent.id,
            status: intent.status,
            operation: document.operation.action,
          },
          safeErrorCode: null,
          safeErrorMessage: null,
          updatedAt: attemptedAt,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(
              agencyFeatureProviderProjections.partnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(
              agencyFeatureProviderProjections.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(
              agencyFeatureProviderProjections.featureKey,
              featureLink.featureKey
            )
          )
        );
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.partnerOrganizationId,
        targetType: 'provider_gated_intent',
        targetId: intent.id,
        action: 'mcards.marketer_assignment_intent_requested',
        requestId: input.requestId,
        afterMetadata: {
          distributorOrganizationId: input.distributorOrganizationId,
          connectionId: input.connectionId,
          contentHash,
          gateCode,
          transferWritesAllowed,
          operation: document.operation.action,
        },
      });
      return gatedIntentResult(intent);
    }
  );
}

export async function reviewGatedProviderIntent(
  database: Database,
  input: {
    userId: string;
    intentId: string;
    decision: 'approved' | 'rejected';
    reviewNote: string;
    requestId: string;
  }
) {
  const reviewNote = validNote(input.reviewNote, 'review');
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const now = new Date();
      const rows = await transaction
        .update(providerGatedIntents)
        .set({
          status: input.decision,
          reviewedAt: now,
          reviewedByUserId: input.userId,
          reviewNote,
          updatedAt: now,
        })
        .where(
          and(
            eq(providerGatedIntents.id, input.intentId),
            inArray(providerGatedIntents.status, ['requested', 'blocked'])
          )
        )
        .returning();
      const intent = rows[0];
      if (!intent) {
        throw new ProviderCommandInvariantError(
          'The gated provider intent is not reviewable',
          'gated_provider_intent_state_conflict'
        );
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: intent.partnerOrganizationId,
        targetType: 'provider_gated_intent',
        targetId: intent.id,
        action: `mcards.gated_provider_intent_${input.decision}`,
        requestId: input.requestId,
        afterMetadata: {
          intentKind: intent.intentKind,
          gateCode: intent.gateCode,
          reviewNote,
          providerDispatchAvailable:
            intent.intentKind === 'marketer_assignment' &&
            input.decision === 'approved',
        },
      });
      return gatedIntentResult(intent);
    }
  );
}

export async function listPartnerMarketerAssignmentIntents(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select()
        .from(providerGatedIntents)
        .where(
          and(
            eq(providerGatedIntents.intentKind, 'marketer_assignment'),
            eq(
              providerGatedIntents.partnerOrganizationId,
              input.partnerOrganizationId
            )
          )
        )
        .orderBy(desc(providerGatedIntents.requestedAt))
        .limit(100);
      return {
        intents: rows.map(gatedIntentResult),
        executionPolicy: {
          agencyRole: 'request_or_moderate' as const,
          providerExecutor: 'platform_only' as const,
          providerDispatchAvailable: true as const,
          operationFlags: [
            'mcards.commands.marketer_assignment_create',
            'mcards.commands.marketer_assignment_update',
            'mcards.commands.marketer_assignment_remove',
            'mcards.commands.marketer_syndication_settings',
          ] as const,
          gates: ['D04', 'D05', 'D11'] as const,
        },
      };
    }
  );
}

export async function listPlatformGatedProviderIntents(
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
      const rows = await transaction
        .select()
        .from(providerGatedIntents)
        .orderBy(desc(providerGatedIntents.requestedAt))
        .limit(200);
      return rows.map(gatedIntentResult);
    }
  );
}

export async function requestCurrencyRestrictionIntent(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    document: unknown;
    requestNote: string;
    requestId: string;
  }
) {
  const document = parseGatedProviderIntent(
    'currency_restrictions',
    input.document
  ) as CurrencyRestrictionIntent;
  return requestDistributorGatedIntent(database, {
    ...input,
    intentKind: 'currency_restrictions',
    document,
    aggregateExternalId: document.currencyId,
    gateCode: 'D13',
    requiredResource: {
      type: 'currency',
      id: document.currencyId,
    },
  });
}

export async function requestRoundUpIntent(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    document: unknown;
    requestNote: string;
    requestId: string;
  },
  dependencies: Dependencies = {}
) {
  const document = parseGatedProviderIntent(
    'round_up',
    input.document
  ) as RoundUpIntent;
  const ports = dependencies.ports ?? createMCardsProviderPorts();
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.write',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'distributor') {
        throw new ProviderCommandInvariantError(
          'A Distributor workspace is required',
          'distributor_workspace_required'
        );
      }
      const mapping = await loadDistributorGatedMapping(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        requiredResource: {
          type: 'distributor_card',
          id: document.distributorCardId,
        },
      });
      const mappedCardIds = mapping.resources
        .filter(({ resourceType }) => resourceType === 'distributor_card')
        .map(({ externalId }) => externalId);
      if (document.scope === 'card') {
        const current = await ports.distributors.read(
          lyraHierarchyOperations.cardholder,
          {
            connection: mapping.connection,
            correlationId: `${input.requestId}:preflight`,
            pathParameters: { cardholder_uuid: document.cardholderId },
          }
        );
        if (
          current.data.cardholder_uuid.toLowerCase()
            !== document.cardholderId.toLowerCase()
        ) {
          invalidChain('The provider returned a different cardholder');
        }
        try {
          assertCardholderBelongsToMappedPrograms(
            current.data,
            mappedCardIds
          );
        } catch {
          invalidChain('The cardholder is outside the mapped Distributor');
        }
        const selectedCard = current.data.cardholder_cards.find(
          ({ cardholder_card_uuid, distributor_card }) =>
            cardholder_card_uuid.toLowerCase()
              === document.cardId.toLowerCase()
            && distributor_card.distributor_card_uuid.toLowerCase()
              === document.distributorCardId.toLowerCase()
        );
        if (!selectedCard) {
          invalidChain('The round-up card does not belong to the mapped program');
        }
      }
      return insertDistributorGatedIntent(transaction, {
        userId: input.userId,
        distributorOrganizationId: input.distributorOrganizationId,
        intentKind: 'round_up',
        document,
        aggregateExternalId:
          document.scope === 'card'
            ? document.cardId
            : document.distributorCardId,
        gateCode: 'D14',
        requestNote: validNote(input.requestNote, 'request'),
        requestId: input.requestId,
        decision,
        mapping,
        safePreflight: {
          scope: document.scope,
          distributorCardId: document.distributorCardId.toLowerCase(),
          cardholderId:
            document.scope === 'card'
              ? document.cardholderId.toLowerCase()
              : null,
          cardId:
            document.scope === 'card'
              ? document.cardId.toLowerCase()
              : null,
          accountingPolicyState: 'unresolved',
        },
      });
    }
  );
}

export async function listDistributorGatedProviderIntents(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select()
        .from(providerGatedIntents)
        .where(
          eq(
            providerGatedIntents.distributorOrganizationId,
            input.distributorOrganizationId
          )
        )
        .orderBy(desc(providerGatedIntents.requestedAt))
        .limit(100);
      return {
        intents: rows.map(gatedIntentResult),
        gates: {
          currencyRestrictions: 'D13',
          roundUp: 'D14',
          providerDispatchAvailable: false,
        },
      };
    }
  );
}

async function requestDistributorGatedIntent(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    intentKind: 'currency_restrictions';
    document: CurrencyRestrictionIntent;
    aggregateExternalId: string;
    gateCode: 'D13';
    requiredResource: { type: string; id: string };
    requestNote: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.write',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'distributor') {
        throw new ProviderCommandInvariantError(
          'A Distributor workspace is required',
          'distributor_workspace_required'
        );
      }
      const mapping = await loadDistributorGatedMapping(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        requiredResource: input.requiredResource,
      });
      return insertDistributorGatedIntent(transaction, {
        ...input,
        requestNote: validNote(input.requestNote, 'request'),
        decision,
        mapping,
        safePreflight: {
          currencyId: input.document.currencyId.toLowerCase(),
          ruleCount: input.document.rules.length,
          restrictionTypes: [
            ...new Set(
              input.document.rules.map(({ restrictionType }) => restrictionType)
            ),
          ].sort(),
          precedenceState: 'unresolved',
        },
      });
    }
  );
}

async function loadDistributorGatedMapping(
  transaction: DatabaseTransaction,
  input: {
    distributorOrganizationId: string;
    requiredResource: { type: string; id: string };
  }
) {
  const [mappingSet] = await transaction
    .select()
    .from(mCardsMappingSets)
    .where(
      and(
        eq(
          mCardsMappingSets.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        eq(mCardsMappingSets.status, 'active')
      )
    )
    .limit(1);
  if (!mappingSet) {
    invalidChain('The Distributor has no active provider mapping');
  }
  const resources = await transaction
    .select({
      resourceType: externalMappings.resourceType,
      externalId: externalMappings.externalId,
    })
    .from(externalMappings)
    .where(eq(externalMappings.mappingSetId, mappingSet.id));
  if (
    !resources.some(
      ({ resourceType, externalId }) =>
        resourceType === input.requiredResource.type
        && externalId.toLowerCase() === input.requiredResource.id.toLowerCase()
    )
  ) {
    invalidChain(
      `The selected ${input.requiredResource.type} is not locally mapped`
    );
  }
  const [connection] = await transaction
    .select()
    .from(externalConnections)
    .where(eq(externalConnections.id, mappingSet.connectionId))
    .limit(1);
  if (!connection) invalidChain('The provider connection is unavailable');
  return {
    mappingSetId: mappingSet.id,
    connection,
    resources,
  };
}

async function insertDistributorGatedIntent(
  transaction: DatabaseTransaction,
  input: {
    userId: string;
    distributorOrganizationId: string;
    intentKind: 'currency_restrictions' | 'round_up';
    document: CurrencyRestrictionIntent | RoundUpIntent;
    aggregateExternalId: string;
    gateCode: 'D13' | 'D14';
    requestNote: string;
    requestId: string;
    decision: AuthorizationDecision;
    mapping: Awaited<ReturnType<typeof loadDistributorGatedMapping>>;
    safePreflight: Record<string, unknown>;
  }
) {
  let transferWritesAllowed = true;
  try {
    await assertProviderWritesAllowed(
      transaction,
      input.distributorOrganizationId
    );
  } catch (error) {
    if (!(error instanceof ProviderWritesBlockedError)) throw error;
    transferWritesAllowed = false;
  }
  const contentHash = await canonicalSha256(input.document);
  const [existing] = await transaction
    .select()
    .from(providerGatedIntents)
    .where(
      and(
        eq(providerGatedIntents.intentKind, input.intentKind),
        eq(
          providerGatedIntents.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        eq(
          providerGatedIntents.aggregateExternalId,
          input.aggregateExternalId
        ),
        eq(providerGatedIntents.contentHash, contentHash)
      )
    )
    .limit(1);
  if (existing) return gatedIntentResult(existing);
  const [intent] = await transaction
    .insert(providerGatedIntents)
    .values({
      intentKind: input.intentKind,
      partnerOrganizationId: null,
      distributorOrganizationId: input.distributorOrganizationId,
      connectionId: input.mapping.connection.id,
      mappingSetId: input.mapping.mappingSetId,
      agencyMarketerMappingId: null,
      aggregateExternalId: input.aggregateExternalId,
      schemaVersion: 1,
      document: input.document,
      contentHash,
      status: transferWritesAllowed ? 'requested' : 'blocked',
      gateCode: input.gateCode,
      safePreflight: {
        ...input.safePreflight,
        transferWritesAllowed,
        providerDispatchAvailable: false,
      },
      requestNote: input.requestNote,
      requestedByUserId: input.userId,
    })
    .returning();
  await appendAuditEvent(transaction, {
    ...auditActorFromAuthorization(input.userId, input.decision),
    selectedOrganizationId: input.distributorOrganizationId,
    targetType: 'provider_gated_intent',
    targetId: intent!.id,
    action: `mcards.${input.intentKind}_intent_requested`,
    requestId: input.requestId,
    afterMetadata: {
      contentHash,
      gateCode: input.gateCode,
      transferWritesAllowed,
      providerDispatchAvailable: false,
    },
  });
  return gatedIntentResult(intent!);
}

function resourceId(
  resources: readonly { resourceType: string; externalId: string }[],
  resourceType: string
) {
  const values = resources.filter(
    (resource) => resource.resourceType === resourceType
  );
  if (values.length !== 1) {
    invalidChain(`The mapping requires exactly one ${resourceType}`);
  }
  return values[0]!.externalId.toLowerCase();
}

function validNote(value: string, kind: 'request' | 'review') {
  const note = value.trim();
  if (note.length < 8 || note.length > 2_000) {
    throw new ProviderCommandInvariantError(
      `The ${kind} note must contain 8 to 2000 characters`,
      'gated_provider_intent_note_invalid'
    );
  }
  return note;
}

function invalidChain(message: string): never {
  throw new ProviderCommandInvariantError(
    message,
    'provider_distribution_chain_mismatch'
  );
}

function gatedIntentResult(
  row: typeof providerGatedIntents.$inferSelect
) {
  return {
    intentId: row.id,
    intentKind: row.intentKind,
    partnerOrganizationId: row.partnerOrganizationId,
    distributorOrganizationId: row.distributorOrganizationId,
    connectionId: row.connectionId,
    aggregateExternalId: row.aggregateExternalId,
    document: parseGatedProviderIntent(row.intentKind, row.document),
    contentHash: row.contentHash,
    status: row.status,
    gateCode: row.gateCode,
    safePreflight: row.safePreflight,
    requestNote: row.requestNote,
    requestedAt: row.requestedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewNote: row.reviewNote,
    providerDispatchAvailable:
      row.intentKind === 'marketer_assignment' && row.status === 'approved',
  };
}

export function assertGatedProviderIntentHasNoDispatcher(
  document: GatedProviderIntentDocument
): never {
  void document;
  throw new ProviderCommandInvariantError(
    'This provider intent is blocked by an external contract or policy gate',
    'provider_contract_gate'
  );
}
