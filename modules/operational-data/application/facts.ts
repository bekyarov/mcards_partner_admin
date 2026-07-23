import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import type { DatabaseExecutor } from '@/lib/db';
import { normalizeDecimalString } from '@/modules/integrations-mcards';
import {
  organizationRelationships,
  organizations,
} from '@/modules/organizations/infrastructure/db/schema';
import { canonicalSha256 } from '@/platform/idempotency';
import {
  currentActivityProjections,
  providerActivityFacts,
} from '../infrastructure/db/schema';
import {
  OperationalDataInvariantError,
  type ProviderActivityObservation,
} from '../domain/activity';

async function historicalAttribution(
  database: DatabaseExecutor,
  distributorOrganizationId: string,
  occurredAt: Date
) {
  const rows = await database
    .select({
      relationshipId: organizationRelationships.id,
      partnerOrganizationId: organizationRelationships.parentOrganizationId,
    })
    .from(organizationRelationships)
    .innerJoin(
      organizations,
      eq(organizations.id, organizationRelationships.parentOrganizationId)
    )
    .where(
      and(
        eq(organizationRelationships.type, 'governs'),
        inArray(organizationRelationships.status, ['active', 'ended']),
        eq(
          organizationRelationships.childOrganizationId,
          distributorOrganizationId
        ),
        lte(organizationRelationships.validFrom, occurredAt),
        or(
          isNull(organizationRelationships.validUntil),
          gt(organizationRelationships.validUntil, occurredAt)
        ),
        eq(organizations.type, 'partner')
      )
    )
    .limit(2);
  if (rows.length > 1) {
    throw new OperationalDataInvariantError(
      'ambiguous_historical_governance'
    );
  }
  return rows[0] ?? null;
}

function cleanPayload(
  payload: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!payload) return {};
  const entries = Object.entries(payload).filter(
    ([key, value]) =>
      !/(email|phone|name|address|secret|token|authorization|account_number)/i.test(
        key
      ) &&
      (value === null ||
        ['string', 'number', 'boolean'].includes(typeof value))
  );
  return Object.fromEntries(entries.slice(0, 30));
}

