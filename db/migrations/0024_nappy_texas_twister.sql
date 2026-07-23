CREATE TABLE "internal"."agency_marketer_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"partner_organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"marketer_external_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"association_confirmed" boolean NOT NULL,
	"confirmed_by_user_id" uuid NOT NULL,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"review_note" text,
	"retired_at" timestamp with time zone,
	"retired_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "agency_marketer_mappings_version_unique" UNIQUE("partner_organization_id","connection_id","version"),
	CONSTRAINT "agency_marketer_mappings_version_check" CHECK ("internal"."agency_marketer_mappings"."version" > 0),
	CONSTRAINT "agency_marketer_mappings_status_check" CHECK ("internal"."agency_marketer_mappings"."status" in ('active', 'retired')),
	CONSTRAINT "agency_marketer_mappings_confirmation_check" CHECK ("internal"."agency_marketer_mappings"."association_confirmed" = true),
	CONSTRAINT "agency_marketer_mappings_retired_check" CHECK (("internal"."agency_marketer_mappings"."status" = 'retired') = ("internal"."agency_marketer_mappings"."retired_at" is not null and "internal"."agency_marketer_mappings"."retired_by_user_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "internal"."agency_marketer_mappings" ADD CONSTRAINT "agency_marketer_mappings_partner_organization_id_organizations_id_fk" FOREIGN KEY ("partner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."agency_marketer_mappings" ADD CONSTRAINT "agency_marketer_mappings_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."agency_marketer_mappings" ADD CONSTRAINT "agency_marketer_mappings_confirmed_by_user_id_users_id_fk" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."agency_marketer_mappings" ADD CONSTRAINT "agency_marketer_mappings_retired_by_user_id_users_id_fk" FOREIGN KEY ("retired_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agency_marketer_mappings_active_partner_unique" ON "internal"."agency_marketer_mappings" USING btree ("partner_organization_id","connection_id") WHERE "internal"."agency_marketer_mappings"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "agency_marketer_mappings_active_provider_unique" ON "internal"."agency_marketer_mappings" USING btree ("connection_id","marketer_external_id") WHERE "internal"."agency_marketer_mappings"."status" = 'active';--> statement-breakpoint
CREATE INDEX "agency_marketer_mappings_partner_status_idx" ON "internal"."agency_marketer_mappings" USING btree ("partner_organization_id","status","version");