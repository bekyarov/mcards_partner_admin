import {
  and,
  desc,
  eq,
  gte,
  gt,
  inArray,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import type { Database, DatabaseExecutor } from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import {
  distributorTransfers,
  organizationRelationships,
  transferHistoryPolicies,
} from '@/modules/organizations/infrastructure/db/schema';
import {
  currentActivityProjections,
  metricContracts,
  metricRefreshes,
  operationalExports,
  providerSyncRuns,
  providerSyncScopes,
  providerActivityFacts,
  reconciliationFindings,
} from '../infrastructure/db/schema';
import { transactionMetricContracts } from '../domain/activity';

function databaseDate(value: Date | string | null | undefined) {
  return value ? (value instanceof Date ? value : new Date(value)) : null;
}

export async function seedTransactionMetricContracts(
  database: DatabaseExecutor
) {
  for (const contract of transactionMetricContracts) {
    const values = {
      ...contract,
      dimensionKeys: [...contract.dimensionKeys],
    };
    await database
      .insert(metricContracts)
      .values(values)
      .onConflictDoUpdate({
        target: metricContracts.key,
        set: { ...values, updatedAt: new Date() },
      });
  }
}

export async function loadPartnerOperationalPortfolio(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    requestId: string;
    from?: Date;
    to?: Date;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.analytics.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const to = input.to ?? new Date();
      const from =
        input.from ?? new Date(to.valueOf() - 30 * 24 * 60 * 60 * 1000);
      metricWindow({ from, to });
      const [currentRelationships, transferPolicies] = await Promise.all([
        transaction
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
                input.partnerOrganizationId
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
              )
            )
          ),
        transaction
          .select({
            distributorOrganizationId:
              distributorTransfers.distributorOrganizationId,
            sourcePartnerOrganizationId:
              distributorTransfers.sourcePartnerOrganizationId,
            targetPartnerOrganizationId:
              distributorTransfers.targetPartnerOrganizationId,
            sourceRetainsHistoricalAccess:
              transferHistoryPolicies.sourceRetainsHistoricalAccess,
            targetReceivesFullHistory:
              transferHistoryPolicies.targetReceivesFullHistory,
          })
          .from(distributorTransfers)
          .innerJoin(
            transferHistoryPolicies,
            eq(
              transferHistoryPolicies.transferId,
              distributorTransfers.id
            )
          )
          .where(
            and(
              eq(distributorTransfers.status, 'completed'),
              or(
                eq(
                  distributorTransfers.sourcePartnerOrganizationId,
                  input.partnerOrganizationId
                ),
                eq(
                  distributorTransfers.targetPartnerOrganizationId,
                  input.partnerOrganizationId
                )
              )
            )
          ),
      ]);
      const currentIds = new Set(
        currentRelationships.map(
          ({ distributorOrganizationId }) => distributorOrganizationId
        )
      );
      const retainedHistoryIds = new Set(
        transferPolicies
          .filter(
            (policy) =>
              policy.sourcePartnerOrganizationId ===
                input.partnerOrganizationId &&
              policy.sourceRetainsHistoricalAccess
          )
          .map(({ distributorOrganizationId }) => distributorOrganizationId)
      );
      const fullHistoryIds = new Set(
        transferPolicies
          .filter(
            (policy) =>
              policy.targetPartnerOrganizationId ===
                input.partnerOrganizationId &&
              policy.targetReceivesFullHistory
          )
          .map(({ distributorOrganizationId }) => distributorOrganizationId)
      );
      const attributedIds = [...new Set([...currentIds, ...retainedHistoryIds])];
      const allIds = [
        ...new Set([...attributedIds, ...fullHistoryIds]),
      ];
      if (!allIds.length) {
        return {
          source: 'local_provider_projection' as const,
          window: { from: from.toISOString(), to: to.toISOString() },
          distributors: [],
          totals: { transactionCount: '0', amounts: [] },
          recentActivity: [],
          coverage: {
            complete: false,
            statement:
              'No current or policy-retained Distributor reporting scope is available.',
          },
        };
      }
      const accessPredicate = or(
        attributedIds.length
          ? and(
              inArray(
                currentActivityProjections.distributorOrganizationId,
                attributedIds
              ),
              eq(
                providerActivityFacts.attributedPartnerOrganizationId,
                input.partnerOrganizationId
              )
            )
          : undefined,
        fullHistoryIds.size
          ? inArray(
              currentActivityProjections.distributorOrganizationId,
              [...fullHistoryIds]
            )
          : undefined
      );
      const basePredicate = and(
        accessPredicate,
        gte(currentActivityProjections.occurredAt, from),
        lte(currentActivityProjections.occurredAt, to)
      );
      const [counts, amounts, recent] = await Promise.all([
        transaction
          .select({
            distributorOrganizationId:
              currentActivityProjections.distributorOrganizationId,
            distributorName: organizations.name,
            transactionCount: sql<string>`count(*)::text`,
            sourceWatermark: sql<Date | null>`max(${currentActivityProjections.refreshedAt})`,
          })
          .from(currentActivityProjections)
          .innerJoin(
            providerActivityFacts,
            eq(
              providerActivityFacts.id,
              currentActivityProjections.currentFactId
            )
          )
          .innerJoin(
            organizations,
            eq(
              organizations.id,
              currentActivityProjections.distributorOrganizationId
            )
          )
          .where(basePredicate)
          .groupBy(
            currentActivityProjections.distributorOrganizationId,
            organizations.name
          )
          .orderBy(organizations.name),
        transaction
          .select({
            distributorOrganizationId:
              currentActivityProjections.distributorOrganizationId,
            currency: sql<string>`coalesce(${currentActivityProjections.currency}, 'UNSPECIFIED')`,
            value: sql<string>`coalesce(sum((${currentActivityProjections.amount})::numeric), 0)::text`,
          })
          .from(currentActivityProjections)
          .innerJoin(
            providerActivityFacts,
            eq(
              providerActivityFacts.id,
              currentActivityProjections.currentFactId
            )
          )
          .where(
            and(
              basePredicate,
              sql`${currentActivityProjections.amount} is not null`
            )
          )
          .groupBy(
            currentActivityProjections.distributorOrganizationId,
            currentActivityProjections.currency
          ),
        transaction
          .select({
            distributorOrganizationId:
              currentActivityProjections.distributorOrganizationId,
            distributorName: organizations.name,
            providerEventId: currentActivityProjections.providerEventId,
            occurredAt: currentActivityProjections.occurredAt,
            status: currentActivityProjections.status,
            amount: currentActivityProjections.amount,
            currency: currentActivityProjections.currency,
            attributedPartnerOrganizationId:
              providerActivityFacts.attributedPartnerOrganizationId,
          })
          .from(currentActivityProjections)
          .innerJoin(
            providerActivityFacts,
            eq(
              providerActivityFacts.id,
              currentActivityProjections.currentFactId
            )
          )
          .innerJoin(
            organizations,
            eq(
              organizations.id,
              currentActivityProjections.distributorOrganizationId
            )
          )
          .where(basePredicate)
          .orderBy(desc(currentActivityProjections.occurredAt))
          .limit(50),
      ]);
      const distributors = allIds.map((distributorOrganizationId) => {
        const count = counts.find(
          (row) =>
            row.distributorOrganizationId === distributorOrganizationId
        );
        return {
          distributorOrganizationId,
          name: count?.distributorName ?? 'No observed activity',
          currentAccess: currentIds.has(distributorOrganizationId),
          historyAccess:
            retainedHistoryIds.has(distributorOrganizationId) ||
            fullHistoryIds.has(distributorOrganizationId),
          historyPolicy: fullHistoryIds.has(distributorOrganizationId)
            ? 'target_full_history'
            : retainedHistoryIds.has(distributorOrganizationId)
              ? 'source_retained_attributed_history'
              : 'current_attributed_history',
          transactionCount: count?.transactionCount ?? '0',
          sourceWatermark:
            databaseDate(count?.sourceWatermark)?.toISOString() ?? null,
          amounts: amounts
            .filter(
              (row) =>
                row.distributorOrganizationId === distributorOrganizationId
            )
            .map(({ currency, value }) => ({ currency, value })),
        };
      });
      return {
        source: 'local_provider_projection' as const,
        window: { from: from.toISOString(), to: to.toISOString() },
        distributors,
        totals: {
          transactionCount: distributors
            .reduce(
              (sum, distributor) =>
                sum + BigInt(distributor.transactionCount),
              BigInt(0)
            )
            .toString(),
          amounts: [...new Set(amounts.map(({ currency }) => currency))].map(
            (currency) => ({
              currency,
              value: amounts
                .filter((row) => row.currency === currency)
                .map(({ value }) => value)
                .reduce(
                  (sum, value) => sumDecimalStrings([sum, value]),
                  '0'
                ),
            })
          ),
        },
        recentActivity: recent,
        coverage: {
          complete: false,
          statement:
            'Portfolio metrics use current locally observed projections, occurrence-time Agency attribution, and explicit transfer history policy. Provider failure is never reported as zero.',
        },
      };
    }
  );
}

