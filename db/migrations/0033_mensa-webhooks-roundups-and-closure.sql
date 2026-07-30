CREATE TABLE "internal"."provider_webhook_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"connection_id" uuid NOT NULL,
	"provider_webhook_external_id" uuid,
	"status" varchar(24) DEFAULT 'draft' NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"last_reconciled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	CONSTRAINT "provider_webhook_subscriptions_provider_unique" UNIQUE("connection_id","provider_webhook_external_id"),
	CONSTRAINT "provider_webhook_subscriptions_status_check" CHECK ("internal"."provider_webhook_subscriptions"."status" in ('draft', 'active', 'inactive', 'deleted', 'ambiguous')),
	CONSTRAINT "provider_webhook_subscriptions_revision_check" CHECK ("internal"."provider_webhook_subscriptions"."revision" >= 0)
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_webhook_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subscription_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"action" varchar(16) NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"document" jsonb,
	"content_hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	CONSTRAINT "provider_webhook_versions_subscription_version_unique" UNIQUE("subscription_id","version"),
	CONSTRAINT "provider_webhook_versions_action_check" CHECK ("internal"."provider_webhook_versions"."action" in ('create', 'update', 'delete')),
	CONSTRAINT "provider_webhook_versions_document_check" CHECK (("internal"."provider_webhook_versions"."action" = 'delete' and "internal"."provider_webhook_versions"."document" is null) or ("internal"."provider_webhook_versions"."action" <> 'delete' and "internal"."provider_webhook_versions"."document" is not null)),
	CONSTRAINT "provider_webhook_versions_hash_check" CHECK ("internal"."provider_webhook_versions"."content_hash" ~ '^[0-9a-f]{64}$' and "internal"."provider_webhook_versions"."version" > 0 and "internal"."provider_webhook_versions"."schema_version" = 1)
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" DROP CONSTRAINT "provider_command_intents_kind_check";--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" DROP CONSTRAINT "provider_command_intents_authority_shape_check";--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD COLUMN "provider_webhook_version_id" uuid;--> statement-breakpoint
ALTER TABLE "internal"."provider_webhook_subscriptions" ADD CONSTRAINT "provider_webhook_subscriptions_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_webhook_subscriptions" ADD CONSTRAINT "provider_webhook_subscriptions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_webhook_subscriptions" ADD CONSTRAINT "provider_webhook_subscriptions_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_webhook_versions" ADD CONSTRAINT "provider_webhook_versions_subscription_id_provider_webhook_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "internal"."provider_webhook_subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_webhook_versions" ADD CONSTRAINT "provider_webhook_versions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_webhook_subscriptions_connection_idx" ON "internal"."provider_webhook_subscriptions" USING btree ("connection_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "provider_webhook_versions_subscription_idx" ON "internal"."provider_webhook_versions" USING btree ("subscription_id","created_at");--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_provider_webhook_version_id_provider_webhook_versions_id_fk" FOREIGN KEY ("provider_webhook_version_id") REFERENCES "internal"."provider_webhook_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_kind_check" CHECK ("internal"."provider_command_intents"."command_kind" in ('distributor_styling', 'distributor_feature_add', 'distributor_feature_update', 'distributor_feature_remove', 'distributor_feature_order', 'distributor_asset_publish', 'admin_feature_update', 'admin_feature_asset_publish', 'admin_feature_asset_remove', 'admin_feature_syndication_update', 'admin_feature_syndication_remove', 'cardholder_profile_update', 'card_status_update', 'webhook_create', 'webhook_update', 'webhook_delete'));--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents" ADD CONSTRAINT "provider_command_intents_authority_shape_check" CHECK ((("internal"."provider_command_intents"."command_kind" like 'distributor_%' or "internal"."provider_command_intents"."command_kind" in ('cardholder_profile_update', 'card_status_update')) and "internal"."provider_command_intents"."scope_type" = 'distributor' and "internal"."provider_command_intents"."provider_feature_version_id" is null and "internal"."provider_command_intents"."provider_webhook_version_id" is null) or ("internal"."provider_command_intents"."command_kind" like 'admin_feature_%' and "internal"."provider_command_intents"."scope_type" = 'platform' and "internal"."provider_command_intents"."provider_feature_version_id" is not null and "internal"."provider_command_intents"."provider_webhook_version_id" is null) or ("internal"."provider_command_intents"."command_kind" like 'webhook_%' and "internal"."provider_command_intents"."scope_type" = 'platform' and "internal"."provider_command_intents"."provider_feature_version_id" is null and "internal"."provider_command_intents"."provider_webhook_version_id" is not null));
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
    OR OLD."provider_webhook_version_id" IS DISTINCT FROM NEW."provider_webhook_version_id"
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
CREATE FUNCTION "internal"."enforce_provider_webhook_subscription_identity"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."connection_id" IS DISTINCT FROM NEW."connection_id"
    OR OLD."created_at" IS DISTINCT FROM NEW."created_at"
    OR OLD."created_by_user_id" IS DISTINCT FROM NEW."created_by_user_id"
    OR (
      OLD."provider_webhook_external_id" IS NOT NULL
      AND OLD."provider_webhook_external_id"
        IS DISTINCT FROM NEW."provider_webhook_external_id"
    )
    OR NEW."revision" < OLD."revision"
    OR NEW."revision" > OLD."revision" + 1 THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'provider webhook subscription identity is immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "provider_webhook_subscriptions_identity"
BEFORE UPDATE ON "internal"."provider_webhook_subscriptions"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_provider_webhook_subscription_identity"();
CREATE TRIGGER "provider_webhook_subscriptions_no_delete"
BEFORE DELETE ON "internal"."provider_webhook_subscriptions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "provider_webhook_versions_no_update"
BEFORE UPDATE ON "internal"."provider_webhook_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "provider_webhook_versions_no_delete"
BEFORE DELETE ON "internal"."provider_webhook_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
ALTER TABLE "internal"."provider_webhook_subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_webhook_subscriptions" FORCE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_webhook_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_webhook_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "provider_webhook_subscriptions_platform_read"
ON "internal"."provider_webhook_subscriptions" FOR SELECT
USING (
  "internal"."current_user_has_permission"('platform.integrations.read')
);
CREATE POLICY "provider_webhook_subscriptions_platform_write"
ON "internal"."provider_webhook_subscriptions" FOR ALL
USING (
  "internal"."current_user_has_permission"('platform.integrations.manage')
)
WITH CHECK (
  "internal"."current_user_has_permission"('platform.integrations.manage')
);
CREATE POLICY "provider_webhook_versions_platform_read"
ON "internal"."provider_webhook_versions" FOR SELECT
USING (
  "internal"."current_user_has_permission"('platform.integrations.read')
);
CREATE POLICY "provider_webhook_versions_platform_write"
ON "internal"."provider_webhook_versions" FOR ALL
USING (
  "internal"."current_user_has_permission"('platform.integrations.manage')
)
WITH CHECK (
  "internal"."current_user_has_permission"('platform.integrations.manage')
);
