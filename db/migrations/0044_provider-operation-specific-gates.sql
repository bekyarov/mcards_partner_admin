ALTER TABLE "internal"."provider_command_intents"
DROP CONSTRAINT "provider_command_intents_kind_check";
--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents"
ADD CONSTRAINT "provider_command_intents_kind_check" CHECK (
  "command_kind" IN (
    'distributor_styling',
    'distributor_feature_add',
    'distributor_feature_update',
    'distributor_feature_remove',
    'distributor_feature_order',
    'distributor_asset_publish',
    'admin_feature_update',
    'admin_feature_asset_publish',
    'admin_feature_asset_remove',
    'admin_feature_distribution_update',
    'admin_feature_syndication_update',
    'admin_feature_syndication_remove',
    'marketer_assignment_create',
    'marketer_assignment_update',
    'marketer_assignment_remove',
    'marketer_syndication_settings_update',
    'cardholder_profile_update',
    'card_status_update',
    'webhook_create',
    'webhook_update',
    'webhook_delete'
  )
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents"
DROP CONSTRAINT "provider_command_intents_authority_shape_check";
--> statement-breakpoint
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
  )
  OR (
    "command_kind" LIKE 'admin_feature_%'
    AND "scope_type" = 'platform'
    AND "provider_feature_version_id" IS NOT NULL
    AND "provider_webhook_version_id" IS NULL
  )
  OR (
    "command_kind" LIKE 'marketer_%'
    AND "scope_type" = 'platform'
    AND "provider_feature_version_id" IS NULL
    AND "provider_webhook_version_id" IS NULL
  )
  OR (
    "command_kind" LIKE 'webhook_%'
    AND "scope_type" = 'platform'
    AND "provider_feature_version_id" IS NULL
    AND "provider_webhook_version_id" IS NOT NULL
  )
);
