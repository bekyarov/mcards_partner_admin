import { and, eq } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { appendAuditEvent } from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import {
  assertMappingResourceSet,
  MCardsIntegrationInvariantError,
} from '../domain/integration';
import {
  externalConnections,
  externalMappings,
  mappingValidationRuns,
  mCardsMappingSets,
} from '../infrastructure/db/schema';
import {
  probeMCardsResource,
  type MCardsMappingProbe,
  type MCardsProbeResult,
} from '../infrastructure/http/mapping-probe';

type ValidationTarget = {
  mappingSetId: string;
  connectionId: string;
  validationRunId: string;
  apiBaseUrl: string;
  credentialReference: string;
  environment: 'uat' | 'production';
  resources: {
    resourceType: MCardsProbeResult['resourceType'];
    externalId: string;
    isPrimary: boolean;
  }[];
};

async function beginValidation(
  database: Database,
  input: { userId: string; mappingSetId: string; requestId: string }
): Promise<ValidationTarget> {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select({
          id: mCardsMappingSets.id,
          connectionId: mCardsMappingSets.connectionId,
          status: mCardsMappingSets.status,
          apiBaseUrl: externalConnections.apiBaseUrl,
          credentialReference: externalConnections.credentialReference,
          environment: externalConnections.environment,
          connectionStatus: externalConnections.status,
        })
        .from(mCardsMappingSets)
        .innerJoin(
          externalConnections,
          eq(externalConnections.id, mCardsMappingSets.connectionId)
        )
        .where(eq(mCardsMappingSets.id, input.mappingSetId))
        .limit(1)
        .for('update');
      const mappingSet = rows[0];
      if (
        !mappingSet ||
        !['draft', 'invalid', 'valid', 'degraded'].includes(mappingSet.status)
      ) {
        throw new MCardsIntegrationInvariantError(
          'Mapping set is not available for validation'
        );
      }
      if (mappingSet.connectionStatus !== 'active') {
        throw new MCardsIntegrationInvariantError(
          'An active mCards connection is required'
        );
      }
      const resources = await transaction
        .select({
          resourceType: externalMappings.resourceType,
          externalId: externalMappings.externalId,
          isPrimary: externalMappings.isPrimary,
        })
        .from(externalMappings)
        .where(eq(externalMappings.mappingSetId, input.mappingSetId));
      assertMappingResourceSet(resources);
      if (
        !resources.some(
          ({ resourceType }) => resourceType === 'distributor_card'
        )
      ) {
        throw new MCardsIntegrationInvariantError(
          'Select at least one mCards Distributor Card before validation'
        );
      }
      const validationRunId = crypto.randomUUID();
      const startedAt = new Date();
      await transaction.insert(mappingValidationRuns).values({
        id: validationRunId,
        mappingSetId: input.mappingSetId,
        status: 'running',
        requestedByUserId: input.userId,
        requestId: input.requestId,
        startedAt,
      });
      await transaction
        .update(mCardsMappingSets)
        .set({
          status: 'validating',
          lastValidationAttemptAt: startedAt,
          updatedAt: startedAt,
          updatedByUserId: input.userId,
        })
        .where(eq(mCardsMappingSets.id, input.mappingSetId));
      return {
        mappingSetId: input.mappingSetId,
        connectionId: mappingSet.connectionId,
        validationRunId,
        apiBaseUrl: mappingSet.apiBaseUrl,
        credentialReference: mappingSet.credentialReference,
        environment: mappingSet.environment,
        resources,
      };
    }
  );
}

