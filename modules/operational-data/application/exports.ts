import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  gte,
  or,
  sql,
} from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '@/lib/db';
import { appendAuditEvent } from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { organizationRelationships } from '@/modules/organizations/infrastructure/db/schema';
import {
  claimIdempotencyKey,
  completeIdempotencyKey,
} from '@/platform/idempotency';
import {
  enqueueOutboxJob,
  NonRetryableJobError,
  type OutboxJobHandler,
} from '@/platform/jobs';
import {
  currentActivityProjections,
  operationalExports,
} from '../infrastructure/db/schema';
import { OperationalDataInvariantError } from '../domain/activity';

const day = 24 * 60 * 60 * 1000;

function assertWindow(from: Date, to: Date) {
  if (
    Number.isNaN(from.valueOf()) ||
    Number.isNaN(to.valueOf()) ||
    to < from ||
    to.valueOf() - from.valueOf() > 366 * day
  ) {
    throw new OperationalDataInvariantError('invalid_export_window');
  }
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value)
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function csvCell(value: unknown) {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function maskedProviderId(value: string) {
  return value.length <= 8 ? '********' : `********${value.slice(-8)}`;
}

export async function requestOperationalExport(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    audience: 'distributor' | 'partner';
    distributorOrganizationIds: string[];
    from: Date;
    to: Date;
    maxRows?: number;
    requestId: string;
    idempotencyKey: string;
  }
) {
  assertWindow(input.from, input.to);
  const ids = [...new Set(input.distributorOrganizationIds)].sort();
  const maxRows = input.maxRows ?? 10_000;
  if (!ids.length || ids.length > 500 || maxRows < 1 || maxRows > 10_000) {
    throw new OperationalDataInvariantError('invalid_export_scope');
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey:
        input.audience === 'partner'
          ? 'partner.analytics.export'
          : 'distributor.analytics.export',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const idempotency = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.ownerOrganizationId,
        operation: 'analytics.operational_export.request',
        key: input.idempotencyKey,
        request: {
          audience: input.audience,
          distributorOrganizationIds: ids,
          from: input.from.toISOString(),
          to: input.to.toISOString(),
          maxRows,
          piiMode: 'masked',
        },
        expiresAt: new Date(Date.now() + day),
      });
      if (idempotency.kind === 'replay') {
        if (
          idempotency.state !== 'completed' ||
          !idempotency.resourceId
        ) {
          throw new OperationalDataInvariantError(
            'operational_export_request_incomplete'
          );
        }
        const [existing] = await transaction
          .select({
            id: operationalExports.id,
            status: operationalExports.status,
            expiresAt: operationalExports.expiresAt,
            coverageStatement: operationalExports.coverageStatement,
          })
          .from(operationalExports)
          .where(eq(operationalExports.id, idempotency.resourceId))
          .limit(1);
        if (!existing) {
          throw new OperationalDataInvariantError(
            'operational_export_not_found'
          );
        }
        return {
          id: existing.id,
          status: existing.status,
          expiresAt: existing.expiresAt.toISOString(),
          coverageStatement: existing.coverageStatement,
        };
      }
      if (input.audience === 'distributor') {
        if (
          ids.length !== 1 ||
          ids[0] !== input.ownerOrganizationId
        ) {
          throw new OperationalDataInvariantError(
            'invalid_distributor_export_scope'
          );
        }
      } else {
        const governed = await transaction
          .select({
            distributorOrganizationId:
              organizationRelationships.childOrganizationId,
          })
          .from(organizationRelationships)
          .where(
            and(
              eq(organizationRelationships.type, 'governs'),
              eq(organizationRelationships.status, 'active'),
              eq(
                organizationRelationships.parentOrganizationId,
                input.ownerOrganizationId
              ),
              lte(
                organizationRelationships.validFrom,
                sql`current_timestamp`
              ),
              or(
                isNull(organizationRelationships.validUntil),
                gt(
                  organizationRelationships.validUntil,
                  sql`current_timestamp`
                )
              ),
              inArray(organizationRelationships.childOrganizationId, ids)
            )
          );
        const governedIds = new Set(
          governed.map(({ distributorOrganizationId }) =>
            distributorOrganizationId.toLowerCase()
          )
        );
        if (ids.some((id) => !governedIds.has(id.toLowerCase()))) {
          throw new OperationalDataInvariantError(
            'partner_export_scope_mismatch'
          );
        }
      }
      const expiresAt = new Date(Date.now() + day);
      const coverageStatement =
        'Contains current projections observed locally inside the requested bounded window. It may be truncated and is not a provider-complete ledger.';
      const [row] = await transaction
        .insert(operationalExports)
        .values({
          ownerOrganizationId: input.ownerOrganizationId,
          audience: input.audience,
          requestedByUserId: input.userId,
          distributorOrganizationIds: ids,
          windowFrom: input.from,
          windowTo: input.to,
          maxRows,
          coverageStatement,
          expiresAt,
        })
        .returning({ id: operationalExports.id });
      await enqueueOutboxJob(transaction, {
        type: 'analytics.operational_export.generate',
        schemaVersion: 1,
        aggregateType: 'operational_export',
        aggregateId: row.id,
        organizationId: input.ownerOrganizationId,
        payload: { exportId: row.id },
        idempotencyKey: `analytics.operational_export.generate:${row.id}`,
        maxAttempts: 5,
      });
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        selectedOrganizationId: input.ownerOrganizationId,
        targetType: 'operational_export',
        targetId: row.id,
        action: 'analytics.export.requested',
        requestId: input.requestId,
        afterMetadata: {
          audience: input.audience,
          distributorCount: ids.length,
          maxRows,
          piiMode: 'masked',
          expiresAt: expiresAt.toISOString(),
        },
      });
      await completeIdempotencyKey(transaction, {
        id: idempotency.id,
        state: 'completed',
        responseStatus: 202,
        responseEnvelope: {
          status: 'pending',
          expiresAt: expiresAt.toISOString(),
          coverageStatement,
        },
        resourceType: 'operational_export',
        resourceId: row.id,
      });
      return {
        id: row.id,
        status: 'pending' as const,
        expiresAt: expiresAt.toISOString(),
        coverageStatement,
      };
    }
  );
}

