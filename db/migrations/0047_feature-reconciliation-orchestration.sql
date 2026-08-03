CREATE TABLE "internal"."provider_feature_reconciliations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "distributor_organization_id" uuid NOT NULL,
  "mapping_set_id" uuid NOT NULL,
  "connection_id" uuid NOT NULL,
  "configuration_version_id" uuid NOT NULL,
  "configuration_hash" varchar(64) NOT NULL,
  "mapping_revision" integer NOT NULL,
  "mapped_card_ids" jsonb NOT NULL,
  "desired_modules" jsonb NOT NULL,
  "idempotency_key" varchar(200) NOT NULL,
  "input_hash" varchar(64) NOT NULL,
  "status" varchar(24) DEFAULT 'planning' NOT NULL,
  "total_cards" integer NOT NULL,
  "completed_cards" integer DEFAULT 0 NOT NULL,
  "last_error_code" varchar(100),
  "last_error_detail" varchar(500),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by_user_id" uuid NOT NULL,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "provider_feature_reconciliations_idempotency_unique" UNIQUE (
    "distributor_organization_id", "idempotency_key"
  ),
  CONSTRAINT "provider_feature_reconciliations_hash_check" CHECK (
    "configuration_hash" ~ '^[0-9a-f]{64}$'
    AND "input_hash" ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT "provider_feature_reconciliations_status_check" CHECK (
    "status" IN ('planning', 'running', 'partial', 'reconciled', 'failed', 'ambiguous')
  ),
  CONSTRAINT "provider_feature_reconciliations_counts_check" CHECK (
    "total_cards" > 0 AND "completed_cards" >= 0
    AND "completed_cards" <= "total_cards"
  )
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_feature_reconciliation_cards" (
  "reconciliation_id" uuid NOT NULL,
  "distributor_card_external_id" uuid NOT NULL,
  "plan" jsonb NOT NULL,
  "plan_hash" varchar(64) NOT NULL,
  "status" varchar(24) DEFAULT 'pending' NOT NULL,
  "command_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "completed_steps" integer DEFAULT 0 NOT NULL,
  "last_error_code" varchar(100),
  "last_error_detail" varchar(500),
  "safe_evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "provider_feature_reconciliation_cards_pk" PRIMARY KEY (
    "reconciliation_id", "distributor_card_external_id"
  ),
  CONSTRAINT "provider_feature_reconciliation_cards_hash_check" CHECK (
    "plan_hash" ~ '^[0-9a-f]{64}$'
  ),
  CONSTRAINT "provider_feature_reconciliation_cards_status_check" CHECK (
    "status" IN ('pending', 'running', 'reconciled', 'action_required', 'failed')
  ),
  CONSTRAINT "provider_feature_reconciliation_cards_steps_check" CHECK (
    "completed_steps" >= 0
  )
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_feature_reconciliations"
ADD CONSTRAINT "provider_feature_reconciliations_distributor_fk"
FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict;
ALTER TABLE "internal"."provider_feature_reconciliations"
ADD CONSTRAINT "provider_feature_reconciliations_mapping_fk"
FOREIGN KEY ("mapping_set_id") REFERENCES "internal"."mcards_mapping_sets"("id") ON DELETE restrict;
ALTER TABLE "internal"."provider_feature_reconciliations"
ADD CONSTRAINT "provider_feature_reconciliations_connection_fk"
FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict;
ALTER TABLE "internal"."provider_feature_reconciliations"
ADD CONSTRAINT "provider_feature_reconciliations_configuration_fk"
FOREIGN KEY ("configuration_version_id") REFERENCES "app"."configuration_versions"("id") ON DELETE restrict;
ALTER TABLE "internal"."provider_feature_reconciliations"
ADD CONSTRAINT "provider_feature_reconciliations_user_fk"
FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict;
ALTER TABLE "internal"."provider_feature_reconciliation_cards"
ADD CONSTRAINT "provider_feature_reconciliation_cards_parent_fk"
FOREIGN KEY ("reconciliation_id") REFERENCES "internal"."provider_feature_reconciliations"("id") ON DELETE restrict;
--> statement-breakpoint
CREATE INDEX "provider_feature_reconciliations_distributor_idx"
ON "internal"."provider_feature_reconciliations" USING btree (
  "distributor_organization_id", "status", "updated_at"
);
CREATE INDEX "provider_feature_reconciliation_cards_status_idx"
ON "internal"."provider_feature_reconciliation_cards" USING btree (
  "reconciliation_id", "status", "updated_at"
);
--> statement-breakpoint
CREATE FUNCTION "internal"."complete_agency_feature_card_reconciliation"(
  target_distributor_id uuid,
  actor_user_id uuid,
  reconciliation_evidence jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  updated_count integer;
BEGIN
  -- The application authorizes distributor.configuration.publish before calling
  -- this narrowly-scoped completion function. Re-check the bound request
  -- identity and selected organization here without querying RLS-protected
  -- membership tables from SECURITY DEFINER context.
  IF "app"."current_user_id"() IS DISTINCT FROM actor_user_id
     OR "app"."current_organization_id"() IS DISTINCT FROM target_distributor_id
     OR nullif(current_setting('app.access_path', true), '') IS NULL THEN
    RAISE EXCEPTION 'Distributor feature reconciliation is not authorized'
      USING ERRCODE = '42501';
  END IF;

  UPDATE "app"."agency_feature_provider_projections"
     SET "reconciliation_status" = CASE
           WHEN NOT "desired_allowed"
             THEN 'assignment_required'
           ELSE 'reconciled'
         END,
         "expected_operation" = CASE
           WHEN NOT "desired_allowed"
             THEN 'marketer_assignment_reconcile'
           ELSE 'read_only_observation'
         END,
         "last_attempt_at" = current_timestamp,
         "last_evidence" = reconciliation_evidence,
         "safe_error_code" = NULL,
         "safe_error_message" = NULL,
         "updated_at" = current_timestamp,
         "updated_by_user_id" = actor_user_id
   WHERE "distributor_organization_id" = target_distributor_id
     AND "reconciliation_status" IN (
       'card_reconciliation_required', 'cleanup_pending'
     )
     AND "expected_operation" IN (
       'distributor_card_reconcile', 'distributor_card_cleanup'
     );
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;
