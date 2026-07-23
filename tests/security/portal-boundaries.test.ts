import { describe, expect, it } from 'vitest';
import {
  canEnterPortalAudience,
  safeCallbackUrl,
} from '../../lib/auth/portals';
import { selectWorkspace } from '../../modules/identity-access/domain/workspace-selection';

const workspace = {
  organizationId: '327fc03b-51d1-471e-8b62-ffbe90aa9a1d',
  type: 'partner' as const,
  name: 'Agency',
  accessPaths: ['direct' as const],
  roleTemplateKeys: ['partner_admin'],
  permissionKeys: ['partner.organization.read'],
  governingPartnerOrganizationId: null,
};

describe('portal and workspace boundaries', () => {
  it('never substitutes another workspace for an explicit inaccessible selection', () => {
    expect(
      selectWorkspace([workspace], {
        type: 'partner',
        organizationId: 'f4b11aa4-907c-4afe-8db0-7cc5fecc4eb4',
      })
    ).toBeNull();
    expect(selectWorkspace([workspace], { type: 'partner' })).toEqual(
      workspace
    );
  });

  it('keeps Partner Admin and cardholder audiences separate', () => {
    expect(
      canEnterPortalAudience({
        audience: 'partner_admin',
        accessibleOrganizationCount: 1,
        activeCardholderBindingCount: 0,
      })
    ).toBe(true);
    expect(
      canEnterPortalAudience({
        audience: 'cardholder',
        accessibleOrganizationCount: 4,
        activeCardholderBindingCount: 0,
      })
    ).toBe(false);
    expect(
      canEnterPortalAudience({
        audience: 'cardholder',
        accessibleOrganizationCount: 0,
        activeCardholderBindingCount: 1,
      })
    ).toBe(true);
  });

  it('accepts only same-origin relative callback paths', () => {
    expect(safeCallbackUrl('/networks/admin?tab=users')).toBe(
      '/networks/admin?tab=users'
    );
    for (const value of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      '/safe\nheader',
    ]) {
      expect(safeCallbackUrl(value)).toBeNull();
    }
  });
});
