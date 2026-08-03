import type { PermissionRiskLevel, RoleScopeType } from './access';

export const permissionCatalog = [
  { key: 'partner.organization.read', risk: 'low' },
  { key: 'partner.organization.update', risk: 'high' },
  { key: 'partner.members.read', risk: 'medium' },
  { key: 'partner.members.invite', risk: 'high' },
  { key: 'partner.members.manage', risk: 'high' },
  { key: 'partner.members.assign_owner', risk: 'critical' },
  { key: 'partner.applications.read', risk: 'medium' },
  { key: 'partner.applications.review', risk: 'high' },
  { key: 'partner.applications.approve', risk: 'critical' },
  { key: 'partner.distributors.read', risk: 'low' },
  { key: 'partner.distributors.provision', risk: 'critical' },
  { key: 'partner.distributors.update', risk: 'high' },
  { key: 'partner.features.manage', risk: 'critical' },
  { key: 'partner.distributors.suspend', risk: 'critical' },
  { key: 'partner.governance.read', risk: 'medium' },
  { key: 'partner.governance.request_transfer', risk: 'critical' },
  { key: 'partner.governance.approve_transfer', risk: 'critical' },
  { key: 'partner.analytics.read', risk: 'medium' },
  { key: 'partner.analytics.export', risk: 'high' },
  { key: 'partner.audit.read', risk: 'high' },
  { key: 'partner.sites.read', risk: 'low' },
  { key: 'partner.sites.write', risk: 'high' },
  { key: 'partner.sites.preview', risk: 'medium' },
  { key: 'partner.sites.review', risk: 'high' },
  { key: 'partner.sites.publish', risk: 'critical' },
  { key: 'partner.sites.rollback', risk: 'critical' },
  { key: 'partner.sites.assets.manage', risk: 'high' },
  { key: 'partner.sites.routes.manage', risk: 'critical' },
  { key: 'partner.sites.domains.manage', risk: 'critical' },
  { key: 'partner.sites.governed_content.manage', risk: 'critical' },
  { key: 'partner.integrations.read', risk: 'high' },
  { key: 'partner.integrations.manage', risk: 'critical' },
  { key: 'distributor.organization.read', risk: 'low' },
  { key: 'distributor.organization.update', risk: 'high' },
  { key: 'distributor.members.read', risk: 'medium' },
  { key: 'distributor.members.invite', risk: 'high' },
  { key: 'distributor.members.manage', risk: 'high' },
  { key: 'distributor.members.assign_owner', risk: 'critical' },
  { key: 'distributor.configuration.read', risk: 'low' },
  { key: 'distributor.configuration.write', risk: 'high' },
  { key: 'distributor.configuration.publish', risk: 'critical' },
  { key: 'distributor.sites.read', risk: 'low' },
  { key: 'distributor.sites.write', risk: 'high' },
  { key: 'distributor.sites.preview', risk: 'medium' },
  { key: 'distributor.sites.submit', risk: 'high' },
  { key: 'distributor.sites.publish', risk: 'critical' },
  { key: 'distributor.sites.rollback', risk: 'critical' },
  { key: 'distributor.sites.assets.manage', risk: 'high' },
  { key: 'distributor.sites.routes.manage', risk: 'critical' },
  { key: 'distributor.sites.domains.manage', risk: 'critical' },
  { key: 'distributor.cardholders.read', risk: 'high' },
  { key: 'distributor.cardholders.write', risk: 'high' },
  { key: 'distributor.cardholders.import', risk: 'high' },
  { key: 'distributor.cardholders.export', risk: 'critical' },
  { key: 'distributor.campaigns.read', risk: 'medium' },
  { key: 'distributor.campaigns.write', risk: 'high' },
  { key: 'distributor.campaigns.send', risk: 'critical' },
  { key: 'distributor.analytics.read', risk: 'medium' },
  { key: 'distributor.analytics.export', risk: 'high' },
  { key: 'distributor.transactions.read', risk: 'high' },
  { key: 'distributor.linked_bank.read', risk: 'critical' },
  { key: 'distributor.transactions.export', risk: 'critical' },
  { key: 'distributor.transactions.adjust', risk: 'critical' },
  { key: 'distributor.moderation.read', risk: 'medium' },
  { key: 'distributor.moderation.decide', risk: 'high' },
  { key: 'distributor.integrations.read', risk: 'high' },
  { key: 'distributor.integrations.manage', risk: 'critical' },
  { key: 'distributor.audit.read', risk: 'high' },
  { key: 'platform.organizations.read', risk: 'high' },
  { key: 'platform.organizations.manage', risk: 'critical' },
  { key: 'platform.verticals.read', risk: 'high' },
  { key: 'platform.verticals.manage', risk: 'critical' },
  { key: 'platform.verticals.publish', risk: 'critical' },
  { key: 'platform.verticals.rollout', risk: 'critical' },
  { key: 'platform.users.read', risk: 'high' },
  { key: 'platform.users.manage', risk: 'critical' },
  { key: 'platform.governance.read', risk: 'high' },
  { key: 'platform.governance.override_transfer', risk: 'critical' },
  { key: 'platform.access.manage', risk: 'critical' },
  { key: 'platform.support.request_elevation', risk: 'high' },
  { key: 'platform.support.approve_elevation', risk: 'critical' },
  { key: 'platform.audit.read', risk: 'critical' },
  { key: 'platform.jobs.manage', risk: 'critical' },
  { key: 'platform.integrations.read', risk: 'high' },
  { key: 'platform.integrations.manage', risk: 'critical' },
  { key: 'platform.cardholders.manage', risk: 'critical' },
  { key: 'platform.distributors.launch', risk: 'critical' },
] as const satisfies readonly {
  key: string;
  risk: PermissionRiskLevel;
}[];