function sumDecimalStrings(values: readonly string[]) {
  const parsed = values.map((value) => {
    if (!/^-?\d+(?:\.\d+)?$/.test(value)) {
      throw new Error('invalid_metric_decimal');
    }
    const negative = value.startsWith('-');
    const [integer, fraction = ''] = value.replace(/^-/, '').split('.');
    return { negative, integer, fraction };
  });
  const scale = Math.max(0, ...parsed.map(({ fraction }) => fraction.length));
  const total = parsed.reduce((sum, value) => {
    const units = BigInt(
      `${value.integer}${value.fraction.padEnd(scale, '0')}`
    );
    return sum + (value.negative ? -units : units);
  }, BigInt(0));
  const negative = total < BigInt(0);
  const digits = (negative ? -total : total)
    .toString()
    .padStart(scale + 1, '0');
  if (!scale) return `${negative ? '-' : ''}${digits}`;
  const integer = digits.slice(0, -scale);
  const fraction = digits.slice(-scale).replace(/0+$/, '');
  return `${negative ? '-' : ''}${integer}${fraction ? `.${fraction}` : ''}`;
}

function metricWindow(input: { from: Date; to: Date }) {
  if (
    Number.isNaN(input.from.valueOf()) ||
    Number.isNaN(input.to.valueOf()) ||
    input.to < input.from ||
    input.to.valueOf() - input.from.valueOf() > 366 * 24 * 60 * 60 * 1000
  ) {
    throw new Error('invalid_metric_window');
  }
}

