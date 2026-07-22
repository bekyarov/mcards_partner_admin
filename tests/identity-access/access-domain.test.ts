import { describe, expect, it } from 'vitest';
import {
  effectiveMembershipStatusAt,
  isAccessScopeCompatibleWithOrganization,
  isCurrentMembershipAt,
  isRoleCompatibleWithOrganization,
  supportElevationGrant,
} from '../../modules/identity-access/domain/access';

const validFrom = new Date('2026-07-01T00:00:00.000Z');
const validUntil = new Date('2026-08-01T00:00:00.000Z');

describe('isCurrentMembershipAt', () => {
  it('uses a half-open validity interval', () => {
    const membership = {
      status: 'active' as const,
      validFrom,
      validUntil,
    };

    expect(isCurrentMembershipAt(membership, validFrom)).toBe(true);
    expect(
      isCurrentMembershipAt(
        membership,
        new Date('2026-07-31T23:59:59.999Z')
      )
    ).toBe(true);
    expect(isCurrentMembershipAt(membership, validUntil)).toBe(false);
  });

  it('fails closed for inactive membership states', () => {
    for (const status of ['suspended', 'ended'] as const) {
      expect(
        isCurrentMembershipAt(
          { status, validFrom, validUntil: null },
          new Date('2026-07-15T00:00:00.000Z')
        )
      ).toBe(false);
    }
  });
});

describe('effectiveMembershipStatusAt', () => {
  const instant = new Date('2026-07-15T00:00:00.000Z');

  it('distinguishes scheduled and expired validity from stored lifecycle state', () => {
    expect(
      effectiveMembershipStatusAt(
        {
          status: 'active',
          validFrom: new Date('2026-07-16T00:00:00.000Z'),
          validUntil: null,
        },
        instant
      )
    ).toBe('scheduled');
    expect(
      effectiveMembershipStatusAt(
        {
          status: 'active',
          validFrom,
          validUntil: new Date('2026-07-15T00:00:00.000Z'),
        },
        instant
      )
    ).toBe('expired');
  });

  it('preserves explicit suspension and ending while current', () => {
    expect(
      effectiveMembershipStatusAt(
        { status: 'suspended', validFrom, validUntil },
        instant
      )
    ).toBe('suspended');
    expect(
      effectiveMembershipStatusAt(
        { status: 'ended', validFrom, validUntil },
        instant
      )
    ).toBe('ended');
  });
});

describe('role and reach compatibility', () => {
  it('only permits organization roles matching the organization type', () => {
    expect(isRoleCompatibleWithOrganization('partner', 'partner')).toBe(true);
    expect(isRoleCompatibleWithOrganization('distributor', 'distributor')).toBe(
      true
    );
    expect(isRoleCompatibleWithOrganization('partner', 'distributor')).toBe(
      false
    );
    expect(isRoleCompatibleWithOrganization('platform', 'partner')).toBe(false);
  });

  it('restricts direct Distributor memberships to organization-only reach', () => {
    expect(
      isAccessScopeCompatibleWithOrganization(
        'organization_only',
        'distributor'
      )
    ).toBe(true);
    expect(
      isAccessScopeCompatibleWithOrganization('all_governed', 'distributor')
    ).toBe(false);
    expect(
      isAccessScopeCompatibleWithOrganization(
        'selected_distributors',
        'distributor'
      )
    ).toBe(false);
  });

  it('allows every defined reach mode for Partner memberships', () => {
    for (const scope of [
      'organization_only',
      'all_governed',
      'selected_distributors',
    ] as const) {
      expect(isAccessScopeCompatibleWithOrganization(scope, 'partner')).toBe(
        true
      );
    }
  });
});

describe('support elevation profiles', () => {
  it('keeps read-only elevation inside the selected tenant namespace', () => {
    const partner = supportElevationGrant('partner', 'read_only');
    const distributor = supportElevationGrant('distributor', 'read_only');

    expect(partner.permissionKeys.every((key) => key.startsWith('partner.'))).toBe(true);
    expect(distributor.permissionKeys.every((key) => key.startsWith('distributor.'))).toBe(true);
    expect(partner.assignabilityRank).toBe(0);
  });

  it('allows user support without ownership assignment or critical mutation', () => {
    const grant = supportElevationGrant('partner', 'user_support');

    expect(grant.permissionKeys).toContain('partner.members.manage');
    expect(grant.permissionKeys).not.toContain('partner.members.assign_owner');
    expect(grant.permissionKeys).not.toContain('partner.governance.approve_transfer');
    expect(grant.assignabilityRank).toBe(80);
  });
});
