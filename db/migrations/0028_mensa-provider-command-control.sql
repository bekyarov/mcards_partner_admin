CREATE TABLE "app"."configuration_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"purpose" varchar(32) NOT NULL,
	"object_key" varchar(320) NOT NULL,
	"original_file_name" varchar(240) NOT NULL,
	"content_type" varchar(80) NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer,
	"height" integer,
	"content_hash" varchar(64) NOT NULL,
	"scan_status" varchar(24) DEFAULT 'pending' NOT NULL,
	"scan_evidence_reference" varchar(240),
	"scanned_at" timestamp with time zone,
	"status" varchar(24) DEFAULT 'staged' NOT NULL,
	"provider_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	CONSTRAINT "configuration_assets_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "configuration_assets_purpose_check" CHECK ("app"."configuration_assets"."purpose" in ('mcash_icon', 'splash_screen')),
	CONSTRAINT "configuration_assets_content_type_check" CHECK ("app"."configuration_assets"."content_type" in ('image/png', 'image/jpeg', 'image/webp')),
	CONSTRAINT "configuration_assets_size_check" CHECK ("app"."configuration_assets"."byte_size" > 0 and "app"."configuration_assets"."byte_size" <= 15728640),
	CONSTRAINT "configuration_assets_dimensions_check" CHECK (("app"."configuration_assets"."width" is null and "app"."configuration_assets"."height" is null) or ("app"."configuration_assets"."width" > 0 and "app"."configuration_assets"."height" > 0)),
	CONSTRAINT "configuration_assets_hash_check" CHECK ("app"."configuration_assets"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "configuration_assets_scan_check" CHECK ("app"."configuration_assets"."scan_status" in ('pending', 'clean', 'rejected')),
	CONSTRAINT "configuration_assets_status_check" CHECK ("app"."configuration_assets"."status" in ('staged', 'ready', 'publishing', 'published', 'failed', 'retired')),
	CONSTRAINT "configuration_assets_ready_check" CHECK ("app"."configuration_assets"."status" not in ('ready', 'publishing', 'published') or "app"."configuration_assets"."scan_status" = 'clean')
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_command_intents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"configuration_version_id" uuid,
	"command_kind" varchar(48) NOT NULL,
	"operation_key" varchar(240) NOT NULL,
	"flag_key" varchar(120) NOT NULL,
	"aggregate_type" varchar(48) NOT NULL,
	"aggregate_external_id" uuid NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"input_hash" varchar(64) NOT NULL,
	"safe_input" jsonb NOT NULL,
	"status" varchar(24) DEFAULT 'prepared' NOT NULL,
	"mapping_set_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"dispatch_count" integer DEFAULT 0 NOT NULL,
	"provider_response_hash" varchar(64),
	"safe_provider_result" jsonb,
	"error_code" varchar(100),
	"request_evidence" jsonb,
	"reconciliation_status" varchar(24) DEFAULT 'not_started' NOT NULL,
	"safe_readback" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"dispatched_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"reconciled_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_command_intents_actor_idempotency_unique" UNIQUE("created_by_user_id","operation_key","idempotency_key"),
	CONSTRAINT "provider_command_intents_kind_check" CHECK ("internal"."provider_command_intents"."command_kind" in ('distributor_styling', 'distributor_feature_add', 'distributor_feature_update', 'distributor_feature_remove', 'distributor_feature_order', 'distributor_asset_publish')),
	CONSTRAINT "provider_command_intents_status_check" CHECK ("internal"."provider_command_intents"."status" in ('prepared', 'dispatching', 'succeeded', 'failed', 'ambiguous', 'reconciled')),
	CONSTRAINT "provider_command_intents_dispatch_check" CHECK ("internal"."provider_command_intents"."dispatch_count" between 0 and 1 and ("internal"."provider_command_intents"."dispatch_count" = 0) = ("internal"."provider_command_intents"."dispatched_at" is null)),
	CONSTRAINT "provider_command_intents_hash_check" CHECK ("internal"."provider_command_intents"."input_hash" ~ '^[0-9a-f]{64}$' and ("internal"."provider_command_intents"."provider_response_hash" is null or "internal"."provider_command_intents"."provider_response_hash" ~ '^[0-9a-f]{64}$')),
	CONSTRAINT "provider_command_intents_reconciliation_check" CHECK ("internal"."provider_command_intents"."reconciliation_status" in ('not_started', 'pending', 'matched', 'divergent', 'manual_required'))
);
--> statement-breakpoint
ALTER TABLE "app"."configuration_assets" ADD CONSTRAINT "configuration_assets_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_assets" ADD CONSTRAINT "configuration_assets_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_assets" ADD CONSTRAINT "configuration_assets_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_configuration_version_id_configuration_versions_id_fk" FOREIGN KEY ("configuration_version_id") REFERENCES "app"."configuration_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_mapping_set_id_mcards_mapping_sets_id_fk" FOREIGN KEY ("mapping_set_id") REFERENCES "internal"."mcards_mapping_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "configuration_assets_distributor_status_idx" ON "app"."configuration_assets" USING btree ("distributor_organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "provider_command_intents_distributor_status_idx" ON "internal"."provider_command_intents" USING btree ("distributor_organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "provider_command_intents_aggregate_idx" ON "internal"."provider_command_intents" USING btree ("aggregate_type","aggregate_external_id","created_at");
--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents"
ADD CONSTRAINT "provider_command_intents_status_shape_check"
CHECK (
  ("status" = 'prepared') = (
    "dispatch_count" = 0 AND "completed_at" is null
  )
  AND ("status" = 'dispatching') = (
    "dispatch_count" = 1 AND "completed_at" is null
  )
  AND ("status" in ('succeeded', 'failed', 'ambiguous', 'reconciled')) = (
    "completed_at" is not null
  )
  AND (
    "status" <> 'reconciled'
    OR "reconciliation_status" = 'matched'
  )
  AND ("reconciliation_status" = 'matched') = ("reconciled_at" is not null)
);
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_configuration_asset_identity_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."distributor_organization_id" IS DISTINCT FROM NEW."distributor_organization_id"
    OR OLD."purpose" IS DISTINCT FROM NEW."purpose"
    OR OLD."object_key" IS DISTINCT FROM NEW."object_key"
    OR OLD."original_file_name" IS DISTINCT FROM NEW."original_file_name"
    OR OLD."content_type" IS DISTINCT FROM NEW."content_type"
    OR OLD."byte_size" IS DISTINCT FROM NEW."byte_size"
    OR OLD."width" IS DISTINCT FROM NEW."width"
    OR OLD."height" IS DISTINCT FROM NEW."height"
    OR OLD."content_hash" IS DISTINCT FROM NEW."content_hash"
    OR OLD."created_at" IS DISTINCT FROM NEW."created_at"
    OR OLD."created_by_user_id" IS DISTINCT FROM NEW."created_by_user_id" THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'configuration asset identity is immutable';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "configuration_assets_identity_immutable"
BEFORE UPDATE ON "app"."configuration_assets"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_configuration_asset_identity_immutable"();
CREATE TRIGGER "configuration_assets_no_delete"
BEFORE DELETE ON "app"."configuration_assets"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_provider_command_intent_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."distributor_organization_id" IS DISTINCT FROM NEW."distributor_organization_id"
    OR OLD."configuration_version_id" IS DISTINCT FROM NEW."configuration_version_id"
    OR OLD."command_kind" IS DISTINCT FROM NEW."command_kind"
    OR OLD."operation_key" IS DISTINCT FROM NEW."operation_key"
    OR OLD."flag_key" IS DISTINCT FROM NEW."flag_key"
    OR OLD."aggregate_type" IS DISTINCT FROM NEW."aggregate_type"
    OR OLD."aggregate_external_id" IS DISTINCT FROM NEW."aggregate_external_id"
    OR OLD."idempotency_key" IS DISTINCT FROM NEW."idempotency_key"
    OR OLD."input_hash" IS DISTINCT FROM NEW."input_hash"
    OR OLD."safe_input" IS DISTINCT FROM NEW."safe_input"
    OR OLD."mapping_set_id" IS DISTINCT FROM NEW."mapping_set_id"
    OR OLD."connection_id" IS DISTINCT FROM NEW."connection_id"
    OR OLD."created_at" IS DISTINCT FROM NEW."created_at"
    OR OLD."created_by_user_id" IS DISTINCT FROM NEW."created_by_user_id" THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'provider command intent is immutable';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "provider_command_intents_identity_immutable"
BEFORE UPDATE ON "internal"."provider_command_intents"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_provider_command_intent_immutable"();
CREATE TRIGGER "provider_command_intents_no_delete"
BEFORE DELETE ON "internal"."provider_command_intents"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
ALTER TABLE "app"."configuration_assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."configuration_assets" FORCE ROW LEVEL SECURITY;
CREATE POLICY "configuration_assets_context"
ON "app"."configuration_assets" FOR ALL
USING (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_command_intents" FORCE ROW LEVEL SECURITY;
CREATE POLICY "provider_command_intents_context"
ON "internal"."provider_command_intents" FOR ALL
USING (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