export async function refreshDistributorMetrics(
  database: DatabaseExecutor,
  input: {
    distributorOrganizationId: string;
    from: Date;
    to: Date;
    refreshedAt?: Date;
  }
) {
  metricWindow(input);
  await seedTransactionMetricContracts(database);
  const refreshedAt = input.refreshedAt ?? new Date();
  const [count] = await database
    .select({
      value: sql<string>`count(*)::text`,
      sourceWatermark: sql<Date | null>`max(${currentActivityProjections.refreshedAt})`,
    })
    .from(currentActivityProjections)
    .where(
      and(
        eq(
          currentActivityProjections.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        gte(currentActivityProjections.occurredAt, input.from),
        lte(currentActivityProjections.occurredAt, input.to)
      )
    );
  const amounts = await database
    .select({
      currency: sql<string>`coalesce(${currentActivityProjections.currency}, 'UNSPECIFIED')`,
      value: sql<string>`coalesce(sum((${currentActivityProjections.amount})::numeric), 0)::text`,
      sourceWatermark: sql<Date | null>`max(${currentActivityProjections.refreshedAt})`,
    })
    .from(currentActivityProjections)
    .where(
      and(
        eq(
          currentActivityProjections.distributorOrganizationId,
          input.distributorOrganizationId
        ),
        gte(currentActivityProjections.occurredAt, input.from),
        lte(currentActivityProjections.occurredAt, input.to),
        sql`${currentActivityProjections.amount} is not null`
      )
    )
    .groupBy(currentActivityProjections.currency);
  const coverageStatement =
    'Derived from current projections of locally observed bounded provider syncs; it is not a provider-complete ledger.';
  const rows = [
    {
      metricKey: 'transactions.count',
      value: count?.value ?? '0',
      currency: '__ALL__',
          sourceWatermark: databaseDate(count?.sourceWatermark),
      dimensions: {},
    },
    ...amounts.map((amount) => ({
      metricKey: 'transactions.amount',
      value: amount.value,
      currency: amount.currency,
      sourceWatermark: databaseDate(amount.sourceWatermark),
      dimensions: { currency: amount.currency },
    })),
  ];
  for (const row of rows) {
    const freshness =
      row.sourceWatermark &&
      refreshedAt.valueOf() - row.sourceWatermark.valueOf() <=
        transactionMetricContracts[0].freshnessTargetSeconds * 1000;
    await database
      .insert(metricRefreshes)
      .values({
        distributorOrganizationId: input.distributorOrganizationId,
        metricKey: row.metricKey,
        status: freshness ? 'fresh' : 'stale',
        windowFrom: input.from,
        windowTo: input.to,
        sourceWatermark: row.sourceWatermark,
        value: row.value,
        currency: row.currency,
        dimensions: row.dimensions,
        coverageStatement,
        refreshedAt,
      })
      .onConflictDoUpdate({
        target: [
          metricRefreshes.distributorOrganizationId,
          metricRefreshes.metricKey,
          metricRefreshes.windowFrom,
          metricRefreshes.windowTo,
          metricRefreshes.currency,
        ],
        set: {
          status: freshness ? 'fresh' : 'stale',
          sourceWatermark: row.sourceWatermark,
          value: row.value,
          dimensions: row.dimensions,
          coverageStatement,
          refreshedAt,
        },
      });
  }
  return { metrics: rows.length, coverageStatement };
}

export async function loadDistributorOperationalAnalytics(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
    from?: Date;
    to?: Date;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.analytics.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const to = input.to ?? new Date();
      const from =
        input.from ?? new Date(to.valueOf() - 30 * 24 * 60 * 60 * 1000);
      metricWindow({ from, to });
      await refreshDistributorMetrics(transaction, {
        distributorOrganizationId: input.distributorOrganizationId,
        from,
        to,
      });
      const [organization, metrics, scopes, findings, exports] =
        await Promise.all([
          transaction
            .select({
              name: organizations.name,
              timeZone: organizations.timeZone,
              defaultCurrency: organizations.defaultCurrency,
            })
            .from(organizations)
            .where(eq(organizations.id, input.distributorOrganizationId))
            .limit(1),
          transaction
            .select({
              key: metricContracts.key,
              title: metricContracts.title,
              description: metricContracts.description,
              timeZonePolicy: metricContracts.timeZonePolicy,
              currencyPolicy: metricContracts.currencyPolicy,
              lateEventPolicy: metricContracts.lateEventPolicy,
              freshnessTargetSeconds: metricContracts.freshnessTargetSeconds,
              status: metricRefreshes.status,
              value: metricRefreshes.value,
              currency: metricRefreshes.currency,
              sourceWatermark: metricRefreshes.sourceWatermark,
              coverageStatement: metricRefreshes.coverageStatement,
              refreshedAt: metricRefreshes.refreshedAt,
            })
            .from(metricRefreshes)
            .innerJoin(
              metricContracts,
              eq(metricContracts.key, metricRefreshes.metricKey)
            )
            .where(
              and(
                eq(
                  metricRefreshes.distributorOrganizationId,
                  input.distributorOrganizationId
                ),
                eq(metricRefreshes.windowFrom, from),
                eq(metricRefreshes.windowTo, to)
              )
            )
            .orderBy(metricContracts.key, metricRefreshes.currency),
          transaction
            .select()
            .from(providerSyncScopes)
            .where(
              eq(
                providerSyncScopes.distributorOrganizationId,
                input.distributorOrganizationId
              )
            )
            .orderBy(desc(providerSyncScopes.lastAttemptAt))
            .limit(100),
          transaction
            .select()
            .from(reconciliationFindings)
            .where(
              and(
                eq(
                  reconciliationFindings.distributorOrganizationId,
                  input.distributorOrganizationId
                ),
                inArray(reconciliationFindings.status, [
                  'open',
                  'acknowledged',
                ])
              )
            )
            .orderBy(desc(reconciliationFindings.observedAt))
            .limit(100),
          transaction
            .select({
              id: operationalExports.id,
              status: operationalExports.status,
              rowCount: operationalExports.rowCount,
              truncated: operationalExports.truncated,
              coverageStatement: operationalExports.coverageStatement,
              requestedAt: operationalExports.requestedAt,
              completedAt: operationalExports.completedAt,
              expiresAt: operationalExports.expiresAt,
            })
            .from(operationalExports)
            .where(
              eq(
                operationalExports.ownerOrganizationId,
                input.distributorOrganizationId
              )
            )
            .orderBy(desc(operationalExports.requestedAt))
            .limit(25),
        ]);
      const scopeIds = scopes.map(({ id }) => id);
      const recentRuns = scopeIds.length
        ? await transaction
            .select()
            .from(providerSyncRuns)
            .where(inArray(providerSyncRuns.scopeId, scopeIds))
            .orderBy(desc(providerSyncRuns.startedAt))
            .limit(100)
        : [];
      return {
        source: 'local_provider_projection' as const,
        organization: organization[0],
        window: { from: from.toISOString(), to: to.toISOString() },
        metrics,
        sync: {
          scopes: scopes.map((scope) => ({
            ...scope,
            lagSeconds: scope.watermark
              ? Math.max(
                  0,
                  Math.floor(
                    (Date.now() - scope.watermark.valueOf()) / 1000
                  )
                )
              : null,
          })),
          recentRuns,
        },
        reconciliationFindings: findings,
        exports,
        coverage: {
          complete: false,
          statement:
            'Metrics use locally observed bounded provider projections. Provider failures and unsynchronized intervals are shown as degraded or stale, never as zero.',
        },
      };
    }
  );
}
