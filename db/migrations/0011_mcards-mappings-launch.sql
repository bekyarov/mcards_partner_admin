CREATE TABLE "app"."distributor_launch_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"from_state" varchar(32),
	"to_state" varchar(32) NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"reason" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "distributor_launch_events_from_state_check" CHECK ("app"."distributor_launch_events"."from_state" is null or "app"."distributor_launch_events"."from_state" in ('draft', 'mapping_required', 'validating', 'ready', 'live', 'mapping_error', 'suspended', 'archived')),
	CONSTRAINT "distributor_launch_events_to_state_check" CHECK ("app"."distributor_launch_events"."to_state" in ('draft', 'mapping_required', 'validating', 'ready', 'live', 'mapping_error', 'suspended', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "app"."distributor_launches" (
	"distributor_organization_id" uuid PRIMARY KEY NOT NULL,
	"state" varchar(32) DEFAULT 'mapping_required' NOT NULL,
	"active_mapping_set_id" uuid,
	"readiness_status" varchar(24) DEFAULT 'unknown' NOT NULL,
	"readiness_version" integer DEFAULT 0 NOT NULL,
	"readiness_run_id" uuid,
	"readiness_checked_at" timestamp with time zone,
	"readiness_checked_by_user_id" uuid,
	"live_at" timestamp with time zone,
	"live_by_user_id" uuid,
	"suspended_at" timestamp with time zone,
	"suspended_by_user_id" uuid,
	"archived_at" timestamp with time zone,
	"archived_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "distributor_launches_state_check" CHECK ("app"."distributor_launches"."state" in ('draft', 'mapping_required', 'validating', 'ready', 'live', 'mapping_error', 'suspended', 'archived')),
	CONSTRAINT "distributor_launches_readiness_check" CHECK ("app"."distributor_launches"."readiness_status" in ('unknown', 'ready', 'blocked')),
	CONSTRAINT "distributor_launches_readiness_version_check" CHECK ("app"."distributor_launches"."readiness_version" >= 0),
	CONSTRAINT "distributor_launches_live_state_check" CHECK ("app"."distributor_launches"."state" <> 'live' or ("app"."distributor_launches"."active_mapping_set_id" is not null and "app"."distributor_launches"."live_at" is not null and "app"."distributor_launches"."live_by_user_id" is not null and "app"."distributor_launches"."readiness_status" = 'ready')),
	CONSTRAINT "distributor_launches_suspended_state_check" CHECK ("app"."distributor_launches"."state" <> 'suspended' or ("app"."distributor_launches"."suspended_at" is not null and "app"."distributor_launches"."suspended_by_user_id" is not null)),
	CONSTRAINT "distributor_launches_archived_state_check" CHECK (("app"."distributor_launches"."state" = 'archived') = ("app"."distributor_launches"."archived_at" is not null and "app"."distributor_launches"."archived_by_user_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "internal"."external_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(40) DEFAULT 'mcards' NOT NULL,
	"environment" varchar(24) NOT NULL,
	"name" varchar(120) NOT NULL,
	"status" varchar(24) DEFAULT 'draft' NOT NULL,
	"api_base_url" text NOT NULL,
	"credential_reference" varchar(160) NOT NULL,
	"capabilities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"health_status" varchar(24) DEFAULT 'unknown' NOT NULL,
	"last_health_checked_at" timestamp with time zone,
	"last_health_error_code" varchar(100),
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "external_connections_identity_unique" UNIQUE("provider","environment","name"),
	CONSTRAINT "external_connections_provider_check" CHECK ("internal"."external_connections"."provider" = 'mcards'),
	CONSTRAINT "external_connections_environment_check" CHECK ("internal"."external_connections"."environment" in ('uat', 'production')),
	CONSTRAINT "external_connections_status_check" CHECK ("internal"."external_connections"."status" in ('draft', 'active', 'disabled', 'retired')),
	CONSTRAINT "external_connections_health_check" CHECK ("internal"."external_connections"."health_status" in ('unknown', 'healthy', 'degraded', 'unavailable')),
	CONSTRAINT "external_connections_https_check" CHECK ("internal"."external_connections"."api_base_url" ~ '^https://[^/?#]+(:[0-9]+)?(/[^?#]*)?$'),
	CONSTRAINT "external_connections_credential_reference_check" CHECK ("internal"."external_connections"."credential_reference" ~ '^env:MCARDS_[A-Z0-9_]+$'),
	CONSTRAINT "external_connections_retired_state_check" CHECK (("internal"."external_connections"."status" = 'retired') = ("internal"."external_connections"."retired_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "internal"."external_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mapping_set_id" uuid NOT NULL,
	"resource_type" varchar(40) NOT NULL,
	"external_id" uuid NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"label" varchar(160),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "external_mappings_set_resource_unique" UNIQUE("mapping_set_id","resource_type","external_id"),
	CONSTRAINT "external_mappings_resource_type_check" CHECK ("internal"."external_mappings"."resource_type" in ('distributor', 'distributor_card', 'currency')),
	CONSTRAINT "external_mappings_primary_type_check" CHECK (not "internal"."external_mappings"."is_primary" or "internal"."external_mappings"."resource_type" = 'distributor_card')
);
--> statement-breakpoint
CREATE TABLE "app"."launch_readiness_checks" (
	"run_id" uuid NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"check_key" varchar(100) NOT NULL,
	"status" varchar(16) NOT NULL,
	"blocking" boolean DEFAULT true NOT NULL,
	"safe_details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"checked_by_user_id" uuid NOT NULL,
	CONSTRAINT "launch_readiness_checks_pk" PRIMARY KEY("run_id","check_key"),
	CONSTRAINT "launch_readiness_checks_key_check" CHECK ("app"."launch_readiness_checks"."check_key" ~ '^[a-z][a-z0-9_]*$'),
	CONSTRAINT "launch_readiness_checks_status_check" CHECK ("app"."launch_readiness_checks"."status" in ('passed', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "internal"."mcards_mapping_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" varchar(24) DEFAULT 'draft' NOT NULL,
	"association_confirmed" boolean DEFAULT false NOT NULL,
	"confirmed_by_user_id" uuid,
	"confirmed_at" timestamp with time zone,
	"last_validated_at" timestamp with time zone,
	"validation_summary" jsonb,
	"activated_by_user_id" uuid,
	"activated_at" timestamp with time zone,
	"retired_by_user_id" uuid,
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "mcards_mapping_sets_version_unique" UNIQUE("distributor_organization_id","connection_id","version"),
	CONSTRAINT "mcards_mapping_sets_version_check" CHECK ("internal"."mcards_mapping_sets"."version" > 0),
	CONSTRAINT "mcards_mapping_sets_status_check" CHECK ("internal"."mcards_mapping_sets"."status" in ('draft', 'validating', 'valid', 'invalid', 'active', 'degraded', 'retired')),
	CONSTRAINT "mcards_mapping_sets_confirmation_check" CHECK ("internal"."mcards_mapping_sets"."association_confirmed" = ("internal"."mcards_mapping_sets"."confirmed_by_user_id" is not null and "internal"."mcards_mapping_sets"."confirmed_at" is not null)),
	CONSTRAINT "mcards_mapping_sets_activation_check" CHECK ("internal"."mcards_mapping_sets"."status" not in ('active', 'degraded') or ("internal"."mcards_mapping_sets"."activated_by_user_id" is not null and "internal"."mcards_mapping_sets"."activated_at" is not null)),
	CONSTRAINT "mcards_mapping_sets_retired_check" CHECK (("internal"."mcards_mapping_sets"."status" = 'retired') = ("internal"."mcards_mapping_sets"."retired_by_user_id" is not null and "internal"."mcards_mapping_sets"."retired_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "internal"."mapping_validation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mapping_set_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"safe_evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error_code" varchar(100),
	"error_detail" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mapping_validation_runs_status_check" CHECK ("internal"."mapping_validation_runs"."status" in ('pending', 'running', 'succeeded', 'failed')),
	CONSTRAINT "mapping_validation_runs_lifecycle_check" CHECK (("internal"."mapping_validation_runs"."status" = 'pending' and "internal"."mapping_validation_runs"."started_at" is null and "internal"."mapping_validation_runs"."completed_at" is null)
        or ("internal"."mapping_validation_runs"."status" = 'running' and "internal"."mapping_validation_runs"."started_at" is not null and "internal"."mapping_validation_runs"."completed_at" is null)
        or ("internal"."mapping_validation_runs"."status" in ('succeeded', 'failed') and "internal"."mapping_validation_runs"."started_at" is not null and "internal"."mapping_validation_runs"."completed_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "app"."distributor_launch_events" ADD CONSTRAINT "distributor_launch_events_distributor_organization_id_distributor_launches_distributor_organization_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."distributor_launches"("distributor_organization_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launch_events" ADD CONSTRAINT "distributor_launch_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_active_mapping_set_id_mcards_mapping_sets_id_fk" FOREIGN KEY ("active_mapping_set_id") REFERENCES "internal"."mcards_mapping_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_readiness_checked_by_user_id_users_id_fk" FOREIGN KEY ("readiness_checked_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_live_by_user_id_users_id_fk" FOREIGN KEY ("live_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_suspended_by_user_id_users_id_fk" FOREIGN KEY ("suspended_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_archived_by_user_id_users_id_fk" FOREIGN KEY ("archived_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."external_mappings" ADD CONSTRAINT "external_mappings_mapping_set_id_mcards_mapping_sets_id_fk" FOREIGN KEY ("mapping_set_id") REFERENCES "internal"."mcards_mapping_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."launch_readiness_checks" ADD CONSTRAINT "launch_readiness_checks_distributor_organization_id_distributor_launches_distributor_organization_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."distributor_launches"("distributor_organization_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."launch_readiness_checks" ADD CONSTRAINT "launch_readiness_checks_checked_by_user_id_users_id_fk" FOREIGN KEY ("checked_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD CONSTRAINT "mcards_mapping_sets_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD CONSTRAINT "mcards_mapping_sets_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD CONSTRAINT "mcards_mapping_sets_confirmed_by_user_id_users_id_fk" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD CONSTRAINT "mcards_mapping_sets_activated_by_user_id_users_id_fk" FOREIGN KEY ("activated_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD CONSTRAINT "mcards_mapping_sets_retired_by_user_id_users_id_fk" FOREIGN KEY ("retired_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mapping_validation_runs" ADD CONSTRAINT "mapping_validation_runs_mapping_set_id_mcards_mapping_sets_id_fk" FOREIGN KEY ("mapping_set_id") REFERENCES "internal"."mcards_mapping_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mapping_validation_runs" ADD CONSTRAINT "mapping_validation_runs_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "distributor_launch_events_distributor_time_idx" ON "app"."distributor_launch_events" USING btree ("distributor_organization_id","occurred_at");--> statement-breakpoint
CREATE INDEX "distributor_launches_state_idx" ON "app"."distributor_launches" USING btree ("state","readiness_status");--> statement-breakpoint
CREATE UNIQUE INDEX "external_connections_active_environment_unique" ON "internal"."external_connections" USING btree ("provider","environment") WHERE "internal"."external_connections"."status" = 'active';--> statement-breakpoint
CREATE INDEX "external_connections_status_idx" ON "internal"."external_connections" USING btree ("provider","environment","status");--> statement-breakpoint
CREATE UNIQUE INDEX "external_mappings_one_distributor_per_set" ON "internal"."external_mappings" USING btree ("mapping_set_id") WHERE "internal"."external_mappings"."resource_type" = 'distributor';--> statement-breakpoint
CREATE UNIQUE INDEX "external_mappings_one_primary_card_per_set" ON "internal"."external_mappings" USING btree ("mapping_set_id") WHERE "internal"."external_mappings"."resource_type" = 'distributor_card' and "internal"."external_mappings"."is_primary";--> statement-breakpoint
CREATE INDEX "external_mappings_external_lookup_idx" ON "internal"."external_mappings" USING btree ("resource_type","external_id");--> statement-breakpoint
CREATE INDEX "launch_readiness_checks_distributor_run_idx" ON "app"."launch_readiness_checks" USING btree ("distributor_organization_id","run_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mcards_mapping_sets_operational_unique" ON "internal"."mcards_mapping_sets" USING btree ("distributor_organization_id","connection_id") WHERE "internal"."mcards_mapping_sets"."status" in ('active', 'degraded');--> statement-breakpoint
CREATE INDEX "mcards_mapping_sets_distributor_status_idx" ON "internal"."mcards_mapping_sets" USING btree ("distributor_organization_id","status","version");--> statement-breakpoint
CREATE INDEX "mapping_validation_runs_set_created_idx" ON "internal"."mapping_validation_runs" USING btree ("mapping_set_id","created_at");
--> statement-breakpoint
CREATE FUNCTION "internal"."current_user_has_permission"(required_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM app.platform_memberships membership
    JOIN app.platform_membership_roles membership_role
      ON membership_role.platform_membership_id = membership.id
    JOIN app.role_template_permissions role_permission
      ON role_permission.role_template_id = membership_role.role_template_id
    WHERE membership.user_id = app.current_user_id()
      AND membership.status = 'active'
      AND membership.valid_from <= current_timestamp
      AND (membership.valid_until IS NULL OR membership.valid_until > current_timestamp)
      AND role_permission.permission_key = required_permission
  )
$$;
--> statement-breakpoint
CREATE FUNCTION "internal"."current_user_can_access_distributor"(distributor_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
  SELECT
    distributor_id = app.current_organization_id()
    OR EXISTS (
      SELECT 1
      FROM app.organization_relationships governance
      WHERE governance.parent_organization_id = app.current_organization_id()
        AND governance.child_organization_id = distributor_id
        AND governance.type = 'governs'
        AND governance.status = 'active'
        AND governance.valid_from <= current_timestamp
        AND (governance.valid_until IS NULL OR governance.valid_until > current_timestamp)
    )
    OR internal.current_user_has_permission('platform.organizations.read')
$$;
--> statement-breakpoint
CREATE FUNCTION "internal"."validate_mcards_mapping_set_shape"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  distributor_count integer;
  card_count integer;
  primary_card_count integer;
BEGIN
  IF NEW.status IN ('validating', 'valid', 'active', 'degraded') THEN
    SELECT
      count(*) FILTER (WHERE resource_type = 'distributor'),
      count(*) FILTER (WHERE resource_type = 'distributor_card'),
      count(*) FILTER (WHERE resource_type = 'distributor_card' AND is_primary)
    INTO distributor_count, card_count, primary_card_count
    FROM internal.external_mappings
    WHERE mapping_set_id = NEW.id;

    IF distributor_count <> 1 OR card_count < 1 OR primary_card_count <> 1 THEN
      RAISE EXCEPTION 'mCards mapping set requires one Distributor, at least one card, and one primary card'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.status IN ('active', 'degraded') AND NOT NEW.association_confirmed THEN
    RAISE EXCEPTION 'active mCards mapping set requires association confirmation'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "mcards_mapping_sets_shape"
BEFORE INSERT OR UPDATE ON "internal"."mcards_mapping_sets"
FOR EACH ROW EXECUTE FUNCTION "internal"."validate_mcards_mapping_set_shape"();
--> statement-breakpoint
CREATE FUNCTION "internal"."guard_external_mapping"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  target_connection_id uuid;
  target_distributor_id uuid;
  target_status text;
BEGIN
  SELECT connection_id, distributor_organization_id, status
  INTO target_connection_id, target_distributor_id, target_status
  FROM internal.mcards_mapping_sets
  WHERE id = COALESCE(NEW.mapping_set_id, OLD.mapping_set_id);

  IF target_status NOT IN ('draft', 'invalid') THEN
    RAISE EXCEPTION 'validated or operational mCards mappings are immutable'
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP <> 'DELETE' AND EXISTS (
    SELECT 1
    FROM internal.external_mappings existing
    JOIN internal.mcards_mapping_sets existing_set
      ON existing_set.id = existing.mapping_set_id
    WHERE existing_set.connection_id = target_connection_id
      AND existing.resource_type = NEW.resource_type
      AND existing.external_id = NEW.external_id
      AND existing_set.distributor_organization_id <> target_distributor_id
  ) THEN
    RAISE EXCEPTION 'external resource is already claimed by another Distributor'
      USING ERRCODE = '23505';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "external_mappings_guard"
BEFORE INSERT OR UPDATE OR DELETE ON "internal"."external_mappings"
FOR EACH ROW EXECUTE FUNCTION "internal"."guard_external_mapping"();
--> statement-breakpoint
CREATE FUNCTION "internal"."validate_distributor_launch_mapping"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.active_mapping_set_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM internal.mcards_mapping_sets mapping_set
    WHERE mapping_set.id = NEW.active_mapping_set_id
      AND mapping_set.distributor_organization_id = NEW.distributor_organization_id
      AND mapping_set.status IN ('active', 'degraded')
  ) THEN
    RAISE EXCEPTION 'launch mapping must be operational and belong to the Distributor'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "distributor_launches_mapping_guard"
BEFORE INSERT OR UPDATE ON "app"."distributor_launches"
FOR EACH ROW EXECUTE FUNCTION "internal"."validate_distributor_launch_mapping"();
--> statement-breakpoint
CREATE FUNCTION "internal"."reject_append_only_change"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = '55000';
END
$$;
--> statement-breakpoint
CREATE TRIGGER "distributor_launch_events_append_only"
BEFORE UPDATE OR DELETE ON "app"."distributor_launch_events"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "launch_readiness_checks_append_only"
BEFORE UPDATE OR DELETE ON "app"."launch_readiness_checks"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
INSERT INTO "app"."distributor_launches" ("distributor_organization_id", "state")
SELECT organization.id, 'mapping_required'
FROM "app"."organizations" organization
WHERE organization.type = 'distributor'
ON CONFLICT ("distributor_organization_id") DO NOTHING;
--> statement-breakpoint
ALTER TABLE "internal"."external_connections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."external_connections" FORCE ROW LEVEL SECURITY;
CREATE POLICY "external_connections_platform_read"
ON "internal"."external_connections" FOR SELECT
USING ("internal"."current_user_has_permission"('platform.integrations.read'));
CREATE POLICY "external_connections_platform_write"
ON "internal"."external_connections" FOR ALL
USING ("internal"."current_user_has_permission"('platform.integrations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."mcards_mapping_sets" FORCE ROW LEVEL SECURITY;
CREATE POLICY "mcards_mapping_sets_scoped_read"
ON "internal"."mcards_mapping_sets" FOR SELECT
USING (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
CREATE POLICY "mcards_mapping_sets_platform_write"
ON "internal"."mcards_mapping_sets" FOR ALL
USING ("internal"."current_user_has_permission"('platform.integrations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
--> statement-breakpoint
ALTER TABLE "internal"."external_mappings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."external_mappings" FORCE ROW LEVEL SECURITY;
CREATE POLICY "external_mappings_scoped_read"
ON "internal"."external_mappings" FOR SELECT
USING (EXISTS (
  SELECT 1 FROM "internal"."mcards_mapping_sets" mapping_set
  WHERE mapping_set.id = "external_mappings"."mapping_set_id"
));
CREATE POLICY "external_mappings_platform_write"
ON "internal"."external_mappings" FOR ALL
USING ("internal"."current_user_has_permission"('platform.integrations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
--> statement-breakpoint
ALTER TABLE "internal"."mapping_validation_runs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."mapping_validation_runs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "mapping_validation_runs_platform_read"
ON "internal"."mapping_validation_runs" FOR SELECT
USING ("internal"."current_user_has_permission"('platform.integrations.read'));
CREATE POLICY "mapping_validation_runs_platform_write"
ON "internal"."mapping_validation_runs" FOR ALL
USING ("internal"."current_user_has_permission"('platform.integrations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."distributor_launches" FORCE ROW LEVEL SECURITY;
CREATE POLICY "distributor_launches_scoped_read"
ON "app"."distributor_launches" FOR SELECT
USING (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
CREATE POLICY "distributor_launches_platform_write"
ON "app"."distributor_launches" FOR ALL
USING ("internal"."current_user_has_permission"('platform.distributors.launch'))
WITH CHECK ("internal"."current_user_has_permission"('platform.distributors.launch'));
CREATE POLICY "distributor_launches_scoped_initial_insert"
ON "app"."distributor_launches" FOR INSERT
WITH CHECK (
  "state" = 'mapping_required'
  AND "active_mapping_set_id" is null
  AND "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
--> statement-breakpoint
ALTER TABLE "app"."launch_readiness_checks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."launch_readiness_checks" FORCE ROW LEVEL SECURITY;
CREATE POLICY "launch_readiness_checks_scoped_read"
ON "app"."launch_readiness_checks" FOR SELECT
USING ("internal"."current_user_can_access_distributor"("distributor_organization_id"));
CREATE POLICY "launch_readiness_checks_platform_write"
ON "app"."launch_readiness_checks" FOR INSERT
WITH CHECK ("internal"."current_user_has_permission"('platform.distributors.launch'));
--> statement-breakpoint
ALTER TABLE "app"."distributor_launch_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."distributor_launch_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "distributor_launch_events_scoped_read"
ON "app"."distributor_launch_events" FOR SELECT
USING ("internal"."current_user_can_access_distributor"("distributor_organization_id"));
CREATE POLICY "distributor_launch_events_platform_write"
ON "app"."distributor_launch_events" FOR INSERT
WITH CHECK ("internal"."current_user_has_permission"('platform.distributors.launch'));
