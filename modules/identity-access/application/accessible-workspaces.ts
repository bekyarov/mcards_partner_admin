import { sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import {
  parseVerticalDefinition,
  type ResolvedDistributorExperience,
} from '@/modules/organizations/domain/vertical';
import { AccessInvariantError, type AccessPath } from '../domain/access';
import { selectWorkspace } from '../domain/workspace-selection';

export type AccessibleWorkspace = {
  organizationId: string;
  type: OrganizationType;
  name: string;
  accessPaths: AccessPath[];
  roleTemplateKeys: string[];
  permissionKeys: string[];
  governingPartnerOrganizationId: string | null;
  experience: ResolvedDistributorExperience | null;
};

type WorkspaceGrantRow = {
  organizationId: string;
  organizationType: OrganizationType;
  organizationName: string;
  accessPath: AccessPath;
  roleTemplateKeys: string[];
  permissionKeys: string[];
  governingPartnerOrganizationId: string | null;
  activeElevationCount: number | null;
  verticalKey: string | null;
  verticalVersionId: string | null;
  verticalVersion: number | null;
  verticalSchemaVersion: number | null;
  verticalDefinition: unknown;
};

function resolveWorkspaceExperience(
  row: WorkspaceGrantRow
): ResolvedDistributorExperience {
  if (
    !row.verticalKey ||
    !row.verticalVersionId ||
    !row.verticalVersion ||
    !row.verticalSchemaVersion
  ) {
    throw new AccessInvariantError(
      `Distributor ${row.organizationId} is missing a vertical assignment`
    );
  }
  const definition = parseVerticalDefinition(
    row.verticalSchemaVersion,
    row.verticalDefinition
  );
  return {
    vertical: {
      key: row.verticalKey,
      versionId: row.verticalVersionId,
      version: row.verticalVersion,
      label: definition.presentation.label,
      description: definition.presentation.description,
      iconKey: definition.presentation.iconKey,
    },
    terminology: definition.terminology,
    navigationLabels: definition.navigationLabels,
    experienceProfiles: definition.experienceProfiles,
    recommendations: definition.recommendations,
  };
}

export async function listAccessibleWorkspaces(
  database: Database,
  userId: string
): Promise<AccessibleWorkspace[]> {
  return database.transaction(
    async (transaction) => {
      await transaction.execute(sql`
        select
          set_config('app.user_id', ${userId}, true),
          set_config('app.selected_organization_id', '', true)
      `);

      const result = await transaction.execute<WorkspaceGrantRow>(sql`
        with active_identity as (
          select id
          from identity.users
          where id = ${userId}
            and identity_status = 'active'
        ),
        direct_memberships as (
          select
            membership.id as membership_id,
            organization.id as organization_id,
            organization.type as organization_type,
            organization.name as organization_name
          from app.organization_memberships as membership
          inner join app.organizations as organization
            on organization.id = membership.organization_id
          cross join active_identity
          where membership.user_id = ${userId}
            and membership.status = 'active'
            and organization.status = 'active'
            and membership.valid_from <= current_timestamp
            and (
              membership.valid_until is null
              or membership.valid_until > current_timestamp
            )
        ),
        membership_grants as (
          select
            membership.membership_id,
            membership.organization_id,
            membership.organization_type,
            membership.organization_name,
            access_scope.scope_type,
            coalesce(
              array_agg(distinct role_template.key)
                filter (where role_template.id is not null),
              array[]::text[]
            ) as role_template_keys,
            coalesce(
              array_agg(distinct role_permission.permission_key)
                filter (where role_permission.permission_key is not null),
              array[]::text[]
            ) as permission_keys
          from direct_memberships as membership
          left join app.membership_access_scopes as access_scope
            on access_scope.membership_id = membership.membership_id
          left join app.membership_roles as membership_role
            on membership_role.membership_id = membership.membership_id
          left join app.role_templates as role_template
            on role_template.id = membership_role.role_template_id
            and role_template.archived_at is null
          left join app.role_template_permissions as role_permission
            on role_permission.role_template_id = role_template.id
          group by
            membership.membership_id,
            membership.organization_id,
            membership.organization_type,
            membership.organization_name,
            access_scope.scope_type
        ),
        platform_grant as (
          select
            platform_membership.id as membership_id,
            array_agg(distinct role_template.key) as role_template_keys,
            coalesce(
              array_agg(distinct role_permission.permission_key)
                filter (where role_permission.permission_key is not null),
              array[]::text[]
            ) as permission_keys
          from app.platform_memberships as platform_membership
          cross join active_identity
          inner join app.platform_membership_roles as membership_role
            on membership_role.platform_membership_id = platform_membership.id
          inner join app.role_templates as role_template
            on role_template.id = membership_role.role_template_id
            and role_template.scope_type = 'platform'
            and role_template.archived_at is null
          left join app.role_template_permissions as role_permission
            on role_permission.role_template_id = role_template.id
          where platform_membership.user_id = ${userId}
            and platform_membership.status = 'active'
            and platform_membership.valid_from <= current_timestamp
            and (
              platform_membership.valid_until is null
              or platform_membership.valid_until > current_timestamp
            )
          group by platform_membership.id
        ),
        current_governance as (
          select
            relationship.id as relationship_id,
            relationship.parent_organization_id,
            relationship.child_organization_id,
            distributor.type as organization_type,
            distributor.name as organization_name
          from app.organization_relationships as relationship
          inner join app.organizations as distributor
            on distributor.id = relationship.child_organization_id
          where relationship.type = 'governs'
            and relationship.status = 'active'
            and relationship.valid_from <= current_timestamp
            and (
              relationship.valid_until is null
              or relationship.valid_until > current_timestamp
            )
            and distributor.type = 'distributor'
            and distributor.status = 'active'
        ),
        inherited_grants as (
          select
            governance.child_organization_id as organization_id,
            governance.organization_type,
            governance.organization_name,
            membership.role_template_keys,
            membership.permission_keys,
            governance.parent_organization_id
              as governing_partner_organization_id
          from current_governance as governance
          inner join membership_grants as membership
            on membership.organization_id =
              governance.parent_organization_id
          where membership.organization_type = 'partner'
            and (
              membership.scope_type = 'all_governed'
              or (
                membership.scope_type = 'selected_distributors'
                and exists (
                  select 1
                  from app.membership_scope_distributors as selected_scope
                  where selected_scope.membership_id =
                    membership.membership_id
                    and selected_scope.distributor_organization_id =
                      governance.child_organization_id
                )
              )
            )
        ),
        active_elevation_grants as (
          select
            elevation.organization_id,
            elevation.profile,
            array_agg(distinct elevation_permission.permission_key)
              as permission_keys
          from app.support_elevation_requests as elevation
          inner join app.support_elevation_permissions as elevation_permission
            on elevation_permission.request_id = elevation.id
          inner join app.organizations as organization
            on organization.id = elevation.organization_id
            and organization.status = 'active'
          where elevation.requester_user_id = ${userId}
            and elevation.status = 'approved'
            and elevation.expires_at > current_timestamp
          group by elevation.id, elevation.organization_id, elevation.profile
        ),
        active_elevations as (
          select
            elevation.*,
            count(*) over (
              partition by elevation.organization_id
            )::integer as active_elevation_count
          from active_elevation_grants as elevation
        ),
        candidate_organizations as (
          select organization_id
          from membership_grants
          where scope_type is not null
          union
          select organization_id
          from inherited_grants
          union
          select organization.id
          from app.organizations as organization
          cross join platform_grant
          where organization.status = 'active'
            and (
              'partner.organization.read' =
                any(platform_grant.permission_keys)
              or 'distributor.organization.read' =
                any(platform_grant.permission_keys)
            )
          union
          select elevation.organization_id
          from active_elevations as elevation
          cross join platform_grant
        ),
        grant_rows as (
          select
            membership.organization_id,
            membership.organization_type,
            membership.organization_name,
            'direct'::text as access_path,
            membership.role_template_keys,
            membership.permission_keys,
            null::uuid as governing_partner_organization_id,
            null::integer as active_elevation_count
          from membership_grants as membership
          inner join candidate_organizations as candidate
            on candidate.organization_id = membership.organization_id
          where membership.scope_type is not null

          union all

          select
            inherited.organization_id,
            inherited.organization_type,
            inherited.organization_name,
            'inherited'::text as access_path,
            inherited.role_template_keys,
            inherited.permission_keys,
            inherited.governing_partner_organization_id,
            null::integer as active_elevation_count
          from inherited_grants as inherited
          inner join candidate_organizations as candidate
            on candidate.organization_id = inherited.organization_id

          union all

          select
            organization.id as organization_id,
            organization.type as organization_type,
            organization.name as organization_name,
            'platform'::text as access_path,
            case
              when elevation.profile is null
                then platform_grant.role_template_keys
              else array_append(
                platform_grant.role_template_keys,
                'support_elevation_' || elevation.profile
              )
            end as role_template_keys,
            array(
              select distinct permission_key
              from unnest(
                platform_grant.permission_keys
                || coalesce(elevation.permission_keys, array[]::text[])
              ) as permission_key
            ) as permission_keys,
            null::uuid as governing_partner_organization_id,
            elevation.active_elevation_count
          from candidate_organizations as candidate
          inner join app.organizations as organization
            on organization.id = candidate.organization_id
          cross join platform_grant
          left join active_elevations as elevation
            on elevation.organization_id = organization.id
        )
        select
          grant_rows.organization_id as "organizationId",
          grant_rows.organization_type as "organizationType",
          grant_rows.organization_name as "organizationName",
          grant_rows.access_path as "accessPath",
          grant_rows.role_template_keys as "roleTemplateKeys",
          grant_rows.permission_keys as "permissionKeys",
          grant_rows.governing_partner_organization_id
            as "governingPartnerOrganizationId",
          grant_rows.active_elevation_count as "activeElevationCount",
          distributor_profile.vertical_key as "verticalKey",
          distributor_profile.vertical_version_id as "verticalVersionId",
          vertical_version.version as "verticalVersion",
          vertical_version.schema_version as "verticalSchemaVersion",
          vertical_version.definition as "verticalDefinition"
        from grant_rows
        left join app.distributor_profiles as distributor_profile
          on distributor_profile.organization_id = grant_rows.organization_id
        left join app.vertical_versions as vertical_version
          on vertical_version.id = distributor_profile.vertical_version_id
        order by
          grant_rows.organization_type,
          grant_rows.organization_name,
          grant_rows.access_path
      `);
      const rows = (
        Array.isArray(result)
          ? result
          : (
              result as unknown as {
                rows: WorkspaceGrantRow[];
              }
            ).rows
      ) as WorkspaceGrantRow[];

      const workspaces = new Map<string, AccessibleWorkspace>();
      for (const row of rows) {
        if (row.activeElevationCount && row.activeElevationCount > 1) {
          throw new AccessInvariantError(
            `User ${userId} has overlapping support elevations for organization ${row.organizationId}`
          );
        }
        const existing = workspaces.get(row.organizationId);
        const workspace = existing ?? {
          organizationId: row.organizationId,
          type: row.organizationType,
          name: row.organizationName,
          accessPaths: [],
          roleTemplateKeys: [],
          permissionKeys: [],
          governingPartnerOrganizationId: null,
          experience:
            row.organizationType === 'distributor'
              ? resolveWorkspaceExperience(row)
              : null,
        };

        if (!workspace.accessPaths.includes(row.accessPath)) {
          workspace.accessPaths.push(row.accessPath);
        }
        workspace.roleTemplateKeys.push(...row.roleTemplateKeys);
        workspace.permissionKeys.push(...row.permissionKeys);
        if (row.governingPartnerOrganizationId) {
          workspace.governingPartnerOrganizationId =
            row.governingPartnerOrganizationId;
        }
        workspaces.set(row.organizationId, workspace);
      }

      return [...workspaces.values()]
        .map((workspace) => ({
          ...workspace,
          roleTemplateKeys: [...new Set(workspace.roleTemplateKeys)].sort(),
          permissionKeys: [...new Set(workspace.permissionKeys)].sort(),
        }))
        .sort(
          (left, right) =>
            left.type.localeCompare(right.type) ||
            left.name.localeCompare(right.name)
        );
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' }
  );
}

export function selectAccessibleWorkspace(
  workspaces: readonly AccessibleWorkspace[],
  input: { organizationId?: string | null; type?: OrganizationType }
) {
  return selectWorkspace(workspaces, input);
}
