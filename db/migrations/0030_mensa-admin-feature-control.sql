CREATE TABLE "internal"."provider_feature_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"provider_feature_external_id" uuid NOT NULL,
	"purpose" varchar(40) NOT NULL,
	"object_key" varchar(320) NOT NULL,
	"original_file_name" varchar(240) NOT NULL,
	"content_type" varchar(80) NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"scan_status" varchar(24) DEFAULT 'pending' NOT NULL,
	"scan_evidence_reference" varchar(240),
	"scanned_at" timestamp with time zone,
	"status" varchar(24) DEFAULT 'staged' NOT NULL,
	"provider_resource_external_id" uuid,
	"provider_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	CONSTRAINT "provider_feature_assets_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "provider_feature_assets_purpose_check" CHECK ("internal"."provider_feature_assets"."purpose" in ('display_icon', 'secondary_display_icon', 'feature_campaign_image', 'banner_image')),
	CONSTRAINT "provider_feature_assets_content_type_check" CHECK ("internal"."provider_feature_assets"."content_type" in ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
	CONSTRAINT "provider_feature_assets_size_check" CHECK ("internal"."provider_feature_assets"."byte_size" > 0 and "internal"."provider_feature_assets"."byte_size" <= 5242880),
	CONSTRAINT "provider_feature_assets_dimensions_check" CHECK ("internal"."provider_feature_assets"."width" > 0 and "internal"."provider_feature_assets"."height" > 0),
	CONSTRAINT "provider_feature_assets_hash_check" CHECK ("internal"."provider_feature_assets"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "provider_feature_assets_scan_check" CHECK ("internal"."provider_feature_assets"."scan_status" in ('pending', 'clean', 'rejected')),
	CONSTRAINT "provider_feature_assets_status_check" CHECK ("internal"."provider_feature_assets"."status" in ('staged', 'ready', 'publishing', 'published', 'failed', 'retired')),
	CONSTRAINT "provider_feature_assets_ready_check" CHECK ("internal"."provider_feature_assets"."status" not in ('ready', 'publishing', 'published') or "internal"."provider_feature_assets"."scan_status" = 'clean'),
	CONSTRAINT "provider_feature_assets_published_check" CHECK ("internal"."provider_feature_assets"."status" <> 'published' or "internal"."provider_feature_assets"."provider_url" is not null)
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_feature_drafts" (
	"connection_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"provider_feature_external_id" uuid NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"document" jsonb NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	CONSTRAINT "provider_feature_drafts_pk" PRIMARY KEY("connection_id","feature_key"),
	CONSTRAINT "provider_feature_drafts_revision_check" CHECK ("internal"."provider_feature_drafts"."revision" > 0 and "internal"."provider_feature_drafts"."schema_version" = 1),
	CONSTRAINT "provider_feature_drafts_hash_check" CHECK ("internal"."provider_feature_drafts"."content_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_feature_projections" (
	"connection_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"provider_feature_external_id" uuid NOT NULL,
	"safe_provider_state" jsonb NOT NULL,
	"request_evidence" jsonb NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_command_id" uuid,
	CONSTRAINT "provider_feature_projections_pk" PRIMARY KEY("connection_id","feature_key")
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_feature_publications" (
	"connection_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"version_id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_by_user_id" uuid NOT NULL,
	CONSTRAINT "provider_feature_publications_pk" PRIMARY KEY("connection_id","feature_key")
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_feature_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"feature_key" varchar(120) NOT NULL,
	"provider_feature_external_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"document" jsonb NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"approval_reason" text NOT NULL,
	"approved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_by_user_id" uuid NOT NULL,
	CONSTRAINT "provider_feature_versions_number_unique" UNIQUE("connection_id","feature_key","version"),
	CONSTRAINT "provider_feature_versions_content_unique" UNIQUE("connection_id","feature_key","content_hash"),
	CONSTRAINT "provider_feature_versions_shape_check" CHECK ("internal"."provider_feature_versions"."version" > 0 and "internal"."provider_feature_versions"."schema_version" = 1 and length("internal"."provider_feature_versions"."approval_reason") between 8 and 2000),
	CONSTRAINT "provider_feature_versions_hash_check" CHECK ("internal"."provider_feature_versions"."content_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" DROP CONSTRAINT "provider_command_intents_kind_check";--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ALTER COLUMN "distributor_organization_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ALTER COLUMN "mapping_set_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD COLUMN "scope_type" varchar(24) DEFAULT 'distributor' NOT NULL;--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD COLUMN "provider_feature_version_id" uuid;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_assets" ADD CONSTRAINT "provider_feature_assets_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_assets" ADD CONSTRAINT "provider_feature_assets_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_assets" ADD CONSTRAINT "provider_feature_assets_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_assets" ADD CONSTRAINT "provider_feature_assets_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_drafts" ADD CONSTRAINT "provider_feature_drafts_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_drafts" ADD CONSTRAINT "provider_feature_drafts_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_drafts" ADD CONSTRAINT "provider_feature_drafts_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_drafts" ADD CONSTRAINT "provider_feature_drafts_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_projections" ADD CONSTRAINT "provider_feature_projections_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_projections" ADD CONSTRAINT "provider_feature_projections_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_projections" ADD CONSTRAINT "provider_feature_projections_last_command_id_provider_command_intents_id_fk" FOREIGN KEY ("last_command_id") REFERENCES "internal"."provider_command_intents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_publications" ADD CONSTRAINT "provider_feature_publications_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_publications" ADD CONSTRAINT "provider_feature_publications_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_publications" ADD CONSTRAINT "provider_feature_publications_version_id_provider_feature_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "internal"."provider_feature_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_publications" ADD CONSTRAINT "provider_feature_publications_command_id_provider_command_intents_id_fk" FOREIGN KEY ("command_id") REFERENCES "internal"."provider_command_intents"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_publications" ADD CONSTRAINT "provider_feature_publications_published_by_user_id_users_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_versions" ADD CONSTRAINT "provider_feature_versions_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_versions" ADD CONSTRAINT "provider_feature_versions_feature_key_feature_catalog_key_fk" FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_versions" ADD CONSTRAINT "provider_feature_versions_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_feature_assets_feature_idx" ON "internal"."provider_feature_assets" USING btree ("connection_id","feature_key","status","created_at");--> statement-breakpoint
CREATE INDEX "provider_feature_versions_feature_idx" ON "internal"."provider_feature_versions" USING btree ("connection_id","feature_key","approved_at");--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_provider_feature_version_id_provider_feature_versions_id_fk" FOREIGN KEY ("provider_feature_version_id") REFERENCES "internal"."provider_feature_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_command_intents_platform_idx" ON "internal"."provider_command_intents" USING btree ("scope_type","connection_id","status","created_at");--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_scope_check" CHECK ("internal"."provider_command_intents"."scope_type" in ('distributor', 'platform'));--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_scope_shape_check" CHECK (("internal"."provider_command_intents"."scope_type" = 'distributor' and "internal"."provider_command_intents"."distributor_organization_id" is not null and "internal"."provider_command_intents"."mapping_set_id" is not null) or ("internal"."provider_command_intents"."scope_type" = 'platform' and "internal"."provider_command_intents"."distributor_organization_id" is null and "internal"."provider_command_intents"."mapping_set_id" is null and "internal"."provider_command_intents"."configuration_version_id" is null));--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_authority_shape_check" CHECK (("internal"."provider_command_intents"."command_kind" like 'distributor_%' and "internal"."provider_command_intents"."scope_type" = 'distributor' and "internal"."provider_command_intents"."provider_feature_version_id" is null) or ("internal"."provider_command_intents"."command_kind" like 'admin_feature_%' and "internal"."provider_command_intents"."scope_type" = 'platform' and "internal"."provider_command_intents"."provider_feature_version_id" is not null));--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_kind_check" CHECK ("internal"."provider_command_intents"."command_kind" in ('distributor_styling', 'distributor_feature_add', 'distributor_feature_update', 'distributor_feature_remove', 'distributor_feature_order', 'distributor_asset_publish', 'admin_feature_update', 'admin_feature_asset_publish', 'admin_feature_asset_remove', 'admin_feature_syndication_update', 'admin_feature_syndication_remove'));
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "internal"."enforce_provider_command_intent_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."scope_type" IS DISTINCT FROM NEW."scope_type"
    OR OLD."distributor_organization_id" IS DISTINCT FROM NEW."distributor_organization_id"
    OR OLD."configuration_version_id" IS DISTINCT FROM NEW."configuration_version_id"
    OR OLD."provider_feature_version_id" IS DISTINCT FROM NEW."provider_feature_version_id"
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
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'provider command intent is immutable';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
DROP POLICY "provider_command_intents_context"
ON "internal"."provider_command_intents";
CREATE POLICY "provider_command_intents_scoped_read"
ON "internal"."provider_command_intents" FOR SELECT
USING (
  (
    "scope_type" = 'distributor'
    AND "internal"."current_user_can_access_distributor"(
      "distributor_organization_id"
    )
  )
  OR "internal"."current_user_has_permission"('platform.integrations.read')
);
CREATE POLICY "provider_command_intents_scoped_write"
ON "internal"."provider_command_intents" FOR ALL
USING (
  (
    "scope_type" = 'distributor'
    AND "internal"."current_user_can_access_distributor"(
      "distributor_organization_id"
    )
  )
  OR "internal"."current_user_has_permission"('platform.integrations.manage')
)
WITH CHECK (
  (
    "scope_type" = 'distributor'
    AND "internal"."current_user_can_access_distributor"(
      "distributor_organization_id"
    )
  )
  OR (
    "scope_type" = 'platform'
    AND "internal"."current_user_has_permission"('platform.integrations.manage')
  )
);
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_provider_feature_draft_identity_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."connection_id" IS DISTINCT FROM NEW."connection_id"
    OR OLD."feature_key" IS DISTINCT FROM NEW."feature_key"
    OR OLD."provider_feature_external_id" IS DISTINCT FROM NEW."provider_feature_external_id"
    OR OLD."schema_version" IS DISTINCT FROM NEW."schema_version"
    OR OLD."created_at" IS DISTINCT FROM NEW."created_at"
    OR OLD."created_by_user_id" IS DISTINCT FROM NEW."created_by_user_id" THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'provider feature draft identity is immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "provider_feature_drafts_identity_immutable"
BEFORE UPDATE ON "internal"."provider_feature_drafts"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_provider_feature_draft_identity_immutable"();
CREATE TRIGGER "provider_feature_drafts_no_delete"
BEFORE DELETE ON "internal"."provider_feature_drafts"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_provider_feature_asset_identity_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."connection_id" IS DISTINCT FROM NEW."connection_id"
    OR OLD."feature_key" IS DISTINCT FROM NEW."feature_key"
    OR OLD."provider_feature_external_id" IS DISTINCT FROM NEW."provider_feature_external_id"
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
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'provider feature asset identity is immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "provider_feature_assets_identity_immutable"
BEFORE UPDATE ON "internal"."provider_feature_assets"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_provider_feature_asset_identity_immutable"();
CREATE TRIGGER "provider_feature_assets_no_delete"
BEFORE DELETE ON "internal"."provider_feature_assets"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_provider_feature_projection_identity_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."connection_id" IS DISTINCT FROM NEW."connection_id"
    OR OLD."feature_key" IS DISTINCT FROM NEW."feature_key"
    OR OLD."provider_feature_external_id" IS DISTINCT FROM NEW."provider_feature_external_id" THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'provider feature projection identity is immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "provider_feature_projections_identity_immutable"
BEFORE UPDATE ON "internal"."provider_feature_projections"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_provider_feature_projection_identity_immutable"();
CREATE TRIGGER "provider_feature_projections_no_delete"
BEFORE DELETE ON "internal"."provider_feature_projections"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_provider_feature_publication_identity_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."connection_id" IS DISTINCT FROM NEW."connection_id"
    OR OLD."feature_key" IS DISTINCT FROM NEW."feature_key" THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'provider feature publication identity is immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "provider_feature_publications_identity_immutable"
BEFORE UPDATE ON "internal"."provider_feature_publications"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_provider_feature_publication_identity_immutable"();
CREATE TRIGGER "provider_feature_publications_no_delete"
BEFORE DELETE ON "internal"."provider_feature_publications"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "provider_feature_versions_no_update"
BEFORE UPDATE ON "internal"."provider_feature_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "provider_feature_versions_no_delete"
BEFORE DELETE ON "internal"."provider_feature_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_drafts" FORCE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_versions" FORCE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_assets" FORCE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_projections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_projections" FORCE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_publications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_publications" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "provider_feature_drafts_platform_read"
ON "internal"."provider_feature_drafts" FOR SELECT
USING ("internal"."current_user_has_permission"('platform.integrations.read'));
CREATE POLICY "provider_feature_drafts_platform_write"
ON "internal"."provider_feature_drafts" FOR ALL
USING ("internal"."current_user_has_permission"('platform.integrations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
CREATE POLICY "provider_feature_versions_platform_read"
ON "internal"."provider_feature_versions" FOR SELECT
USING ("internal"."current_user_has_permission"('platform.integrations.read'));
CREATE POLICY "provider_feature_versions_platform_write"
ON "internal"."provider_feature_versions" FOR INSERT
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
CREATE POLICY "provider_feature_assets_platform_read"
ON "internal"."provider_feature_assets" FOR SELECT
USING ("internal"."current_user_has_permission"('platform.integrations.read'));
CREATE POLICY "provider_feature_assets_platform_write"
ON "internal"."provider_feature_assets" FOR ALL
USING ("internal"."current_user_has_permission"('platform.integrations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
CREATE POLICY "provider_feature_projections_platform_read"
ON "internal"."provider_feature_projections" FOR SELECT
USING ("internal"."current_user_has_permission"('platform.integrations.read'));
CREATE POLICY "provider_feature_projections_platform_write"
ON "internal"."provider_feature_projections" FOR ALL
USING ("internal"."current_user_has_permission"('platform.integrations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
CREATE POLICY "provider_feature_publications_platform_read"
ON "internal"."provider_feature_publications" FOR SELECT
USING ("internal"."current_user_has_permission"('platform.integrations.read'));
CREATE POLICY "provider_feature_publications_platform_write"
ON "internal"."provider_feature_publications" FOR ALL
USING ("internal"."current_user_has_permission"('platform.integrations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
