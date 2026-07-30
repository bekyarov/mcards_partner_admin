CREATE TABLE "internal"."provider_gated_intents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"intent_kind" varchar(40) NOT NULL,
	"partner_organization_id" uuid,
	"distributor_organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"mapping_set_id" uuid NOT NULL,
	"agency_marketer_mapping_id" uuid,
	"aggregate_external_id" uuid NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"document" jsonb NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"status" varchar(24) DEFAULT 'blocked' NOT NULL,
	"gate_code" varchar(24) NOT NULL,
	"safe_preflight" jsonb NOT NULL,
	"request_note" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by_user_id" uuid,
	"review_note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_gated_intents_content_unique" UNIQUE("intent_kind","distributor_organization_id","aggregate_external_id","content_hash"),
	CONSTRAINT "provider_gated_intents_kind_check" CHECK ("internal"."provider_gated_intents"."intent_kind" in ('marketer_assignment', 'currency_restrictions', 'round_up')),
	CONSTRAINT "provider_gated_intents_status_check" CHECK ("internal"."provider_gated_intents"."status" in ('requested', 'approved', 'rejected', 'blocked', 'superseded')),
	CONSTRAINT "provider_gated_intents_hash_check" CHECK ("internal"."provider_gated_intents"."content_hash" ~ '^[0-9a-f]{64}$' and "internal"."provider_gated_intents"."schema_version" = 1),
	CONSTRAINT "provider_gated_intents_scope_check" CHECK (("internal"."provider_gated_intents"."intent_kind" = 'marketer_assignment' and "internal"."provider_gated_intents"."partner_organization_id" is not null and "internal"."provider_gated_intents"."agency_marketer_mapping_id" is not null) or ("internal"."provider_gated_intents"."intent_kind" <> 'marketer_assignment' and "internal"."provider_gated_intents"."partner_organization_id" is null and "internal"."provider_gated_intents"."agency_marketer_mapping_id" is null)),
	CONSTRAINT "provider_gated_intents_review_check" CHECK (("internal"."provider_gated_intents"."status" in ('approved', 'rejected')) = ("internal"."provider_gated_intents"."reviewed_at" is not null and "internal"."provider_gated_intents"."reviewed_by_user_id" is not null and "internal"."provider_gated_intents"."review_note" is not null))
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_gated_intents" ADD CONSTRAINT "provider_gated_intents_partner_organization_id_organizations_id_fk" FOREIGN KEY ("partner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_gated_intents" ADD CONSTRAINT "provider_gated_intents_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_gated_intents" ADD CONSTRAINT "provider_gated_intents_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_gated_intents" ADD CONSTRAINT "provider_gated_intents_mapping_set_id_mcards_mapping_sets_id_fk" FOREIGN KEY ("mapping_set_id") REFERENCES "internal"."mcards_mapping_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_gated_intents" ADD CONSTRAINT "provider_gated_intents_agency_marketer_mapping_id_agency_marketer_mappings_id_fk" FOREIGN KEY ("agency_marketer_mapping_id") REFERENCES "internal"."agency_marketer_mappings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_gated_intents" ADD CONSTRAINT "provider_gated_intents_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_gated_intents" ADD CONSTRAINT "provider_gated_intents_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_gated_intents_distributor_idx" ON "internal"."provider_gated_intents" USING btree ("distributor_organization_id","intent_kind","requested_at");--> statement-breakpoint
CREATE INDEX "provider_gated_intents_platform_idx" ON "internal"."provider_gated_intents" USING btree ("connection_id","status","requested_at");
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_provider_gated_intent_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."intent_kind" IS DISTINCT FROM NEW."intent_kind"
    OR OLD."partner_organization_id" IS DISTINCT FROM NEW."partner_organization_id"
    OR OLD."distributor_organization_id" IS DISTINCT FROM NEW."distributor_organization_id"
    OR OLD."connection_id" IS DISTINCT FROM NEW."connection_id"
    OR OLD."mapping_set_id" IS DISTINCT FROM NEW."mapping_set_id"
    OR OLD."agency_marketer_mapping_id" IS DISTINCT FROM NEW."agency_marketer_mapping_id"
    OR OLD."aggregate_external_id" IS DISTINCT FROM NEW."aggregate_external_id"
    OR OLD."schema_version" IS DISTINCT FROM NEW."schema_version"
    OR OLD."document" IS DISTINCT FROM NEW."document"
    OR OLD."content_hash" IS DISTINCT FROM NEW."content_hash"
    OR OLD."gate_code" IS DISTINCT FROM NEW."gate_code"
    OR OLD."safe_preflight" IS DISTINCT FROM NEW."safe_preflight"
    OR OLD."request_note" IS DISTINCT FROM NEW."request_note"
    OR OLD."requested_at" IS DISTINCT FROM NEW."requested_at"
    OR OLD."requested_by_user_id" IS DISTINCT FROM NEW."requested_by_user_id" THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'provider gated intent authority is immutable';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "provider_gated_intents_immutable"
BEFORE UPDATE ON "internal"."provider_gated_intents"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_provider_gated_intent_immutable"();
CREATE TRIGGER "provider_gated_intents_no_delete"
BEFORE DELETE ON "internal"."provider_gated_intents"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
ALTER TABLE "internal"."provider_gated_intents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "internal"."provider_gated_intents" FORCE ROW LEVEL SECURITY;
CREATE POLICY "provider_gated_intents_scoped_read"
ON "internal"."provider_gated_intents" FOR SELECT
USING (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
  OR "internal"."current_user_has_permission"('platform.integrations.read')
);
CREATE POLICY "provider_gated_intents_scoped_write"
ON "internal"."provider_gated_intents" FOR ALL
USING (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
  OR "internal"."current_user_has_permission"('platform.integrations.manage')
)
WITH CHECK (
  "internal"."current_user_can_access_distributor"("distributor_organization_id")
  OR "internal"."current_user_has_permission"('platform.integrations.manage')
);
