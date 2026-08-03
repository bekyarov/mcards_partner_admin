import { describe, expect, it } from 'vitest';
import {
  permissionCatalog,
  systemRoleCatalog,
} from '../../modules/identity-access/domain/catalog';
import { supportElevationGrant } from '../../modules/identity-access/domain/access';

describe('authorization catalog', () => {
  it('has globally unique permission keys and role identities', () => {
    const permissionKeys = permissionCatalog.map(({ key }) => key);
    const roleIds = systemRoleCatalog.map(({ id }) => id);
    const scopedRoleKeys = systemRoleCatalog.map(
      ({ scopeType, key }) => `${scopeType}:${key}`
    );

    expect(new Set(permissionKeys).size).toBe(permissionKeys.length);
    expect(new Set(roleIds).size).toBe(roleIds.length);
    expect(new Set(scopedRoleKeys).size).toBe(scopedRoleKeys.length);
  });

  it('only references permissions declared in the catalog', () => {
    const permissionKeys = new Set<string>(permissionCatalog.map(({ key }) => key));

    for (const role of systemRoleCatalog) {
      for (const permissionKey of role.permissionKeys) {
        expect(permissionKeys.has(permissionKey)).toBe(true);
      }
    }
  });

  it('keeps non-platform roles inside their permission namespace', () => {
    for (const role of systemRoleCatalog) {
      if (role.scopeType === 'platform') continue;

      for (const permissionKey of role.permissionKeys) {
        const compatible =
          permissionKey.startsWith(`${role.scopeType}.`) ||
          (role.scopeType === 'partner' &&
            permissionKey.startsWith('distributor.'));
        expect(compatible).toBe(true);
      }
    }
  });

  it('does not let admin roles assign ownership', () => {
    const partnerAdmin = systemRoleCatalog.find(
      ({ key }) => key === 'partner_admin'
    );
    const distributorAdmin = systemRoleCatalog.find(
      ({ key }) => key === 'distributor_admin'
    );

    expect(partnerAdmin?.permissionKeys).not.toContain(
      'partner.members.assign_owner'
    );
    expect(distributorAdmin?.permissionKeys).not.toContain(
      'distributor.members.assign_owner'
    );
  });

  it('reserves governance transfers for Partner Owners', () => {
    const partnerOwner = systemRoleCatalog.find(
      ({ key }) => key === 'partner_owner'
    );
    const partnerAdmin = systemRoleCatalog.find(
      ({ key }) => key === 'partner_admin'
    );

    for (const permission of [
      'partner.governance.request_transfer',
      'partner.governance.approve_transfer',
    ] as const) {
      expect(partnerOwner?.permissionKeys).toContain(permission);
      expect(partnerAdmin?.permissionKeys).not.toContain(permission);
    }
  });

  it('reserves Agency feature-ceiling changes for critical Partner roles', () => {
    const partnerOwner = systemRoleCatalog.find(
      ({ key }) => key === 'partner_owner'
    );
    const partnerAdmin = systemRoleCatalog.find(
      ({ key }) => key === 'partner_admin'
    );
    const partnerOperator = systemRoleCatalog.find(
      ({ key }) => key === 'partner_operator'
    );
    expect(partnerOwner?.permissionKeys).toContain('partner.features.manage');
    expect(partnerAdmin?.permissionKeys).toContain('partner.features.manage');
    expect(partnerOperator?.permissionKeys).not.toContain(
      'partner.features.manage'
    );
  });

  it('keeps support elevation profiles inside the canonical permission catalog', () => {
    const permissionKeys = new Set<string>(permissionCatalog.map(({ key }) => key));
    for (const organizationType of ['partner', 'distributor'] as const) {
      for (const profile of ['read_only', 'user_support'] as const) {
        for (const permissionKey of supportElevationGrant(
          organizationType,
          profile
        ).permissionKeys) {
          expect(permissionKeys.has(permissionKey)).toBe(true);
        }
      }
    }
  });

  it('reserves transfer override for full platform administrators', () => {
    const platformAdmin = systemRoleCatalog.find(
      ({ key }) => key === 'platform_admin'
    );
    const platformSupport = systemRoleCatalog.find(
      ({ key }) => key === 'platform_support'
    );

    expect(platformAdmin?.permissionKeys).toContain(
      'platform.governance.override_transfer'
    );
    expect(platformSupport?.permissionKeys).not.toContain(
      'platform.governance.override_transfer'
    );
  });

  it('reserves mCards mapping and go-live mutations for platform administrators', () => {
    const platformAdmin = systemRoleCatalog.find(
      ({ key }) => key === 'platform_admin'
    );
    const platformSupport = systemRoleCatalog.find(
      ({ key }) => key === 'platform_support'
    );
    const distributorOwner = systemRoleCatalog.find(
      ({ key }) => key === 'distributor_owner'
    );

    expect(platformAdmin?.permissionKeys).toEqual(
      expect.arrayContaining([
        'platform.integrations.manage',
        'platform.distributors.launch',
      ])
    );
    expect(platformSupport?.permissionKeys).toContain(
      'platform.integrations.read'
    );
    expect(platformSupport?.permissionKeys).not.toContain(
      'platform.integrations.manage'
    );
    expect(distributorOwner?.permissionKeys).not.toContain(
      'platform.integrations.manage'
    );
  });
});