export async function generateOperationalExport(
  database: Database,
  input: { exportId: string; now?: Date }
) {
  const now = input.now ?? new Date();
  const [request] = await database
    .select()
    .from(operationalExports)
    .where(eq(operationalExports.id, input.exportId))
    .limit(1);
  if (!request) {
    throw new NonRetryableJobError('operational_export_not_found');
  }
  if (request.status === 'ready') return { status: 'ready' as const };
  if (request.expiresAt <= now) {
    await database
      .update(operationalExports)
      .set({ status: 'expired', artifact: null, artifactSha256: null })
      .where(eq(operationalExports.id, request.id));
    return { status: 'expired' as const };
  }
  if (!['pending', 'processing'].includes(request.status)) {
    throw new NonRetryableJobError('operational_export_not_processable');
  }
  await database
    .update(operationalExports)
    .set({ status: 'processing' })
    .where(eq(operationalExports.id, request.id));
  try {
    const rows = await database
      .select({
        distributorOrganizationId:
          currentActivityProjections.distributorOrganizationId,
        providerEventId: currentActivityProjections.providerEventId,
        occurredAt: currentActivityProjections.occurredAt,
        status: currentActivityProjections.status,
        amount: currentActivityProjections.amount,
        currency: currentActivityProjections.currency,
        sourceUpdatedAt: currentActivityProjections.providerUpdatedAt,
      })
      .from(currentActivityProjections)
      .where(
        and(
          inArray(
            currentActivityProjections.distributorOrganizationId,
            request.distributorOrganizationIds
          ),
          gte(currentActivityProjections.occurredAt, request.windowFrom),
          lte(currentActivityProjections.occurredAt, request.windowTo)
        )
      )
      .orderBy(
        asc(currentActivityProjections.occurredAt),
        asc(currentActivityProjections.providerEventId)
      )
      .limit(request.maxRows + 1);
    const truncated = rows.length > request.maxRows;
    const included = rows.slice(0, request.maxRows);
    const header = [
      'distributor_organization_id',
      'provider_event_id_masked',
      'occurred_at',
      'status',
      'amount',
      'currency',
      'source_updated_at',
    ];
    const artifact = [
      header.map(csvCell).join(','),
      ...included.map((row) =>
        [
          row.distributorOrganizationId,
          maskedProviderId(row.providerEventId),
          row.occurredAt.toISOString(),
          row.status,
          row.amount,
          row.currency,
          row.sourceUpdatedAt?.toISOString() ?? null,
        ]
          .map(csvCell)
          .join(',')
      ),
    ].join('\n');
    const completedAt = new Date();
    await database
      .update(operationalExports)
      .set({
        status: 'ready',
        rowCount: included.length,
        truncated,
        coverageStatement: `${request.coverageStatement} Included ${included.length} row(s)${truncated ? ` and stopped at the ${request.maxRows}-row bound` : ''}.`,
        artifact,
        artifactSha256: await sha256(artifact),
        completedAt,
      })
      .where(eq(operationalExports.id, request.id));
    return {
      status: 'ready' as const,
      rowCount: included.length,
      truncated,
    };
  } catch (error) {
    await database
      .update(operationalExports)
      .set({
        status: 'failed',
        failureCode:
          error instanceof Error ? error.name.slice(0, 100) : 'UnknownError',
        completedAt: new Date(),
      })
      .where(eq(operationalExports.id, request.id));
    throw error;
  }
}

