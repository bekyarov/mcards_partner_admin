export const entitlementSourceKinds = [
  'platform',
  'partner',
  'distributor',
] as const;
export type EntitlementSourceKind =
  (typeof entitlementSourceKinds)[number];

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

export class EntitlementInvariantError extends Error {
  constructor(message = 'Entitlement operation is invalid') {
    super(message);
    this.name = 'EntitlementInvariantError';
  }
}
