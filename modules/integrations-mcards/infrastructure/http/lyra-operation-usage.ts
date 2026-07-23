import { activityOperations } from './activity-operations';
import { baselineProviderOperations } from './baseline-operations';
import { cardsPaymentOperations } from './cards-payment-operations';
import { distributionOperations } from './distribution-operations';
import { lyraHierarchyOperations } from './lyra-operations';

type Usage = {
  operationKey: string;
  mode: 'product' | 'diagnostic' | 'synchronization';
  surface: string;
  rationale: string;
};

function usage(
  operations: Readonly<Record<string, { key: string }>>,
  input: Omit<Usage, 'operationKey'>
) {
  return Object.values(operations).map(
    ({ key }): Usage => ({ operationKey: key, ...input })
  );
}

/**
 * Explicit release inventory for every modern GET approved through Lyra.
 * Duplicate baseline aliases collapse by operation key.
 */
export const lyraOperationUsage = [
  ...usage(
    {
      distributorsCardholders:
        baselineProviderOperations.distributorsCardholders,
      cardsDistributorCards:
        baselineProviderOperations.cardsDistributorCards,
    },
    {
      mode: 'product',
      surface: 'Distributor cardholder search and issued-card hierarchy',
      rationale:
        'The list is constrained by mapped Distributor and program ancestry, with local role-aware PII projection.',
    }
  ),
  ...usage(lyraHierarchyOperations, {
    mode: 'diagnostic',
    surface:
      'Distributor summary, cardholder hierarchy, and /operations/provider-insights',
    rationale:
      'Mapped hierarchy reads drive product projections; upstream-computed statistics remain source-labelled diagnostics and never silently become local KPIs.',
  }),
  ...usage(cardsPaymentOperations, {
    mode: 'product',
    surface:
      'Distributor Cards/Payment APIs, operational card console, and linked-bank protected lane',
    rationale:
      'Purpose-built mapped reads expose Cards and Payment resources with separate namespaces and local permission checks.',
  }),
  ...usage(activityOperations, {
    mode: 'product',
    surface:
      'Distributor activity, campaigns, merchant references, currency, and round-up consoles',
    rationale:
      'Bounded operational reads are shown with provider scope, source, freshness, and coverage.',
  }),
  ...usage(distributionOperations, {
    mode: 'diagnostic',
    surface:
      'Agency provider distribution and platform feature/webhook topology consoles',
    rationale:
      'Admin, Marketer, and Webhook resources are observable only through local platform permission or an approved connection-scoped Agency mapping.',
  }),
].reduce<Usage[]>((items, item) => {
  if (!items.some(({ operationKey }) => operationKey === item.operationKey)) {
    items.push(item);
  }
  return items;
}, []);

export function lyraOperationUsageByKey() {
  return new Map(
    lyraOperationUsage.map((item) => [item.operationKey, item] as const)
  );
}