export async function ingestProviderActivityFact(
  database: DatabaseExecutor,
  input: ProviderActivityObservation
) {
  if (
    Number.isNaN(input.occurredAt.valueOf()) ||
    (input.providerUpdatedAt &&
      Number.isNaN(input.providerUpdatedAt.valueOf()))
  ) {
    throw new OperationalDataInvariantError('invalid_fact_timestamp');
  }
  const amount =
    input.amount === null || input.amount === undefined
      ? null
      : normalizeDecimalString(input.amount);
  const currency = input.currency?.trim().toUpperCase() || null;
  if (currency && !/^[A-Z0-9_]{3,16}$/.test(currency)) {
    throw new OperationalDataInvariantError('invalid_fact_currency');
  }
  const safePayload = cleanPayload(input.safePayload);
  const deduplicationKey = await canonicalSha256({
    connectionId: input.connectionId,
    operationKey: input.operationKey,
    providerResourceNamespace: input.providerResourceNamespace,
    providerResourceId: input.providerResourceId,
    providerEventId: input.providerEventId,
    versionKey: input.versionKey,
  });
  const existingDedup = await database
    .select({ id: providerActivityFacts.id })
    .from(providerActivityFacts)
    .where(eq(providerActivityFacts.deduplicationKey, deduplicationKey))
    .limit(1);
  if (existingDedup[0]) {
    return {
      factId: existingDedup[0].id,
      inserted: false,
      projectionChanged: false,
      replay: true,
    };
  }
  const current = await database
    .select({
      factId: currentActivityProjections.currentFactId,
      versionKey: currentActivityProjections.versionKey,
      providerUpdatedAt: currentActivityProjections.providerUpdatedAt,
      status: currentActivityProjections.status,
      amount: currentActivityProjections.amount,
    })
    .from(currentActivityProjections)
    .where(
      and(
        eq(
          currentActivityProjections.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        eq(currentActivityProjections.connectionId, input.connectionId),
        eq(currentActivityProjections.operationKey, input.operationKey),
        eq(
          currentActivityProjections.providerEventId,
          input.providerEventId
        )
      )
    )
    .limit(1);
  const currentRow = current[0];
  const observedAt = input.observedAt ?? new Date();
  const materiallyLate =
    observedAt.valueOf() - input.occurredAt.valueOf() >
    24 * 60 * 60 * 1000;
  const factKind =
    input.factKind ??
    (!currentRow
      ? materiallyLate
        ? 'late'
        : 'original'
      : input.status === 'reversed'
        ? 'reversal'
        : currentRow.status !== (input.status ?? null)
          ? 'status_change'
          : 'correction');
  const attribution = await historicalAttribution(
    database,
    input.distributorOrganizationId,
    input.occurredAt
  );
  const [fact] = await database
    .insert(providerActivityFacts)
    .values({
      distributorOrganizationId: input.distributorOrganizationId,
      attributedPartnerOrganizationId:
        attribution?.partnerOrganizationId ?? null,
      governanceRelationshipId: attribution?.relationshipId ?? null,
      connectionId: input.connectionId,
      operationKey: input.operationKey,
      providerResourceNamespace: input.providerResourceNamespace,
      providerResourceId: input.providerResourceId,
      providerEventId: input.providerEventId,
      versionKey: input.versionKey,
      deduplicationKey,
      factKind,
      supersedesFactId: currentRow?.factId ?? null,
      occurredAt: input.occurredAt,
      providerUpdatedAt: input.providerUpdatedAt ?? null,
      observedAt,
      status: input.status ?? null,
      amount,
      currency,
      safePayload,
      syncRunId: input.syncRunId ?? null,
    })
    .onConflictDoNothing({
      target: providerActivityFacts.deduplicationKey,
    })
    .returning({ id: providerActivityFacts.id });
  if (!fact) {
    const [concurrentReplay] = await database
      .select({ id: providerActivityFacts.id })
      .from(providerActivityFacts)
      .where(eq(providerActivityFacts.deduplicationKey, deduplicationKey))
      .limit(1);
    if (concurrentReplay) {
      return {
        factId: concurrentReplay.id,
        inserted: false,
        projectionChanged: false,
        replay: true,
      };
    }
    throw new OperationalDataInvariantError('fact_insert_failed');
  }
  const incomingVersionTime =
    input.providerUpdatedAt?.valueOf() ?? observedAt.valueOf();
  const currentVersionTime =
    currentRow?.providerUpdatedAt?.valueOf() ?? Number.NEGATIVE_INFINITY;
  const shouldChangeProjection =
    !currentRow ||
    incomingVersionTime > currentVersionTime ||
    (incomingVersionTime === currentVersionTime &&
      input.versionKey > currentRow.versionKey);
  let projectionChanged = false;
  if (shouldChangeProjection) {
    const projected = await database
      .insert(currentActivityProjections)
      .values({
        distributorOrganizationId: input.distributorOrganizationId,
        connectionId: input.connectionId,
        operationKey: input.operationKey,
        providerEventId: input.providerEventId,
        currentFactId: fact.id,
        versionKey: input.versionKey,
        occurredAt: input.occurredAt,
        providerUpdatedAt: input.providerUpdatedAt ?? null,
        status: input.status ?? null,
        amount,
        currency,
        refreshedAt: observedAt,
      })
      .onConflictDoUpdate({
        target: [
          currentActivityProjections.distributorOrganizationId,
          currentActivityProjections.connectionId,
          currentActivityProjections.operationKey,
          currentActivityProjections.providerEventId,
        ],
        set: {
          currentFactId: fact.id,
          versionKey: input.versionKey,
          occurredAt: input.occurredAt,
          providerUpdatedAt: input.providerUpdatedAt ?? null,
          status: input.status ?? null,
          amount,
          currency,
          refreshedAt: observedAt,
        },
        setWhere: sql`
          coalesce(excluded.provider_updated_at, excluded.refreshed_at)
            > coalesce(
              ${currentActivityProjections.providerUpdatedAt},
              ${currentActivityProjections.refreshedAt}
            )
          or (
            coalesce(excluded.provider_updated_at, excluded.refreshed_at)
              = coalesce(
                ${currentActivityProjections.providerUpdatedAt},
                ${currentActivityProjections.refreshedAt}
              )
            and excluded.version_key > ${currentActivityProjections.versionKey}
          )
        `,
      })
      .returning({
        currentFactId: currentActivityProjections.currentFactId,
      });
    projectionChanged = projected[0]?.currentFactId === fact.id;
  }
  return {
    factId: fact.id,
    inserted: true,
    projectionChanged,
    replay: false,
  };
}

export async function loadFactVersions(
  database: DatabaseExecutor,
  input: {
    distributorOrganizationId: string;
    providerEventId: string;
  }
) {
  return database
    .select()
    .from(providerActivityFacts)
    .where(
      and(
        eq(
          providerActivityFacts.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        eq(providerActivityFacts.providerEventId, input.providerEventId)
      )
    )
    .orderBy(desc(providerActivityFacts.observedAt));
}
