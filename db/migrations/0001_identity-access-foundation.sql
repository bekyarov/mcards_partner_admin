CREATE TABLE "app"."membership_access_scopes" (
	"membership_id" uuid PRIMARY KEY NOT NULL,
	"scope_type" varchar(32) NOT NULL,
	"granted_by_user_id" uuid,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_access_scopes_type_check" CHECK ("app"."membership_access_scopes"."scope_type" in ('organization_only', 'all_governed', 'selected_distributors'))
);
--> statement-breakpoint
CREATE TABLE "app"."membership_roles" (
	"membership_id" uuid NOT NULL,
	"role_template_id" uuid NOT NULL,
	"granted_by_user_id" uuid,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_roles_pk" PRIMARY KEY("membership_id","role_template_id")
);
--> statement-breakpoint
CREATE TABLE "app"."membership_scope_distributors" (
	"membership_id" uuid NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_scope_distributors_pk" PRIMARY KEY("membership_id","distributor_organization_id")
);
--> statement-breakpoint
CREATE TABLE "app"."organization_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_until" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "organization_memberships_status_check" CHECK ("app"."organization_memberships"."status" in ('active', 'suspended', 'ended')),
	CONSTRAINT "organization_memberships_valid_period_check" CHECK ("app"."organization_memberships"."valid_until" is null or "app"."organization_memberships"."valid_until" > "app"."organization_memberships"."valid_from"),
	CONSTRAINT "organization_memberships_ended_state_check" CHECK (("app"."organization_memberships"."status" = 'ended') = ("app"."organization_memberships"."ended_at" is not null)),
	CONSTRAINT "organization_memberships_ended_period_check" CHECK ("app"."organization_memberships"."status" <> 'ended' or ("app"."organization_memberships"."valid_until" is not null and "app"."organization_memberships"."ended_at" = "app"."organization_memberships"."valid_until"))
);
--> statement-breakpoint
CREATE TABLE "app"."permissions" (
	"key" varchar(160) PRIMARY KEY NOT NULL,
	"description" text NOT NULL,
	"risk_level" varchar(16) DEFAULT 'low' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "permissions_key_format_check" CHECK ("app"."permissions"."key" ~ '^[a-z][a-z0-9]*(\.[a-z][a-z0-9_]*)+$'),
	CONSTRAINT "permissions_risk_level_check" CHECK ("app"."permissions"."risk_level" in ('low', 'medium', 'high', 'critical'))
);
--> statement-breakpoint
CREATE TABLE "app"."platform_membership_roles" (
	"platform_membership_id" uuid NOT NULL,
	"role_template_id" uuid NOT NULL,
	"granted_by_user_id" uuid,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_membership_roles_pk" PRIMARY KEY("platform_membership_id","role_template_id")
);
--> statement-breakpoint
CREATE TABLE "app"."platform_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_until" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "platform_memberships_status_check" CHECK ("app"."platform_memberships"."status" in ('active', 'suspended', 'ended')),
	CONSTRAINT "platform_memberships_valid_period_check" CHECK ("app"."platform_memberships"."valid_until" is null or "app"."platform_memberships"."valid_until" > "app"."platform_memberships"."valid_from"),
	CONSTRAINT "platform_memberships_ended_state_check" CHECK (("app"."platform_memberships"."status" = 'ended') = ("app"."platform_memberships"."ended_at" is not null)),
	CONSTRAINT "platform_memberships_ended_period_check" CHECK ("app"."platform_memberships"."status" <> 'ended' or ("app"."platform_memberships"."valid_until" is not null and "app"."platform_memberships"."ended_at" = "app"."platform_memberships"."valid_until"))
);
--> statement-breakpoint
CREATE TABLE "app"."role_template_permissions" (
	"role_template_id" uuid NOT NULL,
	"permission_key" varchar(160) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "role_template_permissions_pk" PRIMARY KEY("role_template_id","permission_key")
);
--> statement-breakpoint
CREATE TABLE "app"."role_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope_type" varchar(32) NOT NULL,
	"key" varchar(100) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"owner_organization_id" uuid,
	"assignability_rank" smallint DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "role_templates_scope_type_check" CHECK ("app"."role_templates"."scope_type" in ('platform', 'partner', 'distributor')),
	CONSTRAINT "role_templates_key_format_check" CHECK ("app"."role_templates"."key" ~ '^[a-z][a-z0-9_]*$'),
	CONSTRAINT "role_templates_assignability_rank_check" CHECK ("app"."role_templates"."assignability_rank" >= 0),
	CONSTRAINT "role_templates_platform_owner_check" CHECK ("app"."role_templates"."scope_type" <> 'platform' or "app"."role_templates"."owner_organization_id" is null)
);
--> statement-breakpoint
ALTER TABLE "app"."membership_access_scopes" ADD CONSTRAINT "membership_access_scopes_membership_id_organization_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "app"."organization_memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_access_scopes" ADD CONSTRAINT "membership_access_scopes_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_roles" ADD CONSTRAINT "membership_roles_membership_id_organization_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "app"."organization_memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_roles" ADD CONSTRAINT "membership_roles_role_template_id_role_templates_id_fk" FOREIGN KEY ("role_template_id") REFERENCES "app"."role_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_roles" ADD CONSTRAINT "membership_roles_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_scope_distributors" ADD CONSTRAINT "membership_scope_distributors_membership_id_membership_access_scopes_membership_id_fk" FOREIGN KEY ("membership_id") REFERENCES "app"."membership_access_scopes"("membership_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_scope_distributors" ADD CONSTRAINT "membership_scope_distributors_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."organization_memberships" ADD CONSTRAINT "organization_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."organization_memberships" ADD CONSTRAINT "organization_memberships_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."platform_membership_roles" ADD CONSTRAINT "platform_membership_roles_platform_membership_id_platform_memberships_id_fk" FOREIGN KEY ("platform_membership_id") REFERENCES "app"."platform_memberships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."platform_membership_roles" ADD CONSTRAINT "platform_membership_roles_role_template_id_role_templates_id_fk" FOREIGN KEY ("role_template_id") REFERENCES "app"."role_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."platform_membership_roles" ADD CONSTRAINT "platform_membership_roles_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."platform_memberships" ADD CONSTRAINT "platform_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."role_template_permissions" ADD CONSTRAINT "role_template_permissions_role_template_id_role_templates_id_fk" FOREIGN KEY ("role_template_id") REFERENCES "app"."role_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."role_template_permissions" ADD CONSTRAINT "role_template_permissions_permission_key_permissions_key_fk" FOREIGN KEY ("permission_key") REFERENCES "app"."permissions"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."role_templates" ADD CONSTRAINT "role_templates_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "membership_scope_distributors_distributor_idx" ON "app"."membership_scope_distributors" USING btree ("distributor_organization_id","membership_id");--> statement-breakpoint
CREATE INDEX "organization_memberships_current_lookup_idx" ON "app"."organization_memberships" USING btree ("user_id","organization_id","status","valid_from","valid_until");--> statement-breakpoint
CREATE INDEX "platform_memberships_current_lookup_idx" ON "app"."platform_memberships" USING btree ("user_id","status","valid_from","valid_until");--> statement-breakpoint
CREATE UNIQUE INDEX "role_templates_platform_key_unique" ON "app"."role_templates" USING btree ("scope_type","key") WHERE "app"."role_templates"."owner_organization_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "role_templates_owner_key_unique" ON "app"."role_templates" USING btree ("owner_organization_id","key") WHERE "app"."role_templates"."owner_organization_id" is not null;
--> statement-breakpoint
CREATE FUNCTION "app"."reject_membership_identity_change"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
	IF OLD.user_id IS DISTINCT FROM NEW.user_id
		OR OLD.organization_id IS DISTINCT FROM NEW.organization_id
		OR OLD.valid_from IS DISTINCT FROM NEW.valid_from THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'organization membership identity and effective start are immutable';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "organization_memberships_identity_immutable"
BEFORE UPDATE OF "user_id", "organization_id", "valid_from"
ON "app"."organization_memberships"
FOR EACH ROW
EXECUTE FUNCTION "app"."reject_membership_identity_change"();
--> statement-breakpoint
CREATE FUNCTION "app"."reject_platform_membership_identity_change"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
	IF OLD.user_id IS DISTINCT FROM NEW.user_id
		OR OLD.valid_from IS DISTINCT FROM NEW.valid_from THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'platform membership identity and effective start are immutable';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "platform_memberships_identity_immutable"
BEFORE UPDATE OF "user_id", "valid_from" ON "app"."platform_memberships"
FOR EACH ROW
EXECUTE FUNCTION "app"."reject_platform_membership_identity_change"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_role_template_owner_type"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	owner_type app.organization_type;
BEGIN
	IF NEW.owner_organization_id IS NULL THEN
		RETURN NEW;
	END IF;

	SELECT organization.type
	INTO owner_type
	FROM app.organizations AS organization
	WHERE organization.id = NEW.owner_organization_id;

	-- Let the foreign key report a missing owner organization.
	IF owner_type IS NULL THEN
		RETURN NEW;
	END IF;

	IF owner_type::text <> NEW.scope_type THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'role template owner does not match role scope',
			DETAIL = format('organization %s has type %s but role scope is %s', NEW.owner_organization_id, owner_type, NEW.scope_type);
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "role_templates_owner_type"
BEFORE INSERT OR UPDATE OF "scope_type", "owner_organization_id"
ON "app"."role_templates"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_role_template_owner_type"();
--> statement-breakpoint
CREATE FUNCTION "app"."reject_role_template_identity_change"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
	IF OLD.scope_type IS DISTINCT FROM NEW.scope_type
		OR OLD.key IS DISTINCT FROM NEW.key
		OR OLD.owner_organization_id IS DISTINCT FROM NEW.owner_organization_id THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'role template scope, key, and owner are immutable';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "role_templates_identity_immutable"
BEFORE UPDATE OF "scope_type", "key", "owner_organization_id"
ON "app"."role_templates"
FOR EACH ROW
EXECUTE FUNCTION "app"."reject_role_template_identity_change"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_membership_role_compatibility"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	member_organization_id uuid;
	member_organization_type app.organization_type;
	role_scope_type varchar(32);
	role_owner_organization_id uuid;
	role_archived_at timestamptz;
BEGIN
	SELECT membership.organization_id, organization.type
	INTO member_organization_id, member_organization_type
	FROM app.organization_memberships AS membership
	JOIN app.organizations AS organization ON organization.id = membership.organization_id
	WHERE membership.id = NEW.membership_id;

	SELECT role.scope_type, role.owner_organization_id, role.archived_at
	INTO role_scope_type, role_owner_organization_id, role_archived_at
	FROM app.role_templates AS role
	WHERE role.id = NEW.role_template_id;

	-- Let the foreign keys report missing membership or role rows.
	IF member_organization_type IS NULL OR role_scope_type IS NULL THEN
		RETURN NEW;
	END IF;

	IF role_scope_type <> member_organization_type::text THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'role template is incompatible with membership organization type';
	END IF;

	IF role_owner_organization_id IS NOT NULL
		AND role_owner_organization_id <> member_organization_id THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'organization-owned role cannot be assigned outside its owner organization';
	END IF;

	IF role_archived_at IS NOT NULL THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'archived role template cannot be assigned';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "membership_roles_compatibility"
BEFORE INSERT OR UPDATE OF "membership_id", "role_template_id"
ON "app"."membership_roles"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_membership_role_compatibility"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_platform_membership_role_compatibility"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	role_scope_type varchar(32);
	role_owner_organization_id uuid;
	role_archived_at timestamptz;
BEGIN
	SELECT role.scope_type, role.owner_organization_id, role.archived_at
	INTO role_scope_type, role_owner_organization_id, role_archived_at
	FROM app.role_templates AS role
	WHERE role.id = NEW.role_template_id;

	-- Let the foreign key report a missing role row.
	IF role_scope_type IS NULL THEN
		RETURN NEW;
	END IF;

	IF role_scope_type <> 'platform'
		OR role_owner_organization_id IS NOT NULL
		OR role_archived_at IS NOT NULL THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'platform memberships require an active platform-managed role';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "platform_membership_roles_compatibility"
BEFORE INSERT OR UPDATE OF "platform_membership_id", "role_template_id"
ON "app"."platform_membership_roles"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_platform_membership_role_compatibility"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_membership_access_scope"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	member_organization_type app.organization_type;
BEGIN
	SELECT organization.type
	INTO member_organization_type
	FROM app.organization_memberships AS membership
	JOIN app.organizations AS organization ON organization.id = membership.organization_id
	WHERE membership.id = NEW.membership_id;

	-- Let the foreign key report a missing membership row.
	IF member_organization_type IS NULL THEN
		RETURN NEW;
	END IF;

	IF member_organization_type = 'distributor' AND NEW.scope_type <> 'organization_only' THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'direct Distributor membership must use organization_only scope';
	END IF;

	IF NEW.scope_type <> 'selected_distributors'
		AND EXISTS (
			SELECT 1
			FROM app.membership_scope_distributors AS selected
			WHERE selected.membership_id = NEW.membership_id
		) THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'selected Distributor rows require selected_distributors scope';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "membership_access_scopes_compatibility"
BEFORE INSERT OR UPDATE OF "membership_id", "scope_type"
ON "app"."membership_access_scopes"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_membership_access_scope"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_selected_distributor_scope"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	partner_organization_id uuid;
	member_organization_type app.organization_type;
	selected_scope_type varchar(32);
	distributor_type app.organization_type;
BEGIN
	SELECT membership.organization_id, organization.type, access_scope.scope_type
	INTO partner_organization_id, member_organization_type, selected_scope_type
	FROM app.membership_access_scopes AS access_scope
	JOIN app.organization_memberships AS membership ON membership.id = access_scope.membership_id
	JOIN app.organizations AS organization ON organization.id = membership.organization_id
	WHERE access_scope.membership_id = NEW.membership_id;

	SELECT organization.type
	INTO distributor_type
	FROM app.organizations AS organization
	WHERE organization.id = NEW.distributor_organization_id;

	-- Let the foreign keys report missing membership/scope/organization rows.
	IF member_organization_type IS NULL OR distributor_type IS NULL THEN
		RETURN NEW;
	END IF;

	IF member_organization_type <> 'partner'
		OR selected_scope_type <> 'selected_distributors'
		OR distributor_type <> 'distributor' THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'selected scope must connect a Partner membership to a Distributor';
	END IF;

	IF NOT EXISTS (
		SELECT 1
		FROM app.organization_relationships AS governance
		WHERE governance.type = 'governs'
			AND governance.status = 'active'
			AND governance.parent_organization_id = partner_organization_id
			AND governance.child_organization_id = NEW.distributor_organization_id
			AND governance.valid_from <= current_timestamp
			AND (governance.valid_until IS NULL OR governance.valid_until > current_timestamp)
	) THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'selected Distributor is not currently governed by the membership Partner';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "membership_scope_distributors_compatibility"
BEFORE INSERT OR UPDATE OF "membership_id", "distributor_organization_id"
ON "app"."membership_scope_distributors"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_selected_distributor_scope"();
--> statement-breakpoint
ALTER TABLE "app"."organization_memberships"
ADD CONSTRAINT "organization_memberships_no_overlapping_active_periods"
EXCLUDE USING gist (
	"user_id" extensions.gist_uuid_ops WITH =,
	"organization_id" extensions.gist_uuid_ops WITH =,
	tstzrange("valid_from", COALESCE("valid_until", 'infinity'::timestamptz), '[)') WITH &&
)
WHERE ("status" = 'active');
--> statement-breakpoint
ALTER TABLE "app"."platform_memberships"
ADD CONSTRAINT "platform_memberships_no_overlapping_active_periods"
EXCLUDE USING gist (
	"user_id" extensions.gist_uuid_ops WITH =,
	tstzrange("valid_from", COALESCE("valid_until", 'infinity'::timestamptz), '[)') WITH &&
)
WHERE ("status" = 'active');
