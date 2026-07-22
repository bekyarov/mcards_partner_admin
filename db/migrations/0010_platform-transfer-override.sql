CREATE FUNCTION "app"."has_current_platform_permission"(required_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = pg_catalog, app, public
AS $$
	SELECT EXISTS (
		SELECT 1
		FROM app.platform_memberships membership
		JOIN app.platform_membership_roles membership_role
			ON membership_role.platform_membership_id = membership.id
		JOIN app.role_template_permissions role_permission
			ON role_permission.role_template_id = membership_role.role_template_id
		JOIN app.role_templates role
			ON role.id = membership_role.role_template_id
		WHERE membership.user_id = app.current_user_id()
			AND membership.status = 'active'
			AND membership.valid_from <= current_timestamp
			AND (membership.valid_until IS NULL OR membership.valid_until > current_timestamp)
			AND role.scope_type = 'platform'
			AND role.owner_organization_id IS NULL
			AND role.archived_at IS NULL
			AND role_permission.permission_key = required_permission
	)
$$;
--> statement-breakpoint
CREATE POLICY "distributor_transfers_platform_override"
ON "app"."distributor_transfers" FOR ALL
USING ("app"."has_current_platform_permission"('platform.governance.override_transfer'))
WITH CHECK ("app"."has_current_platform_permission"('platform.governance.override_transfer'));
