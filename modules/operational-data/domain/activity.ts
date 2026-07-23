export const transactionMetricContracts = [
  {
    key: 'transactions.count',
    version: 1,
    title: 'Observed transactions',
    description:
      'Count of current provider transaction projections whose occurrence time falls inside the requested window.',
    aggregation: 'count' as const,
    occurrenceField: 'occurred_at',
    currencyPolicy: 'not_applicable',
    timeZonePolicy: 'organization_iana_time_zone',
    dimensionKeys: ['currency', 'status'],
    lateEventPolicy:
      'Late facts are appended and included on the next refresh; historical snapshots are reproducible from the immutable fact ledger.',
    freshnessTargetSeconds: 3600,
  },
  {
    key: 'transactions.amount',
    version: 1,
    title: 'Observed transaction amount',
    description:
      'Decimal sum of current provider transaction projections, separated by provider-supplied currency; unspecified currency is never coerced.',
    aggregation: 'sum_amount' as const,
    occurrenceField: 'occurred_at',
    currencyPolicy: 'group_by_provider_currency_or_unspecified',
    timeZonePolicy: 'organization_iana_time_zone',
    dimensionKeys: ['currency', 'status'],
    lateEventPolicy:
      'Late facts are appended and included on the next refresh; corrections replace only the current projection.',
    freshnessTargetSeconds: 3600,
  },
] as const;

export type ProviderActivityObservation = {
  distributorOrganizationId: string;
  connectionId: string;
  operationKey: string;
  providerResourceNamespace: string;
  providerResourceId: string;
  providerEventId: string;
  versionKey: string;
  occurredAt: Date;
  providerUpdatedAt?: Date | null;
  observedAt?: Date;
  status?: string | null;
  amount?: string | null;
  currency?: string | null;
  factKind?: 'original' | 'correction' | 'status_change' | 'reversal' | 'late';
  safePayload?: Record<string, unknown>;
  syncRunId?: string | null;
};

export class OperationalDataInvariantError extends Error {
  constructor(
    public readonly code: string,
    message = code
  ) {
    super(message);
    this.name = 'OperationalDataInvariantError';
  }
}