export type PermissionKey = (typeof permissionCatalog)[number]['key'];

const partnerReadPermissions = [
  'partner.organization.read',
  'partner.members.read',
  'partner.applications.read',
  'partner.distributors.read',
  'partner.governance.read',
  'partner.analytics.read',
  'partner.audit.read',
  'partner.sites.read',
] as const satisfies readonly PermissionKey[];

const distributorReadPermissions = [
  'distributor.organization.read',
  'distributor.members.read',
  'distributor.configuration.read',
  'distributor.sites.read',
  'distributor.cardholders.read',
  'distributor.campaigns.read',
  'distributor.analytics.read',
  'distributor.transactions.read',
  'distributor.moderation.read',
  'distributor.integrations.read',
  'distributor.audit.read',
] as const satisfies readonly PermissionKey[];

const partnerAdminPermissions = permissionCatalog
  .map(({ key }) => key)
  .filter(
    (key): key is PermissionKey =>
      (key.startsWith('partner.') || key.startsWith('distributor.')) &&
      key !== 'partner.members.assign_owner' &&
      key !== 'partner.governance.request_transfer' &&
      key !== 'partner.governance.approve_transfer' &&
      key !== 'distributor.members.assign_owner' &&
      key !== 'distributor.linked_bank.read' &&
      key !== 'distributor.transactions.adjust'
  );

const distributorAdminPermissions = permissionCatalog
  .map(({ key }) => key)
  .filter(
    (key): key is PermissionKey =>
      key.startsWith('distributor.') &&
      key !== 'distributor.members.assign_owner' &&
      key !== 'distributor.linked_bank.read' &&
      key !== 'distributor.transactions.adjust'
  );

export type SystemRoleDefinition = {
  id: string;
  scopeType: RoleScopeType;
  key: string;
  name: string;
  description: string;
  /** Higher ranks represent roles with a higher privilege ceiling. */
  assignabilityRank: number;
  permissionKeys: readonly PermissionKey[];
};

