export const organizationTypes = ['partner', 'distributor'] as const;
export type OrganizationType = (typeof organizationTypes)[number];

export const organizationStatuses = ['active', 'suspended', 'archived'] as const;
export type OrganizationStatus = (typeof organizationStatuses)[number];

const allowedOrganizationTransitions: Record<
  OrganizationStatus,
  readonly OrganizationStatus[]
> = {
  active: ['suspended', 'archived'],
  suspended: ['active', 'archived'],
  archived: [],
};

export function canTransitionOrganizationStatus(
  from: OrganizationStatus,
  to: OrganizationStatus
) {
  return from === to || allowedOrganizationTransitions[from].includes(to);
}

export function isValidIanaTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

export const organizationRelationshipTypes = ['governs'] as const;
export type OrganizationRelationshipType =
  (typeof organizationRelationshipTypes)[number];

export const organizationRelationshipStatuses = [
  'scheduled',
  'active',
  'ended',
  'cancelled',
] as const;
export type OrganizationRelationshipStatus =
  (typeof organizationRelationshipStatuses)[number];

export type GovernancePeriod = {
  type: OrganizationRelationshipType;
  status: OrganizationRelationshipStatus;
  validFrom: Date;
  validUntil: Date | null;
};

export const distributorTransferStatuses = [
  'requested',
  'source_approved',
  'target_approved',
  'scheduled',
  'executing',
  'completed',
  'cancelled',
  'failed',
] as const;
export type DistributorTransferStatus =
  (typeof distributorTransferStatuses)[number];

export const transferApprovalSides = ['source', 'target', 'platform'] as const;
export type TransferApprovalSide = (typeof transferApprovalSides)[number];

export const transferApprovalDecisions = [
  'approved',
  'rejected',
  'overridden',
] as const;
export type TransferApprovalDecision =
  (typeof transferApprovalDecisions)[number];

export const transferPreflightStatuses = [
  'passed',
  'blocked',
  'warning',
] as const;
export type TransferPreflightStatus =
  (typeof transferPreflightStatuses)[number];

export const transferReconciliationComponents = [
  'entitlements',
  'mappings',
  'marketer_relationships',
  'webhooks',
  'provider_credentials',
  'published_configuration',
  'jobs',
  'launch_state',
] as const;
export type TransferReconciliationComponent =
  (typeof transferReconciliationComponents)[number];

export const transferReconciliationStatuses = [
  'not_started',
  'pending',
  'resolved',
  'action_required',
  'failed',
] as const;
export type TransferReconciliationStatus =
  (typeof transferReconciliationStatuses)[number];

const allowedDistributorTransferTransitions: Record<
  DistributorTransferStatus,
  readonly DistributorTransferStatus[]
> = {
  requested: ['source_approved', 'cancelled'],
  source_approved: ['target_approved', 'cancelled'],
  target_approved: ['scheduled', 'executing', 'cancelled'],
  scheduled: ['executing', 'cancelled'],
  executing: ['completed', 'failed'],
  completed: [],
  cancelled: [],
  failed: ['scheduled', 'executing', 'cancelled'],
};

export function canTransitionDistributorTransfer(
  from: DistributorTransferStatus,
  to: DistributorTransferStatus
) {
  return allowedDistributorTransferTransitions[from].includes(to);
}

export function isTerminalDistributorTransferStatus(
  status: DistributorTransferStatus
) {
  return status === 'completed' || status === 'cancelled';
}

/** Half-open validity: validFrom <= instant < validUntil. */
export function isCurrentGovernanceAt(
  relationship: GovernancePeriod,
  instant: Date
): boolean {
  return (
    relationship.type === 'governs' &&
    relationship.status === 'active' &&
    relationship.validFrom.getTime() <= instant.getTime() &&
    (relationship.validUntil === null ||
      instant.getTime() < relationship.validUntil.getTime())
  );
}

export class OrganizationInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizationInvariantError';
  }
}
