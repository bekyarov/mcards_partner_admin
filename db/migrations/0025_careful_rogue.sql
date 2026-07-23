CREATE TABLE "analytics"."current_activity_projections" (
	"distributor_organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"operation_key" varchar(240) NOT NULL,
	"provider_event_id" varchar(180) NOT NULL,
	"current_fact_id" uuid NOT NULL,
	"version_key" varchar(180) NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"provider_updated_at" timestamp with time zone,
	"status" varchar(80),
	"amount" varchar(80),
	"currency" varchar(16),
	"refreshed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "current_activity_projections_pk" PRIMARY KEY("distributor_organization_id","connection_id","operation_key","provider_event_id")
);
--> statement-breakpoint
CREATE TABLE "analytics"."metric_contracts" (
	"key" varchar(100) PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"title" varchar(160) NOT NULL,
	"description" text NOT NULL,
	"aggregation" varchar(24) NOT NULL,
	"occurrence_field" varchar(80) NOT NULL,
	"currency_policy" varchar(80) NOT NULL,
	"time_zone_policy" varchar(80) NOT NULL,
	"dimension_keys" jsonb NOT NULL,
	"late_event_policy" text NOT NULL,
	"freshness_target_seconds" integer NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "metric_contracts_version_check" CHECK ("analytics"."metric_contracts"."version" > 0),
	CONSTRAINT "metric_contracts_aggregation_check" CHECK ("analytics"."metric_contracts"."aggregation" in ('count', 'sum_amount')),
	CONSTRAINT "metric_contracts_freshness_check" CHECK ("analytics"."metric_contracts"."freshness_target_seconds" > 0)
);
--> statement-breakpoint
CREATE TABLE "analytics"."metric_refreshes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"metric_key" varchar(100) NOT NULL,
	"status" varchar(24) NOT NULL,
	"window_from" timestamp with time zone NOT NULL,
	"window_to" timestamp with time zone NOT NULL,
	"source_watermark" timestamp with time zone,
	"value" varchar(80) NOT NULL,
	"currency" varchar(16),
	"dimensions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"coverage_statement" text NOT NULL,
	"refreshed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "metric_refreshes_status_check" CHECK ("analytics"."metric_refreshes"."status" in ('fresh', 'stale', 'partial', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "internal"."operational_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_organization_id" uuid NOT NULL,
	"audience" varchar(24) NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"format" varchar(16) DEFAULT 'csv' NOT NULL,
	"pii_mode" varchar(16) DEFAULT 'masked' NOT NULL,
	"distributor_organization_ids" jsonb NOT NULL,
	"window_from" timestamp with time zone NOT NULL,
	"window_to" timestamp with time zone NOT NULL,
	"max_rows" integer NOT NULL,
	"row_count" integer,
	"truncated" boolean,
	"coverage_statement" text NOT NULL,
	"artifact" text,
	"artifact_sha256" varchar(64),
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"failure_code" varchar(100),
	CONSTRAINT "operational_exports_audience_check" CHECK ("internal"."operational_exports"."audience" in ('distributor', 'partner')),
	CONSTRAINT "operational_exports_status_check" CHECK ("internal"."operational_exports"."status" in ('pending', 'processing', 'ready', 'failed', 'expired')),
	CONSTRAINT "operational_exports_format_check" CHECK ("internal"."operational_exports"."format" = 'csv'),
	CONSTRAINT "operational_exports_pii_check" CHECK ("internal"."operational_exports"."pii_mode" = 'masked'),
	CONSTRAINT "operational_exports_bounds_check" CHECK ("internal"."operational_exports"."window_to" >= "internal"."operational_exports"."window_from" and "internal"."operational_exports"."max_rows" between 1 and 10000),
	CONSTRAINT "operational_exports_completion_check" CHECK (("internal"."operational_exports"."status" in ('ready', 'failed')) = ("internal"."operational_exports"."completed_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "analytics"."provider_activity_facts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"attributed_partner_organization_id" uuid,
	"governance_relationship_id" uuid,
	"connection_id" uuid NOT NULL,
	"operation_key" varchar(240) NOT NULL,
	"provider_resource_namespace" varchar(80) NOT NULL,
	"provider_resource_id" varchar(180) NOT NULL,
	"provider_event_id" varchar(180) NOT NULL,
	"version_key" varchar(180) NOT NULL,
	"deduplication_key" varchar(64) NOT NULL,
	"fact_kind" varchar(24) NOT NULL,
	"supersedes_fact_id" uuid,
	"occurred_at" timestamp with time zone NOT NULL,
	"provider_updated_at" timestamp with time zone,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" varchar(80),
	"amount" varchar(80),
	"currency" varchar(16),
	"safe_payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sync_run_id" uuid,
	CONSTRAINT "provider_activity_facts_dedup_unique" UNIQUE("deduplication_key"),
	CONSTRAINT "provider_activity_facts_kind_check" CHECK ("analytics"."provider_activity_facts"."fact_kind" in ('original', 'correction', 'status_change', 'reversal', 'late')),
	CONSTRAINT "provider_activity_facts_dedup_check" CHECK ("analytics"."provider_activity_facts"."deduplication_key" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_sync_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'running' NOT NULL,
	"request_id" varchar(128) NOT NULL,
	"cursor_before" varchar(500),
	"cursor_after" varchar(500),
	"watermark_before" timestamp with time zone,
	"watermark_after" timestamp with time zone,
	"window_from" timestamp with time zone NOT NULL,
	"window_to" timestamp with time zone NOT NULL,
	"observed_count" integer DEFAULT 0 NOT NULL,
	"inserted_fact_count" integer DEFAULT 0 NOT NULL,
	"projection_change_count" integer DEFAULT 0 NOT NULL,
	"replay_count" integer DEFAULT 0 NOT NULL,
	"malformed_count" integer DEFAULT 0 NOT NULL,
	"page_count" integer DEFAULT 0 NOT NULL,
	"coverage_complete" boolean DEFAULT false NOT NULL,
	"coverage_statement" text NOT NULL,
	"error_code" varchar(100),
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "provider_sync_runs_status_check" CHECK ("internal"."provider_sync_runs"."status" in ('running', 'succeeded', 'failed', 'partial')),
	CONSTRAINT "provider_sync_runs_counts_check" CHECK ("internal"."provider_sync_runs"."observed_count" >= 0 and "internal"."provider_sync_runs"."inserted_fact_count" >= 0 and "internal"."provider_sync_runs"."projection_change_count" >= 0 and "internal"."provider_sync_runs"."replay_count" >= 0 and "internal"."provider_sync_runs"."malformed_count" >= 0 and "internal"."provider_sync_runs"."page_count" >= 0),
	CONSTRAINT "provider_sync_runs_window_check" CHECK ("internal"."provider_sync_runs"."window_to" >= "internal"."provider_sync_runs"."window_from"),
	CONSTRAINT "provider_sync_runs_completion_check" CHECK (("internal"."provider_sync_runs"."status" = 'running') = ("internal"."provider_sync_runs"."completed_at" is null))
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_sync_scopes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"operation_key" varchar(240) NOT NULL,
	"resource_namespace" varchar(80) NOT NULL,
	"resource_external_id" varchar(180) NOT NULL,
	"polling_mode" varchar(32) NOT NULL,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"cursor" varchar(500),
	"watermark" timestamp with time zone,
	"lookback_seconds" integer DEFAULT 3600 NOT NULL,
	"max_window_seconds" integer DEFAULT 2678400 NOT NULL,
	"max_pages_per_run" integer DEFAULT 10 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"last_failure_at" timestamp with time zone,
	"last_error_code" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_sync_scopes_identity_unique" UNIQUE("distributor_organization_id","connection_id","operation_key","resource_namespace","resource_external_id"),
	CONSTRAINT "provider_sync_scopes_mode_check" CHECK ("internal"."provider_sync_scopes"."polling_mode" in ('updated_since', 'bounded_reconciliation')),
	CONSTRAINT "provider_sync_scopes_status_check" CHECK ("internal"."provider_sync_scopes"."status" in ('active', 'paused', 'retired')),
	CONSTRAINT "provider_sync_scopes_bounds_check" CHECK ("internal"."provider_sync_scopes"."lookback_seconds" >= 0 and "internal"."provider_sync_scopes"."max_window_seconds" between 3600 and 2678400 and "internal"."provider_sync_scopes"."max_pages_per_run" between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "internal"."provider_reconciliation_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sync_run_id" uuid NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"kind" varchar(24) NOT NULL,
	"severity" varchar(16) NOT NULL,
	"status" varchar(24) DEFAULT 'open' NOT NULL,
	"provider_event_id" varchar(180),
	"local_fact_id" uuid,
	"field_differences" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "provider_reconciliation_findings_kind_check" CHECK ("internal"."provider_reconciliation_findings"."kind" in ('missing', 'extra', 'divergent', 'malformed')),
	CONSTRAINT "provider_reconciliation_findings_severity_check" CHECK ("internal"."provider_reconciliation_findings"."severity" in ('info', 'warning', 'error')),
	CONSTRAINT "provider_reconciliation_findings_status_check" CHECK ("internal"."provider_reconciliation_findings"."status" in ('open', 'acknowledged', 'resolved'))
);
--> statement-breakpoint
ALTER TABLE "analytics"."current_activity_projections" ADD CONSTRAINT "current_activity_projections_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics"."current_activity_projections" ADD CONSTRAINT "current_activity_projections_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics"."current_activity_projections" ADD CONSTRAINT "current_activity_projections_current_fact_id_provider_activity_facts_id_fk" FOREIGN KEY ("current_fact_id") REFERENCES "analytics"."provider_activity_facts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics"."metric_refreshes" ADD CONSTRAINT "metric_refreshes_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics"."metric_refreshes" ADD CONSTRAINT "metric_refreshes_metric_key_metric_contracts_key_fk" FOREIGN KEY ("metric_key") REFERENCES "analytics"."metric_contracts"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."operational_exports" ADD CONSTRAINT "operational_exports_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."operational_exports" ADD CONSTRAINT "operational_exports_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics"."provider_activity_facts" ADD CONSTRAINT "provider_activity_facts_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics"."provider_activity_facts" ADD CONSTRAINT "provider_activity_facts_attributed_partner_organization_id_organizations_id_fk" FOREIGN KEY ("attributed_partner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics"."provider_activity_facts" ADD CONSTRAINT "provider_activity_facts_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics"."provider_activity_facts" ADD CONSTRAINT "provider_activity_facts_sync_run_id_provider_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "internal"."provider_sync_runs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_sync_runs" ADD CONSTRAINT "provider_sync_runs_scope_id_provider_sync_scopes_id_fk" FOREIGN KEY ("scope_id") REFERENCES "internal"."provider_sync_scopes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_sync_scopes" ADD CONSTRAINT "provider_sync_scopes_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_sync_scopes" ADD CONSTRAINT "provider_sync_scopes_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_reconciliation_findings" ADD CONSTRAINT "provider_reconciliation_findings_sync_run_id_provider_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "internal"."provider_sync_runs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_reconciliation_findings" ADD CONSTRAINT "provider_reconciliation_findings_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_reconciliation_findings" ADD CONSTRAINT "provider_reconciliation_findings_local_fact_id_provider_activity_facts_id_fk" FOREIGN KEY ("local_fact_id") REFERENCES "analytics"."provider_activity_facts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "current_activity_projections_tenant_time_idx" ON "analytics"."current_activity_projections" USING btree ("distributor_organization_id","occurred_at","provider_event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "metric_refreshes_current_unique" ON "analytics"."metric_refreshes" USING btree ("distributor_organization_id","metric_key","window_from","window_to","currency");--> statement-breakpoint
CREATE INDEX "metric_refreshes_tenant_idx" ON "analytics"."metric_refreshes" USING btree ("distributor_organization_id","refreshed_at");--> statement-breakpoint
CREATE INDEX "operational_exports_owner_idx" ON "internal"."operational_exports" USING btree ("owner_organization_id","requested_at");--> statement-breakpoint
CREATE INDEX "operational_exports_expiry_idx" ON "internal"."operational_exports" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "provider_activity_facts_tenant_time_idx" ON "analytics"."provider_activity_facts" USING btree ("distributor_organization_id","occurred_at","id");--> statement-breakpoint
CREATE INDEX "provider_activity_facts_agency_time_idx" ON "analytics"."provider_activity_facts" USING btree ("attributed_partner_organization_id","occurred_at","id");--> statement-breakpoint
CREATE INDEX "provider_activity_facts_provider_event_idx" ON "analytics"."provider_activity_facts" USING btree ("connection_id","operation_key","provider_event_id","observed_at");--> statement-breakpoint
CREATE INDEX "provider_sync_runs_scope_started_idx" ON "internal"."provider_sync_runs" USING btree ("scope_id","started_at");--> statement-breakpoint
CREATE INDEX "provider_sync_runs_status_started_idx" ON "internal"."provider_sync_runs" USING btree ("status","started_at");--> statement-breakpoint
CREATE INDEX "provider_sync_scopes_due_idx" ON "internal"."provider_sync_scopes" USING btree ("status","last_success_at","distributor_organization_id");--> statement-breakpoint
CREATE INDEX "provider_reconciliation_findings_tenant_idx" ON "internal"."provider_reconciliation_findings" USING btree ("distributor_organization_id","status","observed_at");
--> statement-breakpoint
CREATE TRIGGER "provider_activity_facts_append_only"
BEFORE UPDATE OR DELETE ON "analytics"."provider_activity_facts"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "internal"."enforce_completed_sync_run_immutable"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD."completed_at" IS NOT NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'completed provider sync runs are immutable';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER "provider_sync_runs_completed_immutable"
BEFORE UPDATE OR DELETE ON "internal"."provider_sync_runs"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_completed_sync_run_immutable"();
