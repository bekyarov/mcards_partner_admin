export const entitlementSourceKinds = [
  'platform',
  'partner',
  'distributor',
] as const;
export type EntitlementSourceKind =
  (typeof entitlementSourceKinds)[number];

export const entitlementEffects = ['allow', 'deny'] as const;
export type EntitlementEffect = (typeof entitlementEffects)[number];

export const entitlementTransferBehaviors = [
  'retain',
  'revoke',
  'inherit_from_target',
  'requires_review',
] as const;
export type EntitlementTransferBehavior =
  (typeof entitlementTransferBehaviors)[number];

export const entitlementGrantStatuses = [
  'active',
  'suspended',
  'revoked',
  'pending_review',
] as const;
export type EntitlementGrantStatus =
  (typeof entitlementGrantStatuses)[number];

export type EffectiveEntitlementStatus =
  | 'entitled'
  | 'not_entitled'
  | 'pending_review';

export type EntitlementConstraints = {
  limits?: Record<string, number>;
  allowedValues?: Record<string, string[]>;
};

export type ResolvableEntitlementGrant = {
  id: string;
  effect: EntitlementEffect;
  priority: number;
  status: EntitlementGrantStatus;
  constraints: EntitlementConstraints;
};

export type ResolvedEntitlement = {
  status: EffectiveEntitlementStatus;
  constraints: EntitlementConstraints;
  contributingGrantIds: string[];
};

/**
 * Highest priority wins. A deny wins a tie. Limits from all winning allows are
 * reduced to their most restrictive value and allowed-value sets intersect.
 * The function is pure so projections can be rebuilt and audited deterministically.
 */
export function resolveEntitlement(
  grants: readonly ResolvableEntitlementGrant[]
): ResolvedEntitlement {
  const active = grants.filter(
    ({ status }) => status === 'active' || status === 'pending_review'
  );
  if (active.length === 0) {
    return {
      status: 'not_entitled',
      constraints: {},
      contributingGrantIds: [],
    };
  }
  const highestPriority = Math.max(...active.map(({ priority }) => priority));
  const winners = active.filter(({ priority }) => priority === highestPriority);
  const denied = winners.filter(({ effect }) => effect === 'deny');
  if (denied.length > 0) {
    return {
      status: 'not_entitled',
      constraints: {},
      contributingGrantIds: denied.map(({ id }) => id).sort(),
    };
  }
  const pendingReview = winners.some(
    ({ status }) => status === 'pending_review'
  );
  return {
    status: pendingReview ? 'pending_review' : 'entitled',
    constraints: mergeEntitlementConstraints(
      winners.map(({ constraints }) => constraints)
    ),
    contributingGrantIds: winners.map(({ id }) => id).sort(),
  };
}

function mergeEntitlementConstraints(
  constraints: readonly EntitlementConstraints[]
): EntitlementConstraints {
  const limits: Record<string, number> = {};
  const allowedValues = new Map<string, Set<string>>();
  for (const constraint of constraints) {
    for (const [key, value] of Object.entries(constraint.limits ?? {})) {
      if (!Number.isFinite(value) || value < 0) continue;
      limits[key] = key in limits ? Math.min(limits[key]!, value) : value;
    }
    for (const [key, values] of Object.entries(
      constraint.allowedValues ?? {}
    )) {
      const normalized = new Set(values.filter((value) => value.length > 0));
      const current = allowedValues.get(key);
      allowedValues.set(
        key,
        current
          ? new Set([...current].filter((value) => normalized.has(value)))
          : normalized
      );
    }
  }
  return {
    ...(Object.keys(limits).length > 0 ? { limits } : {}),
    ...(allowedValues.size > 0
      ? {
          allowedValues: Object.fromEntries(
            [...allowedValues.entries()]
              .sort(([left], [right]) => left.localeCompare(right))
              .map(([key, values]) => [key, [...values].sort()])
          ),
        }
      : {}),
  };
}

export class EntitlementInvariantError extends Error {
  constructor(message = 'Entitlement operation is invalid') {
    super(message);
    this.name = 'EntitlementInvariantError';
  }
}
