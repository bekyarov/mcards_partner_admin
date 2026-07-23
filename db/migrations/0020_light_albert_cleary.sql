CREATE TABLE "internal"."provider_work_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"resource_type" varchar(40) NOT NULL,
	"status" varchar(24) DEFAULT 'requested' NOT NULL,
	"requested_label" varchar(160) NOT NULL,
	"safe_instructions" text,
	"provider_external_id" uuid,
	"evidence_reference" varchar(500),
	"completed_at" timestamp with time zone,
	"completed_by_user_id" uuid,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "provider_work_items_resource_type_check" CHECK ("internal"."provider_work_items"."resource_type" in ('distributor', 'distributor_card', 'currency')),
	CONSTRAINT "provider_work_items_status_check" CHECK ("internal"."provider_work_items"."status" in ('requested', 'in_progress', 'blocked', 'completed', 'cancelled')),
	CONSTRAINT "provider_work_items_completed_check" CHECK (("internal"."provider_work_items"."status" = 'completed') = ("internal"."provider_work_items"."completed_at" is not null and "internal"."provider_work_items"."completed_by_user_id" is not null and "internal"."provider_work_items"."provider_external_id" is not null and "internal"."provider_work_items"."evidence_reference" is not null)),
	CONSTRAINT "provider_work_items_cancelled_check" CHECK (("internal"."provider_work_items"."status" = 'cancelled') = ("internal"."provider_work_items"."cancelled_at" is not null and "internal"."provider_work_items"."cancelled_by_user_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "internal"."external_mappings" DROP CONSTRAINT "external_mappings_resource_type_check";--> statement-breakpoint
ALTER TABLE "internal"."external_connections" ADD COLUMN "credential_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "internal"."external_connections" ADD COLUMN "credential_rotated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "internal"."external_connections" ADD COLUMN "credential_rotated_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "internal"."external_connections" ADD COLUMN "last_health_success_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD COLUMN "last_validation_attempt_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD COLUMN "last_validation_success_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD COLUMN "validation_error_category" varchar(40);--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD COLUMN "operator_guidance" text;--> statement-breakpoint
ALTER TABLE "internal"."mapping_validation_runs" ADD COLUMN "error_category" varchar(40);--> statement-breakpoint
ALTER TABLE "internal"."mapping_validation_runs" ADD COLUMN "operator_guidance" text;--> statement-breakpoint
ALTER TABLE "internal"."outbox_jobs" ADD COLUMN "manual_retry_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "internal"."outbox_jobs" ADD COLUMN "last_manual_retry_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "internal"."provider_work_items" ADD CONSTRAINT "provider_work_items_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_work_items" ADD CONSTRAINT "provider_work_items_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_work_items" ADD CONSTRAINT "provider_work_items_completed_by_user_id_users_id_fk" FOREIGN KEY ("completed_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_work_items" ADD CONSTRAINT "provider_work_items_cancelled_by_user_id_users_id_fk" FOREIGN KEY ("cancelled_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_work_items_distributor_status_idx" ON "internal"."provider_work_items" USING btree ("distributor_organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "provider_work_items_connection_status_idx" ON "internal"."provider_work_items" USING btree ("connection_id","status");--> statement-breakpoint
ALTER TABLE "internal"."external_connections" ADD CONSTRAINT "external_connections_credential_rotated_by_user_id_users_id_fk" FOREIGN KEY ("credential_rotated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."external_connections" ADD CONSTRAINT "external_connections_credential_version_check" CHECK ("internal"."external_connections"."credential_version" > 0);--> statement-breakpoint
ALTER TABLE "internal"."external_mappings" ADD CONSTRAINT "external_mappings_resource_type_check" CHECK ("internal"."external_mappings"."resource_type" in ('distributor', 'marketer', 'distributor_card', 'currency', 'currency_provider', 'gateway'));--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD CONSTRAINT "mcards_mapping_sets_validation_error_category_check" CHECK ("internal"."mcards_mapping_sets"."validation_error_category" is null or "internal"."mcards_mapping_sets"."validation_error_category" in ('configuration', 'authentication', 'authorization', 'not_found', 'relationship_mismatch', 'provider_error', 'timeout', 'unavailable', 'malformed_response', 'unexpected'));--> statement-breakpoint
ALTER TABLE "internal"."mapping_validation_runs" ADD CONSTRAINT "mapping_validation_runs_error_category_check" CHECK ("internal"."mapping_validation_runs"."error_category" is null or "internal"."mapping_validation_runs"."error_category" in ('configuration', 'authentication', 'authorization', 'not_found', 'relationship_mismatch', 'provider_error', 'timeout', 'unavailable', 'malformed_response', 'unexpected'));--> statement-breakpoint
ALTER TABLE "internal"."outbox_jobs" ADD CONSTRAINT "outbox_jobs_manual_retry_count_check" CHECK ("internal"."outbox_jobs"."manual_retry_count" >= 0);
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_provider_work_item_transition"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.distributor_organization_id IS DISTINCT FROM NEW.distributor_organization_id
    OR OLD.connection_id IS DISTINCT FROM NEW.connection_id
    OR OLD.resource_type IS DISTINCT FROM NEW.resource_type
    OR OLD.requested_label IS DISTINCT FROM NEW.requested_label
    OR OLD.safe_instructions IS DISTINCT FROM NEW.safe_instructions
    OR OLD.created_at IS DISTINCT FROM NEW.created_at
    OR OLD.created_by_user_id IS DISTINCT FROM NEW.created_by_user_id
  THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'provider work item identity and request facts are immutable';
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status AND NOT (
    (OLD.status = 'requested' AND NEW.status IN ('in_progress', 'blocked', 'completed', 'cancelled'))
    OR (OLD.status = 'in_progress' AND NEW.status IN ('blocked', 'completed', 'cancelled'))
    OR (OLD.status = 'blocked' AND NEW.status IN ('in_progress', 'completed', 'cancelled'))
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'invalid provider work item state transition',
      DETAIL = format('%s -> %s', OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "provider_work_items_transition_guard"
BEFORE UPDATE ON "internal"."provider_work_items"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_provider_work_item_transition"();
