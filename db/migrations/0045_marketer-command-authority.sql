ALTER TABLE "internal"."provider_command_intents"
ADD COLUMN "provider_gated_intent_id" uuid;
--> statement-breakpoint
ALTER TABLE "internal"."provider_command_intents"
ADD CONSTRAINT "provider_command_intents_provider_gated_intent_id_provider_gated_intents_id_fk"
FOREIGN KEY ("provider_gated_intent_id")
REFERENCES "internal"."provider_gated_intents"("id")
ON DELETE restrict ON UPDATE no action;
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
    AND "provider_gated_intent_id" IS NULL
  )
  OR (
    "command_kind" LIKE 'admin_feature_%'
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
CREATE INDEX "provider_command_intents_gated_intent_idx"
ON "internal"."provider_command_intents" USING btree (
  "provider_gated_intent_id",
  "status",
  "created_at"
);
