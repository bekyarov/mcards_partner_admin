CREATE SCHEMA IF NOT EXISTS "identity";
--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "analytics";
--> statement-breakpoint
CREATE TABLE "internal"."service_heartbeats" (
	"service_name" varchar(120) PRIMARY KEY NOT NULL,
	"instance_id" varchar(160) NOT NULL,
	"state" varchar(16) NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "service_heartbeats_name_format_check" CHECK ("internal"."service_heartbeats"."service_name" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
	CONSTRAINT "service_heartbeats_state_check" CHECK ("internal"."service_heartbeats"."state" in ('starting', 'healthy', 'degraded', 'stopping'))
);
