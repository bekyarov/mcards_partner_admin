CREATE TABLE "app"."agency_feature_provider_projections" (
  "partner_organization_id" uuid NOT NULL,
  "distributor_organization_id" uuid NOT NULL,
  "feature_key" varchar(120) NOT NULL,
  "desired_allowed" boolean NOT NULL,
  "desired_revision" integer NOT NULL,
  "desired_content_hash" varchar(64) NOT NULL,
  "source" varchar(32) NOT NULL,
  "effective_grant_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "transfer_behavior" varchar(32) NOT NULL,
  "expected_operation" varchar(48) NOT NULL,
  "reconciliation_status" varchar(40) NOT NULL,
  "connection_id" uuid,
  "agency_marketer_mapping_id" uuid,
  "mapping_set_id" uuid,
  "provider_feature_id" uuid,
  "provider_syndication_id" uuid,
  "provider_distributor_id" uuid,
  "provider_assignment_id" uuid,
  "last_attempt_at" timestamp with time zone,
  "last_evidence" jsonb,
  "safe_error_code" varchar(100),
  "safe_error_message" varchar(500),
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by_user_id" uuid NOT NULL,
  CONSTRAINT "agency_feature_provider_projections_pk" PRIMARY KEY (
    "partner_organization_id", "distributor_organization_id", "feature_key"
  ),
  CONSTRAINT "agency_feature_provider_projections_revision_check" CHECK ("desired_revision" > 0),
  CONSTRAINT "agency_feature_provider_projections_hash_check" CHECK ("desired_content_hash" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "agency_feature_provider_projections_operation_check" CHECK (
    "expected_operation" IN (
      'read_only_observation', 'admin_syndication_reconcile',
      'marketer_assignment_reconcile', 'distributor_card_reconcile',
      'distributor_card_cleanup'
    )
  ),
  CONSTRAINT "agency_feature_provider_projections_status_check" CHECK (
    "reconciliation_status" IN (
      'mapping_required', 'admin_required', 'assignment_required',
      'card_reconciliation_required', 'cleanup_pending', 'reconciled',
      'divergent', 'blocked'
    )
  )
);
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_provider_projections"
ADD CONSTRAINT "agency_feature_provider_projections_partner_fk"
FOREIGN KEY ("partner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict;
ALTER TABLE "app"."agency_feature_provider_projections"
ADD CONSTRAINT "agency_feature_provider_projections_distributor_fk"
FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict;
ALTER TABLE "app"."agency_feature_provider_projections"
ADD CONSTRAINT "agency_feature_provider_projections_feature_fk"
FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key") ON DELETE restrict;
ALTER TABLE "app"."agency_feature_provider_projections"
ADD CONSTRAINT "agency_feature_provider_projections_user_fk"
FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict;
--> statement-breakpoint
CREATE INDEX "agency_feature_provider_projections_status_idx"
ON "app"."agency_feature_provider_projections" USING btree (
  "reconciliation_status", "expected_operation", "updated_at"
);
CREATE INDEX "agency_feature_provider_projections_distributor_idx"
ON "app"."agency_feature_provider_projections" USING btree (
  "distributor_organization_id", "feature_key"
);
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_provider_projections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."agency_feature_provider_projections" FORCE ROW LEVEL SECURITY;
CREATE POLICY "agency_feature_provider_projections_select_context"
ON "app"."agency_feature_provider_projections" FOR SELECT
USING (
  (
    "internal"."current_user_can_access_distributor"("distributor_organization_id")
    AND (
      "internal"."current_user_has_permission"('partner.distributors.read')
      OR "internal"."current_user_has_permission"('distributor.configuration.read')
    )
  )
  OR "app"."has_current_platform_permission"('platform.integrations.read')
);
CREATE POLICY "agency_feature_provider_projections_partner_write"
ON "app"."agency_feature_provider_projections" FOR ALL
USING (
  "partner_organization_id" = "app"."current_organization_id"()
  AND "internal"."current_user_has_permission"('partner.distributors.update')
  AND "internal"."current_user_can_access_distributor"("distributor_organization_id")
)
WITH CHECK (
  "partner_organization_id" = "app"."current_organization_id"()
  AND "internal"."current_user_has_permission"('partner.distributors.update')
  AND "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
CREATE POLICY "agency_feature_provider_projections_platform_write"
ON "app"."agency_feature_provider_projections" FOR ALL
USING ("app"."has_current_platform_permission"('platform.integrations.manage'))
WITH CHECK ("app"."has_current_platform_permission"('platform.integrations.manage'));