const exportPayloadSchema = z.object({ exportId: z.uuid() });

export function createOperationalExportHandler(
  database: Database
): OutboxJobHandler {
  return async (job) => {
    const payload = exportPayloadSchema.parse(job.payload);
    if (job.schemaVersion !== 1 || payload.exportId !== job.aggregateId) {
      throw new NonRetryableJobError('unsupported_export_payload');
    }
    const result = await generateOperationalExport(database, payload);
    return {
      outcome: result.status === 'expired' ? 'cancelled' : 'succeeded',
    };
  };
}

export async function loadOperationalExport(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    audience: 'distributor' | 'partner';
    exportId: string;
    requestId: string;
    now?: Date;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey:
        input.audience === 'partner'
          ? 'partner.analytics.export'
          : 'distributor.analytics.export',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const now = input.now ?? new Date();
      const [row] = await transaction
        .select()
        .from(operationalExports)
        .where(
          and(
            eq(operationalExports.id, input.exportId),
            eq(
              operationalExports.ownerOrganizationId,
              input.ownerOrganizationId
            ),
            eq(operationalExports.audience, input.audience)
          )
        )
        .limit(1);
      if (!row) {
        throw new OperationalDataInvariantError(
          'operational_export_not_found'
        );
      }
      if (row.expiresAt <= now) {
        if (row.status !== 'expired') {
          await transaction
            .update(operationalExports)
            .set({ status: 'expired', artifact: null, artifactSha256: null })
            .where(eq(operationalExports.id, row.id));
        }
        return {
          id: row.id,
          status: 'expired' as const,
          expiresAt: row.expiresAt.toISOString(),
          artifact: null,
        };
      }
      return {
        id: row.id,
        status: row.status,
        format: row.format,
        piiMode: row.piiMode,
        rowCount: row.rowCount,
        truncated: row.truncated,
        coverageStatement: row.coverageStatement,
        requestedAt: row.requestedAt.toISOString(),
        completedAt: row.completedAt?.toISOString() ?? null,
        expiresAt: row.expiresAt.toISOString(),
        artifactSha256: row.artifactSha256,
        artifact: row.status === 'ready' ? row.artifact : null,
      };
    }
  );
}

export async function expireOperationalExports(
  database: Database,
  now = new Date()
) {
  return database
    .update(operationalExports)
    .set({ status: 'expired', artifact: null, artifactSha256: null })
    .where(
      and(
        inArray(operationalExports.status, ['pending', 'processing', 'ready']),
        lte(operationalExports.expiresAt, now)
      )
    )
    .returning({ id: operationalExports.id });
}
