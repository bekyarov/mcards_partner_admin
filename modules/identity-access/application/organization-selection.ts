import type { OrganizationType } from '@/modules/organizations/domain/organization';

export const selectedOrganizationCookieNames = {
  partner: 'mcards_selected_partner_organization',
  distributor: 'mcards_selected_distributor_organization',
} as const satisfies Record<OrganizationType, string>;

export function organizationAdminPath(
  organizationType: OrganizationType,
  organizationId: string
) {
  return organizationType === 'partner'
    ? '/networks/admin'
    : `/networks/${organizationId}/admin`;
}
