import { and, eq, isNull } from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import { canonicalSha256 } from '../canonical';
import {
  IdempotencyKeyConflictError,
  IdempotencyRequestInProgressError,
} from '../domain/idempotency';
import { idempotencyKeys } from '../infrastructure/db/schema';

export type ClaimIdempotencyInput = {
  actorUserId?: string | null;
  organizationId?: string | null;
  operation: string;
  key: string;
  request: unknown;
  expiresAt: Date;
};

export type IdempotencyClaim =
  | { kind: 'claimed'; id: string; requestHash: string }
  | {
      kind: 'replay';
      id: string;
      state: 'completed' | 'failed';
      responseStatus: number | null;
      responseEnvelope: Record<string, unknown> | null;
      resourceType: string | null;
      resourceId: string | null;
    };

export async function claimIdempotencyKey(
  database: DatabaseExecutor,
  input: ClaimIdempotencyInput
): Promise<IdempotencyClaim> {
  const requestHash = await canonicalSha256(input.request);
  const actorUserId = input.actorUserId ?? null;
  const organizationId = input.organizationId ?? null;

  const inserted = await database
    .insert(idempotencyKeys)
    .values({
      actorUserId,
      organizationId,
      operation: input.operation,
      key: input.key,
      requestHash,
      expiresAt: input.expiresAt,
    })
    .onConflictDoNothing()
    .returning({ id: idempotencyKeys.id });

  if (inserted[0]) {
    return { kind: 'claimed', id: inserted[0].id, requestHash };
  }

  const existing = await database
    .select({
      id: idempotencyKeys.id,
      requestHash: idempotencyKeys.requestHash,
      state: idempotencyKeys.state,
      responseStatus: idempotencyKeys.responseStatus,
      responseEnvelope: idempotencyKeys.responseEnvelope,
      resourceType: idempotencyKeys.resourceType,
      resourceId: idempotencyKeys.resourceId,
    })
    .from(idempotencyKeys)
    .where(
      and(
        actorUserId === null
          ? isNull(idempotencyKeys.actorUserId)
          : eq(idempotencyKeys.actorUserId, actorUserId),
        organizationId === null
          ? isNull(idempotencyKeys.organizationId)
          : eq(idempotencyKeys.organizationId, organizationId),
        eq(idempotencyKeys.operation, input.operation),
        eq(idempotencyKeys.key, input.key)
      )
    )
    .limit(1);

  const record = existing[0];
  if (!record || record.requestHash !== requestHash) {
    throw new IdempotencyKeyConflictError(input.key);
  }
  if (record.state === 'in_progress') {
    throw new IdempotencyRequestInProgressError(input.key);
  }

  return {
    kind: 'replay',
    id: record.id,
    state: record.state,
    responseStatus: record.responseStatus,
    responseEnvelope: record.responseEnvelope,
    resourceType: record.resourceType,
    resourceId: record.resourceId,
  };
}

export async function completeIdempotencyKey(
  database: DatabaseExecutor,
  input: {
    id: string;
    state: 'completed' | 'failed';
    responseStatus: number;
    responseEnvelope?: Record<string, unknown> | null;
    resourceType?: string | null;
    resourceId?: string | null;
  }
) {
  const rows = await database
    .update(idempotencyKeys)
    .set({
      state: input.state,
      responseStatus: input.responseStatus,
      responseEnvelope: input.responseEnvelope ?? null,
      resourceType: input.resourceType ?? null,
      resourceId: input.resourceId ?? null,
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(idempotencyKeys.id, input.id),
        eq(idempotencyKeys.state, 'in_progress')
      )
    )
    .returning({ id: idempotencyKeys.id });

  if (!rows[0]) {
    throw new IdempotencyRequestInProgressError(input.id);
  }
}
