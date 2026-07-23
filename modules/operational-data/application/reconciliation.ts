import { and, eq, gte, lte } from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import {
  currentActivityProjections,
  reconciliationFindings,
} from '../infrastructure/db/schema';

export type ReconciliationRecord = {
  providerEventId?: string;
  versionKey?: string;
  amount?: string | null;
  currency?: string | null;
  status?: string | null;
  malformedReason?: string;
};

export async function reconcileProviderSnapshot(
  database: DatabaseExecutor,
  input: {
    syncRunId: string;
    distributorOrganizationId: string;
    connectionId: string;
    operationKey: string;
    windowFrom: Date;
    windowTo: Date;
    providerRecords: readonly ReconciliationRecord[];
  }
) {
  const local = await database
    .select()
    .from(currentActivityProjections)
    .where(
      and(
        eq(
          currentActivityProjections.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        eq(currentActivityProjections.connectionId, input.connectionId),
        eq(currentActivityProjections.operationKey, input.operationKey),
        gte(currentActivityProjections.occurredAt, input.windowFrom),
        lte(currentActivityProjections.occurredAt, input.windowTo)
      )
    );
  const localById = new Map(
    local.map((record) => [record.providerEventId, record])
  );
  const providerById = new Map<string, ReconciliationRecord>();
  const findings: Array<typeof reconciliationFindings.$inferInsert> = [];
  for (const record of input.providerRecords) {
    if (
      !record.providerEventId ||
      !record.versionKey ||
      record.malformedReason
    ) {
      findings.push({
        syncRunId: input.syncRunId,
        distributorOrganizationId: input.distributorOrganizationId,
        kind: 'malformed',
        severity: 'error',
        providerEventId: record.providerEventId ?? null,
        fieldDifferences: {
          reason: record.malformedReason ?? 'missing_identity_or_version',
        },
      });
      continue;
    }
    providerById.set(record.providerEventId, record);
    const current = localById.get(record.providerEventId);
    if (!current) {
      findings.push({
        syncRunId: input.syncRunId,
        distributorOrganizationId: input.distributorOrganizationId,
        kind: 'missing',
        severity: 'error',
        providerEventId: record.providerEventId,
        fieldDifferences: { providerVersionKey: record.versionKey },
      });
      continue;
    }
    const differences: Record<string, { local: unknown; provider: unknown }> =
      {};
    for (const field of ['versionKey', 'amount', 'currency', 'status'] as const) {
      const providerValue = record[field] ?? null;
      const localValue = current[field] ?? null;
      if (providerValue !== localValue) {
        differences[field] = { local: localValue, provider: providerValue };
      }
    }
    if (Object.keys(differences).length) {
      findings.push({
        syncRunId: input.syncRunId,
        distributorOrganizationId: input.distributorOrganizationId,
        kind: 'divergent',
        severity: 'warning',
        providerEventId: record.providerEventId,
        localFactId: current.currentFactId,
        fieldDifferences: differences,
      });
    }
  }
  for (const current of local) {
    if (!providerById.has(current.providerEventId)) {
      findings.push({
        syncRunId: input.syncRunId,
        distributorOrganizationId: input.distributorOrganizationId,
        kind: 'extra',
        severity: 'warning',
        providerEventId: current.providerEventId,
        localFactId: current.currentFactId,
        fieldDifferences: { localVersionKey: current.versionKey },
      });
    }
  }
  if (findings.length) await database.insert(reconciliationFindings).values(findings);
  const counts: Record<'missing' | 'extra' | 'divergent' | 'malformed', number> =
    { missing: 0, extra: 0, divergent: 0, malformed: 0 };
  for (const finding of findings) {
    counts[finding.kind as keyof typeof counts] += 1;
  }
  return {
    comparedProviderRecords: input.providerRecords.length,
    comparedLocalRecords: local.length,
    findings: counts,
  };
}
