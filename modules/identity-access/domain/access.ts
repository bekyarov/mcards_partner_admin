import type { OrganizationType } from '@/modules/organizations/domain/organization';

export const membershipStatuses = ['active', 'suspended', 'ended'] as const;
export type MembershipStatus = (typeof membershipStatuses)[number];

export const roleScopeTypes = ['platform', 'partner', 'distributor'] as const;
export type RoleScopeType = (typeof roleScopeTypes)[number];

export const accessScopeTypes = [
  'organization_only',
  'all_governed',
  'selected_distributors',
] as const;
export type AccessScopeType = (typeof accessScopeTypes)[number];

export const permissionRiskLevels = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type PermissionRiskLevel = (typeof permissionRiskLevels)[number];

export const accessPaths = ['direct', 'inherited', 'platform'] as const;
export type AccessPath = (typeof accessPaths)[number];

export type MembershipPeriod = {
  status: MembershipStatus;
  validFrom: Date;
  validUntil: Date | null;
};

export const effectiveMembershipStatuses = [
  'scheduled',
  'active',
  'suspended',
  'expired',
  'ended',
] as const;
export type EffectiveMembershipStatus =
  (typeof effectiveMembershipStatuses)[number];

export function effectiveMembershipStatusAt(
  membership: MembershipPeriod,
  instant: Date
): EffectiveMembershipStatus {
  if (membership.status === 'ended') return 'ended';
  if (membership.validFrom.getTime() > instant.getTime()) return 'scheduled';
  if (
    membership.validUntil !== null &&
    membership.validUntil.getTime() <= instant.getTime()
  ) {
    return 'expired';
  }
  return membership.status;
}

/** Membership validity is half-open: validFrom <= instant < validUntil. */
export function isCurrentMembershipAt(
  membership: MembershipPeriod,
  instant: Date
): boolean {
  return (
    membership.status === 'active' &&
    membership.validFrom.getTime() <= instant.getTime() &&
    (membership.validUntil === null ||
      instant.getTime() < membership.validUntil.getTime())
  );
}

export function isRoleCompatibleWithOrganization(
  roleScopeType: RoleScopeType,
  organizationType: OrganizationType
): boolean {
  return roleScopeType === organizationType;
}

export function isAccessScopeCompatibleWithOrganization(
  accessScopeType: AccessScopeType,
  organizationType: OrganizationType
): boolean {
  return (
    organizationType === 'partner' || accessScopeType === 'organization_only'
  );
}

export class AccessInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccessInvariantError';
  }
}

export const supportElevationProfiles = ['read_only', 'user_support'] as const;
export type SupportElevationProfile =
  (typeof supportElevationProfiles)[number];

export const supportElevationStatuses = [
  'requested',
  'approved',
  'rejected',
  'revoked',
] as const;
export type SupportElevationStatus =
  (typeof supportElevationStatuses)[number];

export function supportElevationGrant(
  organizationType: OrganizationType,
  profile: SupportElevationProfile
): { permissionKeys: string[]; assignabilityRank: number } {
  const readOnly =
    organizationType === 'partner'
      ? [
          'partner.organization.read',
          'partner.members.read',
          'partner.distributors.read',
          'partner.governance.read',
          'partner.audit.read',
          'partner.integrations.read',
        ]
      : [
          'distributor.organization.read',
          'distributor.members.read',
          'distributor.configuration.read',
          'distributor.sites.read',
          'distributor.campaigns.read',
          'distributor.analytics.read',
          'distributor.moderation.read',
          'distributor.integrations.read',
          'distributor.audit.read',
        ];
  return profile === 'read_only'
    ? { permissionKeys: readOnly, assignabilityRank: 0 }
    : {
        permissionKeys: [
          ...readOnly,
          `${organizationType}.members.invite`,
          `${organizationType}.members.manage`,
          ...(organizationType === 'distributor'
            ? ['platform.cardholders.manage']
            : []),
        ],
        assignabilityRank: 80,
      };
}
