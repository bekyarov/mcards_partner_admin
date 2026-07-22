CREATE TABLE "app"."distributor_transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"source_partner_organization_id" uuid NOT NULL,
	"target_partner_organization_id" uuid NOT NULL,
	"source_relationship_id" uuid NOT NULL,
	"completed_relationship_id" uuid,
	"status" varchar(32) DEFAULT 'requested' NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scheduled_for" timestamp with time zone,
	"execution_started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"failure_code" varchar(100),
	"reason" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "distributor_transfers_status_check" CHECK ("app"."distributor_transfers"."status" in ('requested', 'source_approved', 'target_approved', 'scheduled', 'executing', 'completed', 'cancelled', 'failed')),
	CONSTRAINT "distributor_transfers_distinct_partners_check" CHECK ("app"."distributor_transfers"."source_partner_organization_id" <> "app"."distributor_transfers"."target_partner_organization_id"),
	CONSTRAINT "distributor_transfers_completed_shape_check" CHECK (("app"."distributor_transfers"."status" = 'completed') = ("app"."distributor_transfers"."completed_at" is not null and "app"."distributor_transfers"."completed_relationship_id" is not null)),
	CONSTRAINT "distributor_transfers_cancelled_shape_check" CHECK (("app"."distributor_transfers"."status" = 'cancelled') = ("app"."distributor_transfers"."cancelled_at" is not null)),
	CONSTRAINT "distributor_transfers_failed_shape_check" CHECK (("app"."distributor_transfers"."status" = 'failed') = ("app"."distributor_transfers"."failed_at" is not null and "app"."distributor_transfers"."failure_code" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."transfer_approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_id" uuid NOT NULL,
	"side" varchar(16) NOT NULL,
	"decision" varchar(16) NOT NULL,
	"decided_by_user_id" uuid NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text,
	CONSTRAINT "transfer_approvals_transfer_side_unique" UNIQUE("transfer_id","side"),
	CONSTRAINT "transfer_approvals_side_check" CHECK ("app"."transfer_approvals"."side" in ('source', 'target', 'platform')),
	CONSTRAINT "transfer_approvals_decision_check" CHECK ("app"."transfer_approvals"."decision" in ('approved', 'rejected', 'overridden'))
);
--> statement-breakpoint
CREATE TABLE "app"."transfer_history_policies" (
	"transfer_id" uuid PRIMARY KEY NOT NULL,
	"source_retains_historical_access" boolean DEFAULT true NOT NULL,
	"target_receives_full_history" boolean DEFAULT false NOT NULL,
	"effective_at" timestamp with time zone,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid
);
--> statement-breakpoint
CREATE TABLE "app"."transfer_preflight_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_id" uuid NOT NULL,
	"check_key" varchar(100) NOT NULL,
	"status" varchar(16) NOT NULL,
	"blocking" boolean DEFAULT true NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfer_preflight_checks_transfer_key_unique" UNIQUE("transfer_id","check_key"),
	CONSTRAINT "transfer_preflight_checks_key_check" CHECK ("app"."transfer_preflight_checks"."check_key" ~ '^[a-z][a-z0-9_]*$'),
	CONSTRAINT "transfer_preflight_checks_status_check" CHECK ("app"."transfer_preflight_checks"."status" in ('passed', 'blocked', 'warning'))
);
--> statement-breakpoint
CREATE TABLE "app"."transfer_status_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_id" uuid NOT NULL,
	"from_status" varchar(32),
	"to_status" varchar(32) NOT NULL,
	"actor_user_id" uuid,
	"reason" text,
	"error_code" varchar(100),
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfer_status_events_from_status_check" CHECK ("app"."transfer_status_events"."from_status" is null or "app"."transfer_status_events"."from_status" in ('requested', 'source_approved', 'target_approved', 'scheduled', 'executing', 'completed', 'cancelled', 'failed')),
	CONSTRAINT "transfer_status_events_to_status_check" CHECK ("app"."transfer_status_events"."to_status" in ('requested', 'source_approved', 'target_approved', 'scheduled', 'executing', 'completed', 'cancelled', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD CONSTRAINT "distributor_transfers_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD CONSTRAINT "distributor_transfers_source_partner_organization_id_organizations_id_fk" FOREIGN KEY ("source_partner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD CONSTRAINT "distributor_transfers_target_partner_organization_id_organizations_id_fk" FOREIGN KEY ("target_partner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD CONSTRAINT "distributor_transfers_source_relationship_id_organization_relationships_id_fk" FOREIGN KEY ("source_relationship_id") REFERENCES "app"."organization_relationships"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD CONSTRAINT "distributor_transfers_completed_relationship_id_organization_relationships_id_fk" FOREIGN KEY ("completed_relationship_id") REFERENCES "app"."organization_relationships"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD CONSTRAINT "distributor_transfers_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_approvals" ADD CONSTRAINT "transfer_approvals_transfer_id_distributor_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "app"."distributor_transfers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_approvals" ADD CONSTRAINT "transfer_approvals_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_history_policies" ADD CONSTRAINT "transfer_history_policies_transfer_id_distributor_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "app"."distributor_transfers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_preflight_checks" ADD CONSTRAINT "transfer_preflight_checks_transfer_id_distributor_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "app"."distributor_transfers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_status_events" ADD CONSTRAINT "transfer_status_events_transfer_id_distributor_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "app"."distributor_transfers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_status_events" ADD CONSTRAINT "transfer_status_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "distributor_transfers_open_distributor_unique" ON "app"."distributor_transfers" USING btree ("distributor_organization_id") WHERE "app"."distributor_transfers"."status" not in ('completed', 'cancelled');--> statement-breakpoint
CREATE INDEX "distributor_transfers_source_status_idx" ON "app"."distributor_transfers" USING btree ("source_partner_organization_id","status","requested_at");--> statement-breakpoint
CREATE INDEX "distributor_transfers_target_status_idx" ON "app"."distributor_transfers" USING btree ("target_partner_organization_id","status","requested_at");--> statement-breakpoint
CREATE INDEX "transfer_status_events_transfer_occurred_idx" ON "app"."transfer_status_events" USING btree ("transfer_id","occurred_at");
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_distributor_transfer_shape"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	distributor_type app.organization_type;
	source_type app.organization_type;
	target_type app.organization_type;
	relationship_parent uuid;
	relationship_child uuid;
BEGIN
	SELECT type INTO distributor_type FROM app.organizations WHERE id = NEW.distributor_organization_id;
	SELECT type INTO source_type FROM app.organizations WHERE id = NEW.source_partner_organization_id;
	SELECT type INTO target_type FROM app.organizations WHERE id = NEW.target_partner_organization_id;
	SELECT parent_organization_id, child_organization_id
	INTO relationship_parent, relationship_child
	FROM app.organization_relationships
	WHERE id = NEW.source_relationship_id AND type = 'governs';

	IF distributor_type <> 'distributor' OR source_type <> 'partner' OR target_type <> 'partner' THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'transfer must connect one Distributor and two Partners';
	END IF;
	IF relationship_parent IS DISTINCT FROM NEW.source_partner_organization_id
		OR relationship_child IS DISTINCT FROM NEW.distributor_organization_id THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'source governance relationship does not match transfer';
	END IF;
	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "distributor_transfers_shape"
BEFORE INSERT OR UPDATE OF "distributor_organization_id", "source_partner_organization_id", "target_partner_organization_id", "source_relationship_id"
ON "app"."distributor_transfers"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_distributor_transfer_shape"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_distributor_transfer_transition"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
	IF OLD.distributor_organization_id IS DISTINCT FROM NEW.distributor_organization_id
		OR OLD.source_partner_organization_id IS DISTINCT FROM NEW.source_partner_organization_id
		OR OLD.target_partner_organization_id IS DISTINCT FROM NEW.target_partner_organization_id
		OR OLD.source_relationship_id IS DISTINCT FROM NEW.source_relationship_id
		OR OLD.requested_by_user_id IS DISTINCT FROM NEW.requested_by_user_id
		OR OLD.requested_at IS DISTINCT FROM NEW.requested_at THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'transfer identity is immutable';
	END IF;

	IF OLD.status IN ('completed', 'cancelled') AND NEW IS DISTINCT FROM OLD THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'final transfers are immutable';
	END IF;

	IF OLD.status IS DISTINCT FROM NEW.status AND NOT (
		(OLD.status = 'requested' AND NEW.status IN ('source_approved', 'cancelled'))
		OR (OLD.status = 'source_approved' AND NEW.status IN ('target_approved', 'cancelled'))
		OR (OLD.status = 'target_approved' AND NEW.status IN ('scheduled', 'executing', 'cancelled'))
		OR (OLD.status = 'scheduled' AND NEW.status IN ('executing', 'cancelled'))
		OR (OLD.status = 'executing' AND NEW.status IN ('completed', 'failed'))
		OR (OLD.status = 'failed' AND NEW.status IN ('scheduled', 'executing', 'cancelled'))
	) THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'invalid Distributor transfer state transition',
			DETAIL = format('%s -> %s', OLD.status, NEW.status);
	END IF;
	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "distributor_transfers_transition"
BEFORE UPDATE ON "app"."distributor_transfers"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_distributor_transfer_transition"();
--> statement-breakpoint
CREATE FUNCTION "app"."reject_transfer_history_mutation"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
	RAISE EXCEPTION USING
		ERRCODE = 'check_violation',
		MESSAGE = format('%s rows are immutable', TG_TABLE_NAME);
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "transfer_status_events_immutable"
BEFORE UPDATE OR DELETE ON "app"."transfer_status_events"
FOR EACH ROW EXECUTE FUNCTION "app"."reject_transfer_history_mutation"();
--> statement-breakpoint
CREATE TRIGGER "transfer_approvals_immutable"
BEFORE UPDATE OR DELETE ON "app"."transfer_approvals"
FOR EACH ROW EXECUTE FUNCTION "app"."reject_transfer_history_mutation"();
--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."distributor_transfers" FORCE ROW LEVEL SECURITY;
CREATE POLICY "distributor_transfers_partner_context"
ON "app"."distributor_transfers" FOR ALL
USING (
	"source_partner_organization_id" = "app"."current_organization_id"()
	OR "target_partner_organization_id" = "app"."current_organization_id"()
)
WITH CHECK (
	"source_partner_organization_id" = "app"."current_organization_id"()
	OR "target_partner_organization_id" = "app"."current_organization_id"()
);
--> statement-breakpoint
ALTER TABLE "app"."transfer_approvals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."transfer_approvals" FORCE ROW LEVEL SECURITY;
CREATE POLICY "transfer_approvals_partner_context"
ON "app"."transfer_approvals" FOR ALL
USING (EXISTS (
	SELECT 1 FROM app.distributor_transfers transfer
	WHERE transfer.id = transfer_approvals.transfer_id
))
WITH CHECK (EXISTS (
	SELECT 1 FROM app.distributor_transfers transfer
	WHERE transfer.id = transfer_approvals.transfer_id
));
--> statement-breakpoint
ALTER TABLE "app"."transfer_history_policies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."transfer_history_policies" FORCE ROW LEVEL SECURITY;
CREATE POLICY "transfer_history_policies_partner_context"
ON "app"."transfer_history_policies" FOR ALL
USING (EXISTS (
	SELECT 1 FROM app.distributor_transfers transfer
	WHERE transfer.id = transfer_history_policies.transfer_id
))
WITH CHECK (EXISTS (
	SELECT 1 FROM app.distributor_transfers transfer
	WHERE transfer.id = transfer_history_policies.transfer_id
));
--> statement-breakpoint
ALTER TABLE "app"."transfer_preflight_checks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."transfer_preflight_checks" FORCE ROW LEVEL SECURITY;
CREATE POLICY "transfer_preflight_checks_partner_context"
ON "app"."transfer_preflight_checks" FOR ALL
USING (EXISTS (
	SELECT 1 FROM app.distributor_transfers transfer
	WHERE transfer.id = transfer_preflight_checks.transfer_id
))
WITH CHECK (EXISTS (
	SELECT 1 FROM app.distributor_transfers transfer
	WHERE transfer.id = transfer_preflight_checks.transfer_id
));
--> statement-breakpoint
ALTER TABLE "app"."transfer_status_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."transfer_status_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "transfer_status_events_partner_context"
ON "app"."transfer_status_events" FOR ALL
USING (EXISTS (
	SELECT 1 FROM app.distributor_transfers transfer
	WHERE transfer.id = transfer_status_events.transfer_id
))
WITH CHECK (EXISTS (
	SELECT 1 FROM app.distributor_transfers transfer
	WHERE transfer.id = transfer_status_events.transfer_id
));
