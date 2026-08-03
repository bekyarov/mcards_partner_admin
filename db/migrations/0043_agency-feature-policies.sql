CREATE TABLE "app"."agency_feature_policies" (
  "partner_organization_id" uuid NOT NULL,
  "distributor_organization_id" uuid NOT NULL,
  "feature_key" varchar(120) NOT NULL,
  "allowed" boolean NOT NULL,
  "revision" integer NOT NULL,
  "content_hash" varchar(64) NOT NULL,
  "source" varchar(32) NOT NULL,
  "effective_grant_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "transfer_behavior" varchar(32) NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by_user_id" uuid NOT NULL,
  CONSTRAINT "agency_feature_policies_pk" PRIMARY KEY (
    "partner_organization_id",
    "distributor_organization_id",
    "feature_key"
  ),
  CONSTRAINT "agency_feature_policies_organization_check" CHECK (
    "partner_organization_id" <> "distributor_organization_id"
  ),
  CONSTRAINT "agency_feature_policies_revision_check" CHECK (
    "revision" > 0
  ),
  CONSTRAINT "agency_feature_policies_hash_check" CHECK (
    "content_hash" ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT "agency_feature_policies_source_check" CHECK (
    "source" IN ('provisioning', 'agency_management', 'governance_transfer')
  ),
  CONSTRAINT "agency_feature_policies_transfer_behavior_check" CHECK (
    "transfer_behavior" IN (
      'retain',
      'revoke',
      'inherit_from_target',
      'requires_review'
    )
  )
);
--> statement-breakpoint
CREATE TABLE "app"."agency_feature_policy_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "partner_organization_id" uuid NOT NULL,
  "distributor_organization_id" uuid NOT NULL,
  "feature_key" varchar(120) NOT NULL,
  "revision" integer NOT NULL,
  "allowed" boolean NOT NULL,
  "content_hash" varchar(64) NOT NULL,
  "source" varchar(32) NOT NULL,
  "effective_grant_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "transfer_behavior" varchar(32) NOT NULL,
  "reason" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by_user_id" uuid NOT NULL,
  CONSTRAINT "agency_feature_policy_versions_revision_unique" UNIQUE (
    "partner_organization_id",
    "distributor_organization_id",
    "feature_key",
    "revision"
  ),
  CONSTRAINT "agency_feature_policy_versions_organization_check" CHECK (
    "partner_organization_id" <> "distributor_organization_id"
  ),
  CONSTRAINT "agency_feature_policy_versions_revision_check" CHECK (
    "revision" > 0
  ),
  CONSTRAINT "agency_feature_policy_versions_hash_check" CHECK (
    "content_hash" ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT "agency_feature_policy_versions_source_check" CHECK (
    "source" IN ('provisioning', 'agency_management', 'governance_transfer')
  ),
  CONSTRAINT "agency_feature_policy_versions_transfer_behavior_check" CHECK (
    "transfer_behavior" IN (
      'retain',
      'revoke',
      'inherit_from_target',
      'requires_review'
    )
  ),
  CONSTRAINT "agency_feature_policy_versions_reason_check" CHECK (
    length("reason") BETWEEN 3 AND 2000
  )
);
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policies"
ADD CONSTRAINT "agency_feature_policies_partner_organization_id_organizations_id_fk"
FOREIGN KEY ("partner_organization_id") REFERENCES "app"."organizations"("id")
ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policies"
ADD CONSTRAINT "agency_feature_policies_distributor_organization_id_organizations_id_fk"
FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id")
ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policies"
ADD CONSTRAINT "agency_feature_policies_feature_key_feature_catalog_key_fk"
FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key")
ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policies"
ADD CONSTRAINT "agency_feature_policies_updated_by_user_id_users_id_fk"
FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id")
ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policy_versions"
ADD CONSTRAINT "agency_feature_policy_versions_partner_organization_id_organizations_id_fk"
FOREIGN KEY ("partner_organization_id") REFERENCES "app"."organizations"("id")
ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policy_versions"
ADD CONSTRAINT "agency_feature_policy_versions_distributor_organization_id_organizations_id_fk"
FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id")
ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policy_versions"
ADD CONSTRAINT "agency_feature_policy_versions_feature_key_feature_catalog_key_fk"
FOREIGN KEY ("feature_key") REFERENCES "app"."feature_catalog"("key")
ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policy_versions"
ADD CONSTRAINT "agency_feature_policy_versions_created_by_user_id_users_id_fk"
FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id")
ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "agency_feature_policies_distributor_idx"
ON "app"."agency_feature_policies" USING btree (
  "distributor_organization_id",
  "allowed",
  "feature_key"
);
--> statement-breakpoint
CREATE INDEX "agency_feature_policy_versions_history_idx"
ON "app"."agency_feature_policy_versions" USING btree (
  "distributor_organization_id",
  "feature_key",
  "revision"
);
--> statement-breakpoint
CREATE TRIGGER "agency_feature_policy_versions_no_update"
BEFORE UPDATE ON "app"."agency_feature_policy_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "agency_feature_policy_versions_no_delete"
BEFORE DELETE ON "app"."agency_feature_policy_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."agency_feature_policies" FORCE ROW LEVEL SECURITY;
CREATE POLICY "agency_feature_policies_select_context"
ON "app"."agency_feature_policies" FOR SELECT
USING (
  "internal"."current_user_can_access_distributor"(
    "distributor_organization_id"
  )
  AND (
    "internal"."current_user_has_permission"('partner.distributors.read')
    OR "internal"."current_user_has_permission"('distributor.configuration.read')
  )
);
CREATE POLICY "agency_feature_policies_partner_write"
ON "app"."agency_feature_policies" FOR ALL
USING (
  "partner_organization_id" = "app"."current_organization_id"()
  AND "internal"."current_user_has_permission"('partner.distributors.update')
  AND "internal"."current_user_can_access_distributor"(
    "distributor_organization_id"
  )
)
WITH CHECK (
  "partner_organization_id" = "app"."current_organization_id"()
  AND "internal"."current_user_has_permission"('partner.distributors.update')
  AND "internal"."current_user_can_access_distributor"(
    "distributor_organization_id"
  )
);
--> statement-breakpoint
ALTER TABLE "app"."agency_feature_policy_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."agency_feature_policy_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "agency_feature_policy_versions_select_context"
ON "app"."agency_feature_policy_versions" FOR SELECT
USING (
  "internal"."current_user_can_access_distributor"(
    "distributor_organization_id"
  )
  AND (
    "internal"."current_user_has_permission"('partner.distributors.read')
    OR "internal"."current_user_has_permission"('distributor.configuration.read')
  )
);
CREATE POLICY "agency_feature_policy_versions_partner_insert"
ON "app"."agency_feature_policy_versions" FOR INSERT
WITH CHECK (
  "partner_organization_id" = "app"."current_organization_id"()
  AND "internal"."current_user_has_permission"('partner.distributors.update')
  AND "internal"."current_user_can_access_distributor"(
    "distributor_organization_id"
  )
);