export const systemRoleCatalog = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    scopeType: 'platform',
    key: 'platform_admin',
    name: 'Platform Admin',
    description: 'Full platform administration and audited intervention.',
    assignabilityRank: 100,
    permissionKeys: permissionCatalog.map(({ key }) => key),
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    scopeType: 'platform',
    key: 'platform_support',
    name: 'Platform Support',
    description: 'Read-oriented support access without implicit tenant mutation.',
    assignabilityRank: 20,
    permissionKeys: [
      'platform.organizations.read',
      'platform.verticals.read',
      'platform.users.read',
      'platform.integrations.read',
      'platform.governance.read',
      'platform.support.request_elevation',
      'platform.audit.read',
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000001',
    scopeType: 'partner',
    key: 'partner_owner',
    name: 'Partner Owner',
    description: 'Full Partner and governed Distributor authority.',
    assignabilityRank: 100,
    permissionKeys: permissionCatalog
      .map(({ key }) => key)
      .filter(
        (key): key is PermissionKey =>
          key.startsWith('partner.') || key.startsWith('distributor.')
      ),
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    scopeType: 'partner',
    key: 'partner_admin',
    name: 'Partner Admin',
    description: 'Administers Partner operations and governed Distributors.',
    assignabilityRank: 80,
    permissionKeys: partnerAdminPermissions,
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    scopeType: 'partner',
    key: 'partner_operator',
    name: 'Partner Operator',
    description: 'Runs onboarding, invitations, moderation, and member support.',
    assignabilityRank: 40,
    permissionKeys: [
      ...partnerReadPermissions,
      'partner.members.invite',
      'partner.applications.review',
      'partner.distributors.provision',
      'partner.distributors.update',
      'partner.sites.review',
      ...distributorReadPermissions,
      'distributor.organization.update',
      'distributor.cardholders.write',
      'distributor.cardholders.import',
      'distributor.moderation.decide',
    ],
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    scopeType: 'partner',
    key: 'partner_analyst',
    name: 'Partner Analyst',
    description: 'Read-only portfolio reporting and operational history.',
    assignabilityRank: 10,
    permissionKeys: [...partnerReadPermissions, ...distributorReadPermissions],
  },
  {
    id: '30000000-0000-4000-8000-000000000001',
    scopeType: 'distributor',
    key: 'distributor_owner',
    name: 'Distributor Owner',
    description: 'Full Distributor authority including ownership assignment.',
    assignabilityRank: 100,
    permissionKeys: permissionCatalog
      .map(({ key }) => key)
      .filter((key): key is PermissionKey => key.startsWith('distributor.')),
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    scopeType: 'distributor',
    key: 'distributor_admin',
    name: 'Distributor Admin',
    description: 'Administers Distributor configuration, operations, and team.',
    assignabilityRank: 80,
    permissionKeys: distributorAdminPermissions,
  },
  {
    id: '30000000-0000-4000-8000-000000000003',
    scopeType: 'distributor',
    key: 'distributor_operator',
    name: 'Distributor Operator',
    description: 'Supports cardholders and routine Distributor operations.',
    assignabilityRank: 40,
    permissionKeys: [
      ...distributorReadPermissions,
      'distributor.cardholders.write',
      'distributor.cardholders.import',
    ],
  },
  {
    id: '30000000-0000-4000-8000-000000000004',
    scopeType: 'distributor',
    key: 'distributor_marketer',
    name: 'Distributor Marketer',
    description: 'Manages sites, campaigns, messages, and engagement content.',
    assignabilityRank: 35,
    permissionKeys: [
      'distributor.organization.read',
      'distributor.configuration.read',
      'distributor.sites.read',
      'distributor.sites.write',
      'distributor.sites.preview',
      'distributor.sites.submit',
      'distributor.sites.publish',
      'distributor.sites.assets.manage',
      'distributor.campaigns.read',
      'distributor.campaigns.write',
      'distributor.campaigns.send',
      'distributor.analytics.read',
      'distributor.audit.read',
    ],
  },
  {
    id: '30000000-0000-4000-8000-000000000005',
    scopeType: 'distributor',
    key: 'distributor_analyst',
    name: 'Distributor Analyst',
    description: 'Read-only Distributor reporting and operational history.',
    assignabilityRank: 10,
    permissionKeys: distributorReadPermissions,
  },
] as const satisfies readonly SystemRoleDefinition[];
