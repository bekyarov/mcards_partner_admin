import { eq } from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import { canonicalSha256 } from '@/platform/idempotency/canonical';
import { OutboxIdempotencyConflictError } from '../domain/job';
import { outboxJobs } from '../infrastructure/db/schema';

export type EnqueueOutboxJobInput = {
  type: string;
  schemaVersion: number;
  aggregateType: string;
  aggregateId: string;
  organizationId?: string | null;
  payload?: Record<string, unknown>;
  idempotencyKey: string;
  priority?: number;
  availableAt?: Date;
  maxAttempts?: number;
};

export async function enqueueOutboxJob(
  database: DatabaseExecutor,
  input: EnqueueOutboxJobInput
) {
  const payload = input.payload ?? {};
  const payloadHash = await canonicalSha256({
    type: input.type,
    schemaVersion: input.schemaVersion,
    aggregateType: input.aggregateType,
    aggregateId: input.aggregateId,
    organizationId: input.organizationId ?? null,
    payload,
  });

  const inserted = await database
    .insert(outboxJobs)
    .values({
      type: input.type,
      schemaVersion: input.schemaVersion,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      organizationId: input.organizationId ?? null,
      payload,
      payloadHash,
      idempotencyKey: input.idempotencyKey,
      priority: input.priority ?? 0,
      availableAt: input.availableAt,
      maxAttempts: input.maxAttempts ?? 10,
    })
    .onConflictDoNothing({ target: outboxJobs.idempotencyKey })
    .returning({ id: outboxJobs.id, status: outboxJobs.status });

  if (inserted[0]) return inserted[0];

  const existing = await database
    .select({
      id: outboxJobs.id,
      status: outboxJobs.status,
      payloadHash: outboxJobs.payloadHash,
    })
    .from(outboxJobs)
    .where(eq(outboxJobs.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (!existing[0] || existing[0].payloadHash !== payloadHash) {
    throw new OutboxIdempotencyConflictError(input.idempotencyKey);
  }

  return { id: existing[0].id, status: existing[0].status };
}