async function finishValidation(
  database: Database,
  input: {
    userId: string;
    requestId: string;
    target: ValidationTarget;
    results: MCardsProbeResult[];
  }
) {
  const succeeded = input.results.every(({ ok }) => ok);
  const connectionHealthy = input.results.every(
    ({ statusCode }) =>
      statusCode !== null &&
      statusCode < 500 &&
      statusCode !== 401 &&
      statusCode !== 403
  );
  const completedAt = new Date();
  const evidence = {
    checkedResourceCount: input.results.length,
    succeededResourceCount: input.results.filter(({ ok }) => ok).length,
    checks: input.results.map((result) => ({
      resourceType: result.resourceType,
      externalId: result.externalId,
      ok: result.ok,
      statusCode: result.statusCode,
      requestId: result.requestId,
      errorCode: result.errorCode,
      errorCategory: result.errorCategory,
      operatorGuidance: result.operatorGuidance,
    })),
  };
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const updated = await transaction
        .update(mCardsMappingSets)
        .set({
          status: succeeded ? 'valid' : 'invalid',
          lastValidatedAt: completedAt,
          validationSummary: evidence,
          updatedAt: completedAt,
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(mCardsMappingSets.id, input.target.mappingSetId),
            eq(mCardsMappingSets.status, 'validating')
          )
        )
        .returning({ id: mCardsMappingSets.id });
      if (!updated[0]) {
        throw new MCardsIntegrationInvariantError(
          'Mapping set validation state changed concurrently'
        );
      }
      const firstFailure = input.results.find(({ ok }) => !ok) ?? null;
      const firstError = firstFailure?.errorCode ?? null;
      const errorCategory = firstFailure?.errorCategory ?? null;
      const operatorGuidance = firstFailure?.operatorGuidance ?? null;
      await transaction
        .update(mCardsMappingSets)
        .set({
          lastValidationSuccessAt: succeeded ? completedAt : undefined,
          validationErrorCategory: errorCategory,
          operatorGuidance,
        })
        .where(eq(mCardsMappingSets.id, input.target.mappingSetId));
      await transaction
        .update(mappingValidationRuns)
        .set({
          status: succeeded ? 'succeeded' : 'failed',
          safeEvidence: evidence,
          errorCode: firstError,
          errorCategory,
          errorDetail: firstError ? 'One or more safe mapping probes failed' : null,
          operatorGuidance,
          completedAt,
        })
        .where(
          and(
            eq(mappingValidationRuns.id, input.target.validationRunId),
            eq(mappingValidationRuns.status, 'running')
          )
        );
      await transaction
        .update(externalConnections)
        .set({
          healthStatus: connectionHealthy ? 'healthy' : 'unavailable',
          lastHealthCheckedAt: completedAt,
          lastHealthSuccessAt: connectionHealthy ? completedAt : undefined,
          lastHealthErrorCode: connectionHealthy ? null : firstError,
          updatedAt: completedAt,
          updatedByUserId: input.userId,
        })
        .where(
          eq(externalConnections.id, input.target.connectionId)
        );
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        targetType: 'mcards_mapping_set',
        targetId: input.target.mappingSetId,
        action: succeeded
          ? 'mcards.mapping_set.validated'
          : 'mcards.mapping_set.validation_failed',
        requestId: input.requestId,
        afterMetadata: {
          validationRunId: input.target.validationRunId,
          status: succeeded ? 'valid' : 'invalid',
          checkedResourceCount: input.results.length,
          failedResourceCount: input.results.filter(({ ok }) => !ok).length,
          errorCodes: [
            ...new Set(
              input.results
                .map(({ errorCode }) => errorCode)
                .filter((value): value is string => Boolean(value))
            ),
          ],
        },
      });
      return {
        mappingSetId: input.target.mappingSetId,
        validationRunId: input.target.validationRunId,
        status: succeeded ? ('valid' as const) : ('invalid' as const),
        checks: evidence.checks,
      };
    }
  );
}

export async function validateMCardsMappingSet(
  database: Database,
  input: { userId: string; mappingSetId: string; requestId: string },
  probe: MCardsMappingProbe = probeMCardsResource
) {
  const target = await beginValidation(database, input);
  const results: MCardsProbeResult[] = [];
  for (const resource of target.resources) {
    try {
      results.push(await probe({
        apiBaseUrl: target.apiBaseUrl,
        credentialReference: target.credentialReference,
        environment: target.environment,
        ...resource,
        resources: target.resources,
      }));
    } catch {
      results.push({
        ...resource,
        ok: false,
        statusCode: null,
        requestId: null,
        errorCode: 'probe_exception',
        errorCategory: 'unexpected',
        operatorGuidance:
          'Inspect safe validation evidence and retry only after the cause is understood.',
      });
    }
  }
  return finishValidation(database, { ...input, target, results });
}
