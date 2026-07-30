CREATE TABLE "internal"."provider_feature_bundle_projections" (
	"mapping_set_id" uuid NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"distributor_card_external_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"provider_feature_external_id" uuid NOT NULL,
	"bundled_feature_external_id" uuid,
	"bundled" boolean DEFAULT false NOT NULL,
	"sort_order" integer,
	"safe_provider_state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"request_evidence" jsonb NOT NULL,
	CONSTRAINT "provider_feature_bundle_projections_pk" PRIMARY KEY("mapping_set_id","distributor_card_external_id","feature_key"),
	CONSTRAINT "provider_feature_bundle_projection_bundle_unique" UNIQUE("connection_id","bundled_feature_external_id"),
	CONSTRAINT "provider_feature_bundle_projection_order_check" CHECK ("internal"."provider_feature_bundle_projections"."sort_order" is null or "internal"."provider_feature_bundle_projections"."sort_order" >= 0),
	CONSTRAINT "provider_feature_bundle_projection_identity_check" CHECK (("internal"."provider_feature_bundle_projections"."bundled" and "internal"."provider_feature_bundle_projections"."bundled_feature_external_id" is not null) or (not "internal"."provider_feature_bundle_projections"."bundled"))
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_feature_catalog_links" (
	"connection_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"provider_feature_external_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"last_observed_metadata" jsonb,
	"last_observed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	CONSTRAINT "provider_feature_catalog_links_pk" PRIMARY KEY("connection_id","feature_key"),
	CONSTRAINT "provider_feature_catalog_links_provider_unique" UNIQUE("connection_id","provider_feature_external_id"),
	CONSTRAINT "provider_feature_catalog_links_status_check" CHECK ("internal"."provider_feature_catalog_links"."status" in ('active', 'unavailable', 'retired'))
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_bundle_projections" ADD CONSTRAINT "provider_feature_bundle_projections_mapping_set_id_mcards_mapping_sets_id_fk" FOREIGN KEY ("mapping_set_id") REFERENCES "internal"."mcards_mapping_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_bundle_projections" ADD CONSTRAINT "provider_feature_bundle_projections_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_bundle_projections" ADD CONSTRAINT "provider_feature_bundle_projections_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_bundle_projections" ADD CONSTRAINT "provider_feature_bundle_projections_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_catalog_links" ADD CONSTRAINT "provider_feature_catalog_links_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_catalog_links" ADD CONSTRAINT "provider_feature_catalog_links_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_catalog_links" ADD CONSTRAINT "provider_feature_catalog_links_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_catalog_links" ADD CONSTRAINT "provider_feature_catalog_links_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_feature_bundle_projection_distributor_idx" ON "internal"."provider_feature_bundle_projections" USING btree ("distributor_organization_id","distributor_card_external_id","sort_order");--> statement-breakpoint
CREATE INDEX "provider_feature_catalog_links_status_idx" ON "internal"."provider_feature_catalog_links" USING btree ("connection_id","status");
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_provider_feature_catalog_link_identity_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."connection_id" IS DISTINCT FROM NEW."connection_id"
    OR OLD."feature_key" IS DISTINCT FROM NEW."feature_key"
    OR OLD."provider_feature_external_id" IS DISTINCT FROM NEW."provider_feature_external_id"
    OR OLD."created_at" IS DISTINCT FROM NEW."created_at"
    OR OLD."created_by_user_id" IS DISTINCT FROM NEW."created_by_user_id" THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'provider feature catalog link identity is immutable';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "provider_feature_catalog_links_identity_immutable"
BEFORE UPDATE ON "internal"."provider_feature_catalog_links"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_provider_feature_catalog_link_identity_immutable"();
CREATE TRIGGER "provider_feature_catalog_links_no_delete"
BEFORE DELETE ON "internal"."provider_feature_catalog_links"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "provider_feature_bundle_projections_no_delete"
BEFORE DELETE ON "internal"."provider_feature_bundle_projections"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_catalog_links" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_catalog_links" FORCE ROW LEVEL SECURITY;
CREATE POLICY "provider_feature_catalog_links_context"
ON "internal"."provider_feature_catalog_links" FOR SELECT
USING (
  "internal"."current_user_has_permission"('platform.integrations.read')
  OR EXISTS (
    SELECT 1
      FROM "internal"."mcards_mapping_sets" mapping_set
     WHERE mapping_set."connection_id" = "provider_feature_catalog_links"."connection_id"
       AND mapping_set."status" IN ('active', 'degraded')
       AND "internal"."current_user_can_access_distributor"(
         mapping_set."distributor_organization_id"
       )
  )
);
CREATE POLICY "provider_feature_catalog_links_platform_write"
ON "internal"."provider_feature_catalog_links" FOR ALL
USING (
  "internal"."current_user_has_permission"('platform.integrations.manage')
)
WITH CHECK (
  "internal"."current_user_has_permission"('platform.integrations.manage')
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_bundle_projections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_bundle_projections" FORCE ROW LEVEL SECURITY;
CREATE POLICY "provider_feature_bundle_projections_context"
ON "internal"."provider_feature_bundle_projections" FOR ALL
USING (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
