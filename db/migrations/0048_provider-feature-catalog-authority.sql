CREATE TABLE "internal"."provider_feature_catalog_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "connection_id" uuid NOT NULL,
  "provider_feature_external_id" uuid NOT NULL,
  "local_feature_key" varchar(120) NOT NULL,
  "display_title" varchar(160) NOT NULL,
  "display_subtitle" varchar(240),
  "display_description" text,
  "category" varchar(160),
  "provider_type" varchar(100),
  "provider_subtype" varchar(100),
  "provider_status" varchar(100),
  "unrestricted" boolean DEFAULT false NOT NULL,
  "sort_order" integer,
  "metadata" jsonb NOT NULL,
  "metadata_hash" varchar(64) NOT NULL,
  "present" boolean DEFAULT true NOT NULL,
  "last_sync_id" uuid NOT NULL,
  "last_observed_at" timestamp with time zone NOT NULL,
  "unavailable_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by_user_id" uuid NOT NULL,
  CONSTRAINT "provider_feature_catalog_items_provider_unique"
    UNIQUE ("connection_id", "provider_feature_external_id"),
  CONSTRAINT "provider_feature_catalog_items_local_unique"
    UNIQUE ("connection_id", "local_feature_key"),
  CONSTRAINT "provider_feature_catalog_items_hash_check"
    CHECK ("metadata_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_catalog_items"
ADD CONSTRAINT "provider_feature_catalog_items_connection_fk"
FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id")
ON DELETE restrict;
ALTER TABLE "internal"."provider_feature_catalog_items"
ADD CONSTRAINT "provider_feature_catalog_items_local_feature_fk"
FOREIGN KEY ("local_feature_key") REFERENCES "app"."feature_catalog"("key")
ON DELETE restrict;
ALTER TABLE "internal"."provider_feature_catalog_items"
ADD CONSTRAINT "provider_feature_catalog_items_updated_by_user_fk"
FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id")
ON DELETE restrict;
--> statement-breakpoint
CREATE INDEX "provider_feature_catalog_items_browse_idx"
ON "internal"."provider_feature_catalog_items" USING btree (
  "connection_id", "present", "category", "display_title"
);
CREATE INDEX "provider_feature_catalog_items_sync_idx"
ON "internal"."provider_feature_catalog_items" USING btree (
  "connection_id", "last_sync_id"
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_catalog_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_feature_catalog_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "provider_feature_catalog_items_platform_read"
ON "internal"."provider_feature_catalog_items" FOR SELECT
USING ("internal"."current_user_has_permission"('platform.integrations.read'));
CREATE POLICY "provider_feature_catalog_items_platform_write"
ON "internal"."provider_feature_catalog_items" FOR ALL
USING ("internal"."current_user_has_permission"('platform.integrations.manage'))
WITH CHECK ("internal"."current_user_has_permission"('platform.integrations.manage'));
--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents"
DROP CONSTRAINT "provider_command_intents_kind_check";
ALTER TABLE "internal"."provider_command_intents"
ADD CONSTRAINT "provider_command_intents_kind_check" CHECK (
  "command_kind" IN (
    'distributor_styling', 'distributor_feature_add',
    'distributor_feature_update', 'distributor_feature_remove',
    'distributor_feature_order', 'distributor_asset_publish',
    'admin_feature_create', 'admin_feature_update',
    'admin_feature_asset_publish', 'admin_feature_asset_remove',
    'admin_feature_distribution_update', 'admin_feature_syndication_update',
    'admin_feature_syndication_remove', 'marketer_assignment_create',
    'marketer_assignment_update', 'marketer_assignment_remove',
    'marketer_syndication_settings_update', 'cardholder_profile_update',
    'card_status_update', 'webhook_create', 'webhook_update', 'webhook_delete'
  )
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents"
DROP CONSTRAINT "provider_command_intents_authority_shape_check";
ALTER TABLE "internal"."provider_command_intents"
ADD CONSTRAINT "provider_command_intents_authority_shape_check" CHECK (
  (
    (
      "command_kind" LIKE 'distributor_%'
      OR "command_kind" IN ('cardholder_profile_update', 'card_status_update')
    )
    AND "scope_type" = 'distributor'
    AND "provider_feature_version_id" IS NULL
    AND "provider_webhook_version_id" IS NULL
    AND "provider_gated_intent_id" IS NULL
  )
  OR (
    "command_kind" = 'admin_feature_create'
    AND "scope_type" = 'platform'
    AND "provider_feature_version_id" IS NULL
    AND "provider_webhook_version_id" IS NULL
    AND "provider_gated_intent_id" IS NULL
  )
  OR (
    "command_kind" LIKE 'admin_feature_%'
    AND "command_kind" <> 'admin_feature_create'
    AND "scope_type" = 'platform'
    AND "provider_feature_version_id" IS NOT NULL
    AND "provider_webhook_version_id" IS NULL
    AND "provider_gated_intent_id" IS NULL
  )
  OR (
    "command_kind" LIKE 'marketer_%'
    AND "scope_type" = 'platform'
    AND "provider_feature_version_id" IS NULL
    AND "provider_webhook_version_id" IS NULL
    AND "provider_gated_intent_id" IS NOT NULL
  )
  OR (
    "command_kind" LIKE 'webhook_%'
    AND "scope_type" = 'platform'
    AND "provider_feature_version_id" IS NULL
    AND "provider_webhook_version_id" IS NOT NULL
    AND "provider_gated_intent_id" IS NULL
  )
);
--> statement-breakpoint
UPDATE "app"."feature_catalog"
SET "availability" = 'retired', "updated_at" = now()
WHERE "key" IN (
  'app.home', 'app.giving', 'app.rewards', 'app.partners', 'app.discounts',
  'app.updates', 'app.wallet', 'app.qr_checkout', 'app.boosts'
);
