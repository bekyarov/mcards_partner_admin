CREATE TABLE "app"."transfer_execution_snapshots" (
	"transfer_id" uuid PRIMARY KEY NOT NULL,
	"source_relationship_id" uuid NOT NULL,
	"snapshot_hash" varchar(64) NOT NULL,
	"snapshot" jsonb NOT NULL,
	"frozen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"frozen_by_user_id" uuid,
	CONSTRAINT "transfer_execution_snapshots_hash_check" CHECK ("app"."transfer_execution_snapshots"."snapshot_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "app"."transfer_reconciliation_items" (
	"transfer_id" uuid NOT NULL,
	"component" varchar(48) NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"blocks_provider_writes" boolean DEFAULT false NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_error_code" varchar(100),
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "transfer_reconciliation_items_pk" PRIMARY KEY("transfer_id","component"),
	CONSTRAINT "transfer_reconciliation_items_component_check" CHECK ("app"."transfer_reconciliation_items"."component" in ('entitlements', 'mappings', 'marketer_relationships', 'webhooks', 'provider_credentials', 'published_configuration', 'jobs', 'launch_state')),
	CONSTRAINT "transfer_reconciliation_items_status_check" CHECK ("app"."transfer_reconciliation_items"."status" in ('pending', 'resolved', 'action_required', 'failed')),
	CONSTRAINT "transfer_reconciliation_items_attempts_check" CHECK ("app"."transfer_reconciliation_items"."attempt_count" >= 0),
	CONSTRAINT "transfer_reconciliation_items_resolution_check" CHECK (("app"."transfer_reconciliation_items"."status" = 'resolved') = ("app"."transfer_reconciliation_items"."resolved_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."distributor_features" (
	"distributor_organization_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"configuration" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "distributor_features_pk" PRIMARY KEY("distributor_organization_id","feature_key")
);
--> statement-breakpoint
CREATE TABLE "app"."effective_entitlement_sources" (
	"subject_organization_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"grant_id" uuid NOT NULL,
	CONSTRAINT "effective_entitlement_sources_pk" PRIMARY KEY("subject_organization_id","feature_key","grant_id"),
	CONSTRAINT "effective_entitlement_sources_grant_unique" UNIQUE("subject_organization_id","feature_key","grant_id")
);
--> statement-breakpoint
CREATE TABLE "app"."effective_entitlements" (
	"subject_organization_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"status" varchar(24) NOT NULL,
	"algorithm_version" integer NOT NULL,
	"source_revision" varchar(64) NOT NULL,
	"evaluated_at" timestamp with time zone NOT NULL,
	"next_recompute_at" timestamp with time zone,
	CONSTRAINT "effective_entitlements_pk" PRIMARY KEY("subject_organization_id","feature_key"),
	CONSTRAINT "effective_entitlements_status_check" CHECK ("app"."effective_entitlements"."status" in ('entitled', 'not_entitled', 'pending_review')),
	CONSTRAINT "effective_entitlements_revision_check" CHECK ("app"."effective_entitlements"."algorithm_version" > 0 and "app"."effective_entitlements"."source_revision" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "app"."entitlement_grant_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"grant_id" uuid NOT NULL,
	"from_status" varchar(24),
	"to_status" varchar(24) NOT NULL,
	"actor_user_id" uuid,
	"source" varchar(80) NOT NULL,
	"reason" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entitlement_grant_events_from_status_check" CHECK ("app"."entitlement_grant_events"."from_status" is null or "app"."entitlement_grant_events"."from_status" in ('active', 'suspended', 'revoked', 'pending_review')),
	CONSTRAINT "entitlement_grant_events_to_status_check" CHECK ("app"."entitlement_grant_events"."to_status" in ('active', 'suspended', 'revoked', 'pending_review'))
);
--> statement-breakpoint
CREATE TABLE "app"."entitlement_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_organization_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"source_kind" varchar(24) NOT NULL,
	"source_organization_id" uuid,
	"source_reference" varchar(240) NOT NULL,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"transfer_behavior" varchar(32) NOT NULL,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_until" timestamp with time zone,
	"constraint_schema_version" integer DEFAULT 1 NOT NULL,
	"constraint_hash" varchar(64) NOT NULL,
	"constraints" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "entitlement_grants_provenance_unique" UNIQUE("subject_organization_id","feature_key","source_kind","source_reference"),
	CONSTRAINT "entitlement_grants_source_kind_check" CHECK ("app"."entitlement_grants"."source_kind" in ('platform', 'partner', 'distributor')),
	CONSTRAINT "entitlement_grants_source_shape_check" CHECK (("app"."entitlement_grants"."source_kind" = 'platform') = ("app"."entitlement_grants"."source_organization_id" is null)),
	CONSTRAINT "entitlement_grants_status_check" CHECK ("app"."entitlement_grants"."status" in ('active', 'suspended', 'revoked', 'pending_review')),
	CONSTRAINT "entitlement_grants_transfer_behavior_check" CHECK ("app"."entitlement_grants"."transfer_behavior" in ('retain', 'revoke', 'inherit_from_target', 'requires_review')),
	CONSTRAINT "entitlement_grants_valid_period_check" CHECK ("app"."entitlement_grants"."valid_until" is null or "app"."entitlement_grants"."valid_until" > "app"."entitlement_grants"."valid_from"),
	CONSTRAINT "entitlement_grants_constraint_hash_check" CHECK ("app"."entitlement_grants"."constraint_hash" ~ '^[0-9a-f]{64}$' and "app"."entitlement_grants"."constraint_schema_version" > 0)
);
--> statement-breakpoint
CREATE TABLE "app"."feature_catalog" (
	"key" varchar(120) PRIMARY KEY NOT NULL,
	"name" varchar(160) NOT NULL,
	"category" varchar(80) NOT NULL,
	"availability" varchar(24) DEFAULT 'available' NOT NULL,
	"configuration_schema_version" integer DEFAULT 1 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feature_catalog_key_check" CHECK ("app"."feature_catalog"."key" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
	CONSTRAINT "feature_catalog_availability_check" CHECK ("app"."feature_catalog"."availability" in ('available', 'restricted', 'retired')),
	CONSTRAINT "feature_catalog_schema_version_check" CHECK ("app"."feature_catalog"."configuration_schema_version" > 0)
);
--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD COLUMN "reconciliation_status" varchar(24) DEFAULT 'not_started' NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD COLUMN "provider_writes_blocked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD COLUMN "snapshot_frozen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD COLUMN "reconciled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."transfer_execution_snapshots" ADD CONSTRAINT "transfer_execution_snapshots_transfer_id_distributor_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "app"."distributor_transfers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_execution_snapshots" ADD CONSTRAINT "transfer_execution_snapshots_source_relationship_id_organization_relationships_id_fk" FOREIGN KEY ("source_relationship_id") REFERENCES "app"."organization_relationships"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_execution_snapshots" ADD CONSTRAINT "transfer_execution_snapshots_frozen_by_user_id_users_id_fk" FOREIGN KEY ("frozen_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_reconciliation_items" ADD CONSTRAINT "transfer_reconciliation_items_transfer_id_distributor_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "app"."distributor_transfers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_features" ADD CONSTRAINT "distributor_features_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_features" ADD CONSTRAINT "distributor_features_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_features" ADD CONSTRAINT "distributor_features_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."effective_entitlement_sources" ADD CONSTRAINT "effective_entitlement_sources_grant_id_entitlement_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "app"."entitlement_grants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."effective_entitlements" ADD CONSTRAINT "effective_entitlements_subject_organization_id_organizations_id_fk" FOREIGN KEY ("subject_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."effective_entitlements" ADD CONSTRAINT "effective_entitlements_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entitlement_grant_events" ADD CONSTRAINT "entitlement_grant_events_grant_id_entitlement_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "app"."entitlement_grants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entitlement_grant_events" ADD CONSTRAINT "entitlement_grant_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ADD CONSTRAINT "entitlement_grants_subject_organization_id_organizations_id_fk" FOREIGN KEY ("subject_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ADD CONSTRAINT "entitlement_grants_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ADD CONSTRAINT "entitlement_grants_source_organization_id_organizations_id_fk" FOREIGN KEY ("source_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ADD CONSTRAINT "entitlement_grants_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ADD CONSTRAINT "entitlement_grants_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transfer_reconciliation_items_status_idx" ON "app"."transfer_reconciliation_items" USING btree ("status","checked_at");--> statement-breakpoint
CREATE INDEX "effective_entitlements_status_idx" ON "app"."effective_entitlements" USING btree ("subject_organization_id","status");--> statement-breakpoint
CREATE INDEX "entitlement_grant_events_grant_time_idx" ON "app"."entitlement_grant_events" USING btree ("grant_id","occurred_at");--> statement-breakpoint
CREATE INDEX "entitlement_grants_effective_lookup_idx" ON "app"."entitlement_grants" USING btree ("subject_organization_id","feature_key","status","valid_from","valid_until");--> statement-breakpoint
CREATE INDEX "entitlement_grants_source_organization_idx" ON "app"."entitlement_grants" USING btree ("source_organization_id","status");--> statement-breakpoint
CREATE INDEX "feature_catalog_category_idx" ON "app"."feature_catalog" USING btree ("category","availability");--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD CONSTRAINT "distributor_transfers_reconciliation_status_check" CHECK ("app"."distributor_transfers"."reconciliation_status" in ('not_started', 'pending', 'resolved', 'action_required', 'failed'));--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD CONSTRAINT "distributor_transfers_reconciliation_shape_check" CHECK (("app"."distributor_transfers"."reconciliation_status" = 'resolved') = ("app"."distributor_transfers"."reconciled_at" is not null));
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_entitlement_grant_terms_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."subject_organization_id" IS DISTINCT FROM NEW."subject_organization_id"
    OR OLD."feature_key" IS DISTINCT FROM NEW."feature_key"
    OR OLD."source_kind" IS DISTINCT FROM NEW."source_kind"
    OR OLD."source_organization_id" IS DISTINCT FROM NEW."source_organization_id"
    OR OLD."source_reference" IS DISTINCT FROM NEW."source_reference"
    OR OLD."transfer_behavior" IS DISTINCT FROM NEW."transfer_behavior"
    OR OLD."valid_from" IS DISTINCT FROM NEW."valid_from"
    OR OLD."valid_until" IS DISTINCT FROM NEW."valid_until"
    OR OLD."constraint_schema_version" IS DISTINCT FROM NEW."constraint_schema_version"
    OR OLD."constraint_hash" IS DISTINCT FROM NEW."constraint_hash"
    OR OLD."constraints" IS DISTINCT FROM NEW."constraints"
    OR OLD."created_at" IS DISTINCT FROM NEW."created_at"
    OR OLD."created_by_user_id" IS DISTINCT FROM NEW."created_by_user_id" THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'issued entitlement grant terms are immutable';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "entitlement_grant_terms_immutable"
BEFORE UPDATE ON "app"."entitlement_grants"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_entitlement_grant_terms_immutable"();
--> statement-breakpoint
CREATE TRIGGER "entitlement_grant_events_append_only"
BEFORE UPDATE OR DELETE ON "app"."entitlement_grant_events"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
CREATE TRIGGER "transfer_execution_snapshots_append_only"
BEFORE UPDATE OR DELETE ON "app"."transfer_execution_snapshots"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
ALTER TABLE "app"."transfer_execution_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."transfer_execution_snapshots" FORCE ROW LEVEL SECURITY;
CREATE POLICY "transfer_execution_snapshots_context"
ON "app"."transfer_execution_snapshots" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."distributor_transfers" transfer
  WHERE transfer."id" = "transfer_execution_snapshots"."transfer_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."distributor_transfers" transfer
  WHERE transfer."id" = "transfer_execution_snapshots"."transfer_id"
));
--> statement-breakpoint
ALTER TABLE "app"."transfer_reconciliation_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."transfer_reconciliation_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "transfer_reconciliation_items_context"
ON "app"."transfer_reconciliation_items" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."distributor_transfers" transfer
  WHERE transfer."id" = "transfer_reconciliation_items"."transfer_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."distributor_transfers" transfer
  WHERE transfer."id" = "transfer_reconciliation_items"."transfer_id"
));
--> statement-breakpoint
ALTER TABLE "app"."feature_catalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."feature_catalog" FORCE ROW LEVEL SECURITY;
CREATE POLICY "feature_catalog_read"
ON "app"."feature_catalog" FOR SELECT USING (true);
CREATE POLICY "feature_catalog_platform_write"
ON "app"."feature_catalog" FOR ALL
USING ("internal"."current_user_has_permission"('platform.organizations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.organizations.manage'));
--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."entitlement_grants" FORCE ROW LEVEL SECURITY;
CREATE POLICY "entitlement_grants_context"
ON "app"."entitlement_grants" FOR ALL
USING (
  "internal"."current_user_can_access_distributor"("subject_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_distributor"("subject_organization_id")
);
--> statement-breakpoint
ALTER TABLE "app"."entitlement_grant_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."entitlement_grant_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "entitlement_grant_events_context"
ON "app"."entitlement_grant_events" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."entitlement_grants" entitlement_grant
  WHERE entitlement_grant."id" = "entitlement_grant_events"."grant_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."entitlement_grants" entitlement_grant
  WHERE entitlement_grant."id" = "entitlement_grant_events"."grant_id"
));
--> statement-breakpoint
ALTER TABLE "app"."effective_entitlements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."effective_entitlements" FORCE ROW LEVEL SECURITY;
CREATE POLICY "effective_entitlements_context"
ON "app"."effective_entitlements" FOR ALL
USING (
  "internal"."current_user_can_access_distributor"("subject_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_distributor"("subject_organization_id")
);
--> statement-breakpoint
ALTER TABLE "app"."effective_entitlement_sources" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."effective_entitlement_sources" FORCE ROW LEVEL SECURITY;
CREATE POLICY "effective_entitlement_sources_context"
ON "app"."effective_entitlement_sources" FOR ALL
USING (
  "internal"."current_user_can_access_distributor"("subject_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_distributor"("subject_organization_id")
);
--> statement-breakpoint
ALTER TABLE "app"."distributor_features" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."distributor_features" FORCE ROW LEVEL SECURITY;
CREATE POLICY "distributor_features_context"
ON "app"."distributor_features" FOR ALL
USING (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "app"."enforce_distributor_transfer_transition"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
  IF OLD.distributor_organization_id IS DISTINCT FROM NEW.distributor_organization_id
    OR OLD.source_partner_organization_id IS DISTINCT FROM NEW.source_partner_organization_id
    OR OLD.target_partner_organization_id IS DISTINCT FROM NEW.target_partner_organization_id
    OR OLD.source_relationship_id IS DISTINCT FROM NEW.source_relationship_id
    OR OLD.requested_by_user_id IS DISTINCT FROM NEW.requested_by_user_id
    OR OLD.requested_at IS DISTINCT FROM NEW.requested_at THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'transfer identity is immutable';
  END IF;

  IF OLD.status = 'cancelled' AND NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'cancelled transfers are immutable';
  END IF;

  IF OLD.status = 'completed' AND (
    OLD.status IS DISTINCT FROM NEW.status
    OR OLD.completed_relationship_id IS DISTINCT FROM NEW.completed_relationship_id
    OR OLD.scheduled_for IS DISTINCT FROM NEW.scheduled_for
    OR OLD.execution_started_at IS DISTINCT FROM NEW.execution_started_at
    OR OLD.completed_at IS DISTINCT FROM NEW.completed_at
    OR OLD.cancelled_at IS DISTINCT FROM NEW.cancelled_at
    OR OLD.failed_at IS DISTINCT FROM NEW.failed_at
    OR OLD.failure_code IS DISTINCT FROM NEW.failure_code
    OR OLD.snapshot_frozen_at IS DISTINCT FROM NEW.snapshot_frozen_at
    OR OLD.reason IS DISTINCT FROM NEW.reason
    OR OLD.metadata IS DISTINCT FROM NEW.metadata
    OR OLD.created_at IS DISTINCT FROM NEW.created_at
    OR OLD.created_by_user_id IS DISTINCT FROM NEW.created_by_user_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'completed transfer facts are immutable';
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status AND NOT (
    (OLD.status = 'requested' AND NEW.status IN ('source_approved', 'cancelled'))
    OR (OLD.status = 'source_approved' AND NEW.status IN ('target_approved', 'cancelled'))
    OR (OLD.status = 'target_approved' AND NEW.status IN ('scheduled', 'executing', 'cancelled'))
    OR (OLD.status = 'scheduled' AND NEW.status IN ('executing', 'cancelled'))
    OR (OLD.status = 'executing' AND NEW.status IN ('completed', 'failed'))
    OR (OLD.status = 'failed' AND NEW.status IN ('scheduled', 'executing', 'cancelled'))
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'invalid Distributor transfer state transition',
      DETAIL = format('%s -> %s', OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE POLICY "distributor_transfers_platform_read"
ON "app"."distributor_transfers" FOR SELECT
USING ("app"."has_current_platform_permission"('platform.governance.read'));
CREATE POLICY "distributor_transfers_distributor_read"
ON "app"."distributor_transfers" FOR SELECT
USING ("distributor_organization_id" = "app"."current_organization_id"());
