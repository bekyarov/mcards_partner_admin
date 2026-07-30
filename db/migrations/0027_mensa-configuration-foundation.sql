CREATE TABLE "app"."configuration_drafts" (
	"root_id" uuid PRIMARY KEY NOT NULL,
	"revision" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"document" jsonb NOT NULL,
	"provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	CONSTRAINT "configuration_drafts_revision_check" CHECK ("app"."configuration_drafts"."revision" > 0 and "app"."configuration_drafts"."schema_version" > 0),
	CONSTRAINT "configuration_drafts_hash_check" CHECK ("app"."configuration_drafts"."content_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "app"."configuration_publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"root_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"publication_number" integer NOT NULL,
	"reason" text,
	"provider_publication_status" varchar(24) DEFAULT 'not_requested' NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_by_user_id" uuid NOT NULL,
	CONSTRAINT "configuration_publications_root_number_unique" UNIQUE("root_id","publication_number"),
	CONSTRAINT "configuration_publications_number_check" CHECK ("app"."configuration_publications"."publication_number" > 0),
	CONSTRAINT "configuration_publications_provider_status_check" CHECK ("app"."configuration_publications"."provider_publication_status" in ('not_requested', 'pending', 'succeeded', 'failed', 'ambiguous'))
);
--> statement-breakpoint
CREATE TABLE "app"."configuration_roots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"kind" varchar(40) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	CONSTRAINT "configuration_roots_distributor_kind_unique" UNIQUE("distributor_organization_id","kind"),
	CONSTRAINT "configuration_roots_kind_check" CHECK ("app"."configuration_roots"."kind" in ('brand', 'card_product', 'app_composition', 'benefit_program', 'currency_display', 'operational_settings'))
);
--> statement-breakpoint
CREATE TABLE "app"."configuration_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"root_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"source_draft_revision" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"document" jsonb NOT NULL,
	"provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" varchar(24) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	CONSTRAINT "configuration_versions_root_version_unique" UNIQUE("root_id","version"),
	CONSTRAINT "configuration_versions_numbers_check" CHECK ("app"."configuration_versions"."version" > 0 and "app"."configuration_versions"."source_draft_revision" > 0 and "app"."configuration_versions"."schema_version" > 0),
	CONSTRAINT "configuration_versions_hash_check" CHECK ("app"."configuration_versions"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "configuration_versions_status_check" CHECK ("app"."configuration_versions"."status" in ('pending_review', 'approved', 'rejected', 'published', 'superseded'))
);
--> statement-breakpoint
CREATE TABLE "app"."moderation_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"configuration_kind" varchar(40) DEFAULT 'all' NOT NULL,
	"mode" varchar(24) NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	CONSTRAINT "moderation_policies_organization_kind_revision_unique" UNIQUE("organization_id","configuration_kind","revision"),
	CONSTRAINT "moderation_policies_kind_check" CHECK ("app"."moderation_policies"."configuration_kind" in ('all', 'brand', 'card_product', 'app_composition', 'benefit_program', 'currency_display', 'operational_settings')),
	CONSTRAINT "moderation_policies_mode_check" CHECK ("app"."moderation_policies"."mode" in ('direct', 'review_required')),
	CONSTRAINT "moderation_policies_validity_check" CHECK ("app"."moderation_policies"."revision" > 0 and ("app"."moderation_policies"."valid_until" is null or "app"."moderation_policies"."valid_until" > "app"."moderation_policies"."valid_from"))
);
--> statement-breakpoint
CREATE TABLE "app"."moderation_submission_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"from_status" varchar(24),
	"to_status" varchar(24) NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"reason" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "moderation_submission_events_from_status_check" CHECK ("app"."moderation_submission_events"."from_status" is null or "app"."moderation_submission_events"."from_status" in ('pending', 'approved', 'rejected', 'superseded')),
	CONSTRAINT "moderation_submission_events_to_status_check" CHECK ("app"."moderation_submission_events"."to_status" in ('pending', 'approved', 'rejected', 'superseded'))
);
--> statement-breakpoint
CREATE TABLE "app"."moderation_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"root_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"policy_id" uuid,
	"policy_mode" varchar(24) NOT NULL,
	"status" varchar(24) NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_by_user_id" uuid NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by_user_id" uuid,
	"decision_reason" text,
	CONSTRAINT "moderation_submissions_version_unique" UNIQUE("version_id"),
	CONSTRAINT "moderation_submissions_policy_mode_check" CHECK ("app"."moderation_submissions"."policy_mode" in ('direct', 'review_required')),
	CONSTRAINT "moderation_submissions_status_check" CHECK ("app"."moderation_submissions"."status" in ('pending', 'approved', 'rejected', 'superseded')),
	CONSTRAINT "moderation_submissions_decision_check" CHECK (("app"."moderation_submissions"."status" in ('approved', 'rejected')) = ("app"."moderation_submissions"."decided_at" is not null and "app"."moderation_submissions"."decided_by_user_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."published_configuration_projections" (
	"root_id" uuid PRIMARY KEY NOT NULL,
	"publication_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	CONSTRAINT "published_configuration_publication_unique" UNIQUE("publication_id")
);
--> statement-breakpoint
ALTER TABLE "app"."effective_entitlements" ADD COLUMN "effective_constraints" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ADD COLUMN "effect" varchar(16) DEFAULT 'allow' NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ADD COLUMN "priority" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."configuration_drafts" ADD CONSTRAINT "configuration_drafts_root_id_configuration_roots_id_fk" FOREIGN KEY ("root_id") REFERENCES "app"."configuration_roots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_drafts" ADD CONSTRAINT "configuration_drafts_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_drafts" ADD CONSTRAINT "configuration_drafts_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_publications" ADD CONSTRAINT "configuration_publications_root_id_configuration_roots_id_fk" FOREIGN KEY ("root_id") REFERENCES "app"."configuration_roots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_publications" ADD CONSTRAINT "configuration_publications_version_id_configuration_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "app"."configuration_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_publications" ADD CONSTRAINT "configuration_publications_published_by_user_id_users_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_roots" ADD CONSTRAINT "configuration_roots_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_roots" ADD CONSTRAINT "configuration_roots_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_versions" ADD CONSTRAINT "configuration_versions_root_id_configuration_roots_id_fk" FOREIGN KEY ("root_id") REFERENCES "app"."configuration_roots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."configuration_versions" ADD CONSTRAINT "configuration_versions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderation_policies" ADD CONSTRAINT "moderation_policies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderation_policies" ADD CONSTRAINT "moderation_policies_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderation_submission_events" ADD CONSTRAINT "moderation_submission_events_submission_id_moderation_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "app"."moderation_submissions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderation_submission_events" ADD CONSTRAINT "moderation_submission_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderation_submissions" ADD CONSTRAINT "moderation_submissions_root_id_configuration_roots_id_fk" FOREIGN KEY ("root_id") REFERENCES "app"."configuration_roots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderation_submissions" ADD CONSTRAINT "moderation_submissions_version_id_configuration_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "app"."configuration_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderation_submissions" ADD CONSTRAINT "moderation_submissions_policy_id_moderation_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "app"."moderation_policies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderation_submissions" ADD CONSTRAINT "moderation_submissions_submitted_by_user_id_users_id_fk" FOREIGN KEY ("submitted_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."moderation_submissions" ADD CONSTRAINT "moderation_submissions_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."published_configuration_projections" ADD CONSTRAINT "published_configuration_projections_root_id_configuration_roots_id_fk" FOREIGN KEY ("root_id") REFERENCES "app"."configuration_roots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."published_configuration_projections" ADD CONSTRAINT "published_configuration_projections_publication_id_configuration_publications_id_fk" FOREIGN KEY ("publication_id") REFERENCES "app"."configuration_publications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."published_configuration_projections" ADD CONSTRAINT "published_configuration_projections_version_id_configuration_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "app"."configuration_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "configuration_publications_root_time_idx" ON "app"."configuration_publications" USING btree ("root_id","published_at");--> statement-breakpoint
CREATE INDEX "configuration_roots_distributor_idx" ON "app"."configuration_roots" USING btree ("distributor_organization_id","kind");--> statement-breakpoint
CREATE INDEX "configuration_versions_root_status_idx" ON "app"."configuration_versions" USING btree ("root_id","status","version");--> statement-breakpoint
CREATE INDEX "moderation_policies_resolution_idx" ON "app"."moderation_policies" USING btree ("organization_id","configuration_kind","valid_from","valid_until");--> statement-breakpoint
CREATE INDEX "moderation_submission_events_submission_idx" ON "app"."moderation_submission_events" USING btree ("submission_id","occurred_at");--> statement-breakpoint
CREATE INDEX "moderation_submissions_root_status_idx" ON "app"."moderation_submissions" USING btree ("root_id","status","submitted_at");--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ADD CONSTRAINT "entitlement_grants_effect_check" CHECK ("app"."entitlement_grants"."effect" in ('allow', 'deny'));--> statement-breakpoint
ALTER TABLE "app"."entitlement_grants" ADD CONSTRAINT "entitlement_grants_priority_check" CHECK ("app"."entitlement_grants"."priority" between -100000 and 100000);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "app"."enforce_entitlement_grant_terms_immutable"()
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
    OR OLD."effect" IS DISTINCT FROM NEW."effect"
    OR OLD."priority" IS DISTINCT FROM NEW."priority"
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
CREATE FUNCTION "app"."enforce_configuration_version_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."root_id" IS DISTINCT FROM NEW."root_id"
    OR OLD."version" IS DISTINCT FROM NEW."version"
    OR OLD."source_draft_revision" IS DISTINCT FROM NEW."source_draft_revision"
    OR OLD."schema_version" IS DISTINCT FROM NEW."schema_version"
    OR OLD."content_hash" IS DISTINCT FROM NEW."content_hash"
    OR OLD."document" IS DISTINCT FROM NEW."document"
    OR OLD."provenance" IS DISTINCT FROM NEW."provenance"
    OR OLD."created_at" IS DISTINCT FROM NEW."created_at"
    OR OLD."created_by_user_id" IS DISTINCT FROM NEW."created_by_user_id" THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'configuration version content is immutable';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "configuration_versions_content_immutable"
BEFORE UPDATE ON "app"."configuration_versions"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_configuration_version_immutable"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_moderation_submission_identity_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."root_id" IS DISTINCT FROM NEW."root_id"
    OR OLD."version_id" IS DISTINCT FROM NEW."version_id"
    OR OLD."policy_id" IS DISTINCT FROM NEW."policy_id"
    OR OLD."policy_mode" IS DISTINCT FROM NEW."policy_mode"
    OR OLD."submitted_at" IS DISTINCT FROM NEW."submitted_at"
    OR OLD."submitted_by_user_id" IS DISTINCT FROM NEW."submitted_by_user_id" THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'moderation submission identity is immutable';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "moderation_submissions_identity_immutable"
BEFORE UPDATE ON "app"."moderation_submissions"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_moderation_submission_identity_immutable"();
--> statement-breakpoint
CREATE TRIGGER "configuration_roots_append_only"
BEFORE UPDATE OR DELETE ON "app"."configuration_roots"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "configuration_versions_no_delete"
BEFORE DELETE ON "app"."configuration_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "configuration_publications_append_only"
BEFORE UPDATE OR DELETE ON "app"."configuration_publications"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "moderation_policies_append_only"
BEFORE UPDATE OR DELETE ON "app"."moderation_policies"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "moderation_submission_events_append_only"
BEFORE UPDATE OR DELETE ON "app"."moderation_submission_events"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
ALTER TABLE "app"."configuration_roots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."configuration_roots" FORCE ROW LEVEL SECURITY;
CREATE POLICY "configuration_roots_context"
ON "app"."configuration_roots" FOR ALL
USING (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
--> statement-breakpoint
ALTER TABLE "app"."configuration_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."configuration_drafts" FORCE ROW LEVEL SECURITY;
CREATE POLICY "configuration_drafts_context"
ON "app"."configuration_drafts" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "configuration_drafts"."root_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "configuration_drafts"."root_id"
));
--> statement-breakpoint
ALTER TABLE "app"."configuration_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."configuration_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "configuration_versions_context"
ON "app"."configuration_versions" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "configuration_versions"."root_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "configuration_versions"."root_id"
));
--> statement-breakpoint
ALTER TABLE "app"."moderation_policies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."moderation_policies" FORCE ROW LEVEL SECURITY;
CREATE POLICY "moderation_policies_read_context"
ON "app"."moderation_policies" FOR SELECT
USING (
  "organization_id" = "app"."current_organization_id"()
  OR EXISTS (
    SELECT 1 FROM "app"."organization_relationships" governance
    WHERE governance."parent_organization_id" = "moderation_policies"."organization_id"
      AND governance."child_organization_id" = "app"."current_organization_id"()
      AND governance."type" = 'governs'
      AND governance."status" = 'active'
      AND governance."valid_from" <= current_timestamp
      AND (governance."valid_until" IS NULL OR governance."valid_until" > current_timestamp)
  )
  OR "internal"."current_user_has_permission"('platform.organizations.read')
);
CREATE POLICY "moderation_policies_write_context"
ON "app"."moderation_policies" FOR INSERT
WITH CHECK (
  "organization_id" = "app"."current_organization_id"()
);
--> statement-breakpoint
ALTER TABLE "app"."moderation_submissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."moderation_submissions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "moderation_submissions_context"
ON "app"."moderation_submissions" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "moderation_submissions"."root_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "moderation_submissions"."root_id"
));
--> statement-breakpoint
ALTER TABLE "app"."moderation_submission_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."moderation_submission_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "moderation_submission_events_context"
ON "app"."moderation_submission_events" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."moderation_submissions" submission
  WHERE submission."id" = "moderation_submission_events"."submission_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."moderation_submissions" submission
  WHERE submission."id" = "moderation_submission_events"."submission_id"
));
--> statement-breakpoint
ALTER TABLE "app"."configuration_publications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."configuration_publications" FORCE ROW LEVEL SECURITY;
CREATE POLICY "configuration_publications_context"
ON "app"."configuration_publications" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "configuration_publications"."root_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "configuration_publications"."root_id"
));
--> statement-breakpoint
ALTER TABLE "app"."published_configuration_projections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."published_configuration_projections" FORCE ROW LEVEL SECURITY;
CREATE POLICY "published_configuration_projections_context"
ON "app"."published_configuration_projections" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "published_configuration_projections"."root_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."configuration_roots" root
  WHERE root."id" = "published_configuration_projections"."root_id"
));
