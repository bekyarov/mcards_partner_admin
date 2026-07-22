import { describe, expect, it } from 'vitest';
import {
  authorizePermission,
  RequestAccessDeniedError,
  type RequestContext,
} from '../../modules/identity-access/domain/authorization';

const baseContext: RequestContext = {
  userId: 'user-1',
  selectedOrganization: {
    id: 'distributor-1',
    type: 'distributor',
    name: 'Distributor One',
  },
  directAccess: {
    path: 'direct',
    membershipId: 'direct-membership',
    membershipOrganizationId: 'distributor-1',
    roleTemplateIds: ['role-1'],
    roleTemplateKeys: ['distributor_operator'],
    permissionKeys: ['cardholders.read'],
    maxAssignabilityRank: 40,
    accessScopeType: 'organization_only',
    governingPartnerOrganizationId: null,
    governanceRelationshipId: null,
  },
  inheritedAccess: {
    path: 'inherited',
    membershipId: 'partner-membership',
    membershipOrganizationId: 'partner-1',
    roleTemplateIds: ['role-2'],
    roleTemplateKeys: ['partner_admin'],
    permissionKeys: ['cardholders.read', 'sites.publish'],
    maxAssignabilityRank: 80,
    accessScopeType: 'all_governed',
    governingPartnerOrganizationId: 'partner-1',
    governanceRelationshipId: 'governance-1',
  },
  platformAccess: null,
};

describe('authorizePermission', () => {
  it('prefers a direct grant when both paths allow the permission', () => {
    const decision = authorizePermission(baseContext, 'cardholders.read');

    expect(decision.path).toBe('direct');
    expect(decision.membershipId).toBe('direct-membership');
    expect(decision.governingPartnerOrganizationId).toBeNull();
    expect(decision.assignabilityRank).toBe(40);
  });

  it('returns inherited provenance when only the Partner path grants access', () => {
    const decision = authorizePermission(baseContext, 'sites.publish');

    expect(decision.path).toBe('inherited');
    expect(decision.membershipId).toBe('partner-membership');
    expect(decision.governingPartnerOrganizationId).toBe('partner-1');
    expect(decision.governanceRelationshipId).toBe('governance-1');
    expect(decision.assignabilityRank).toBe(80);
  });

  it('fails closed when no current path grants the permission', () => {
    expect(() => authorizePermission(baseContext, 'memberships.manage')).toThrow(
      RequestAccessDeniedError
    );
  });

  it('uses an explicit platform membership when tenant paths do not grant access', () => {
    const context: RequestContext = {
      ...baseContext,
      platformAccess: {
        path: 'platform',
        membershipId: 'platform-membership',
        membershipOrganizationId: 'distributor-1',
        roleTemplateIds: ['platform-role'],
        roleTemplateKeys: ['platform_admin'],
        permissionKeys: ['platform.organizations.manage'],
        maxAssignabilityRank: 100,
        accessScopeType: 'organization_only',
        governingPartnerOrganizationId: null,
        governanceRelationshipId: null,
      },
    };

    const decision = authorizePermission(
      context,
      'platform.organizations.manage'
    );
    expect(decision.path).toBe('platform');
    expect(decision.membershipId).toBe('platform-membership');
  });
});
