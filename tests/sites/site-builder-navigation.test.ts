import { describe, expect, it } from 'vitest';
import {
  distributorAdminNav,
  partnerAdminNav,
} from '@/lib/network-builder/admin-navigation';
import { routes } from '@/lib/network-builder/routes';

describe('site builder navigation', () => {
  it('exposes the Agency builder as a permission-gated production tool', () => {
    const item = partnerAdminNav().find(
      ({ href }) => href === routes.networkLandingEditor
    );

    expect(item).toMatchObject({
      label: 'Site Builder',
      requiredPermission: 'partner.sites.read',
      section: 'Tools',
    });
    expect(item?.prototypeOnly).not.toBe(true);
  });

  it('exposes the Distributor builder as a permission-gated production tool', () => {
    const organizationId = '3b0db4e4-44f2-4758-95b2-124ffda98e5a';
    const item = distributorAdminNav(organizationId).find(
      ({ href }) => href === routes.distributorLandingEditor(organizationId)
    );

    expect(item).toMatchObject({
      label: 'Site Builder',
      requiredPermission: 'distributor.sites.read',
      section: 'Tools',
    });
    expect(item?.prototypeOnly).not.toBe(true);
  });
});
