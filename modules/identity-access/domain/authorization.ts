import type { OrganizationType } from '../../organizations/domain/organization';
import type { AccessPath, AccessScopeType } from './access';

export type RequestAccessGrant = {
  path: AccessPath;
  membershipId: string;
  membershipOrganizationId: string;
  roleTemplateIds: string[];
  roleTemplateKeys: string[];
  permissionKeys: string[];
  maxAssignabilityRank: number;
  accessScopeType: AccessScopeType;
  governingPartnerOrganizationId: string | null;
  governanceRelationshipId: string | null;
};

export type RequestContext = {
  userId: string;
  selectedOrganization: {
    id: string;
    type: OrganizationType;
    name: string;
  };
  directAccess: RequestAccessGrant | null;
  inheritedAccess: RequestAccessGrant | null;
  platformAccess: RequestAccessGrant | null;
};

export type AuthorizationDecision = {
  allowed: true;
  permissionKey: string;
  path: AccessPath;
  membershipId: string;
  membershipOrganizationId: string;
  governingPartnerOrganizationId: string | null;
  governanceRelationshipId: string | null;
  assignabilityRank: number;
};

export class RequestAccessDeniedError extends Error {
  constructor(message = 'Access to the selected organization is denied') {
    super(message);
    this.name = 'RequestAccessDeniedError';
  }
}

export function authorizePermission(
  context: RequestContext,
  permissionKey: string
): AuthorizationDecision {
  const grant = [
    context.directAccess,
    context.inheritedAccess,
    context.platformAccess,
  ].find(
    (candidate) => candidate?.permissionKeys.includes(permissionKey)
  );

  if (!grant) {
    throw new RequestAccessDeniedError(
      `Permission ${permissionKey} is not granted in the selected organization`
    );
  }

  return {
    allowed: true,
    permissionKey,
    path: grant.path,
    membershipId: grant.membershipId,
    membershipOrganizationId: grant.membershipOrganizationId,
    governingPartnerOrganizationId: grant.governingPartnerOrganizationId,
    governanceRelationshipId: grant.governanceRelationshipId,
    assignabilityRank: grant.maxAssignabilityRank,
  };
}
