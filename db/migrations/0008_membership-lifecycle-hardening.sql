CREATE FUNCTION "app"."enforce_membership_lifecycle_update"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	is_owner boolean;
	has_recovery_owner boolean;
BEGIN
	IF OLD.status = 'ended' AND NEW IS DISTINCT FROM OLD THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'ended memberships are immutable';
	END IF;

	IF OLD.valid_until IS NOT NULL
		AND OLD.valid_until <= current_timestamp
		AND NEW IS DISTINCT FROM OLD THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'expired memberships are immutable';
	END IF;

	SELECT EXISTS (
		SELECT 1
		FROM app.membership_roles membership_role
		JOIN app.role_templates role ON role.id = membership_role.role_template_id
		WHERE membership_role.membership_id = OLD.id
			AND role.key IN ('partner_owner', 'distributor_owner')
			AND role.archived_at IS NULL
	) INTO is_owner;

	IF is_owner AND (NEW.status <> 'active' OR NEW.valid_until IS NOT NULL) THEN
		SELECT EXISTS (
			SELECT 1
			FROM app.organization_memberships membership
			JOIN app.membership_roles membership_role ON membership_role.membership_id = membership.id
			JOIN app.role_templates role ON role.id = membership_role.role_template_id
			WHERE membership.organization_id = OLD.organization_id
				AND membership.id <> OLD.id
				AND membership.status = 'active'
				AND membership.valid_from <= current_timestamp
				AND membership.valid_until IS NULL
				AND role.key IN ('partner_owner', 'distributor_owner')
				AND role.archived_at IS NULL
		) INTO has_recovery_owner;

		IF NOT has_recovery_owner THEN
			RAISE EXCEPTION USING
				ERRCODE = 'check_violation',
				MESSAGE = 'an organization must retain a non-expiring recovery owner';
		END IF;
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "organization_memberships_lifecycle_guard"
BEFORE UPDATE ON "app"."organization_memberships"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_membership_lifecycle_update"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_owner_role_assignment"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	role_key varchar(100);
	membership_status varchar(32);
	membership_valid_from timestamptz;
	membership_valid_until timestamptz;
BEGIN
	SELECT key INTO role_key
	FROM app.role_templates
	WHERE id = NEW.role_template_id AND archived_at IS NULL;

	IF role_key IS NULL OR role_key NOT IN ('partner_owner', 'distributor_owner') THEN
		RETURN NEW;
	END IF;

	SELECT status, valid_from, valid_until
	INTO membership_status, membership_valid_from, membership_valid_until
	FROM app.organization_memberships
	WHERE id = NEW.membership_id;

	IF membership_status <> 'active'
		OR membership_valid_from > current_timestamp
		OR membership_valid_until IS NOT NULL THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'owner roles require a current non-expiring membership';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "membership_roles_owner_assignment_guard"
BEFORE INSERT OR UPDATE OF "membership_id", "role_template_id"
ON "app"."membership_roles"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_owner_role_assignment"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_owner_role_removal"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	role_key varchar(100);
	member_organization_id uuid;
	has_recovery_owner boolean;
BEGIN
	SELECT key INTO role_key FROM app.role_templates WHERE id = OLD.role_template_id;
	IF role_key IS NULL OR role_key NOT IN ('partner_owner', 'distributor_owner') THEN
		RETURN OLD;
	END IF;

	SELECT organization_id INTO member_organization_id
	FROM app.organization_memberships
	WHERE id = OLD.membership_id;

	SELECT EXISTS (
		SELECT 1
		FROM app.organization_memberships membership
		JOIN app.membership_roles membership_role ON membership_role.membership_id = membership.id
		JOIN app.role_templates role ON role.id = membership_role.role_template_id
		WHERE membership.organization_id = member_organization_id
			AND membership.id <> OLD.membership_id
			AND membership.status = 'active'
			AND membership.valid_from <= current_timestamp
			AND membership.valid_until IS NULL
			AND role.key IN ('partner_owner', 'distributor_owner')
			AND role.archived_at IS NULL
	) INTO has_recovery_owner;

	IF NOT has_recovery_owner THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'the last non-expiring owner role cannot be removed';
	END IF;

	RETURN OLD;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "membership_roles_owner_removal_guard"
BEFORE DELETE ON "app"."membership_roles"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_owner_role_removal"();
