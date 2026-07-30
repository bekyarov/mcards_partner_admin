CREATE TABLE "app"."site_version_thumbnails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"owner_organization_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"storage_bucket" varchar(120),
	"object_key" text,
	"mime_type" varchar(160),
	"byte_size" integer,
	"width" integer,
	"height" integer,
	"checksum" varchar(64),
	"captured_at" timestamp with time zone,
	"last_error_code" varchar(100),
	"last_error_detail" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_version_thumbnails_version_unique" UNIQUE("version_id"),
	CONSTRAINT "site_version_thumbnails_storage_object_unique" UNIQUE("storage_bucket","object_key"),
	CONSTRAINT "site_version_thumbnails_status_check" CHECK ("app"."site_version_thumbnails"."status" in ('pending', 'ready', 'failed')),
	CONSTRAINT "site_version_thumbnails_ready_shape_check" CHECK (("app"."site_version_thumbnails"."status" = 'ready') = (
		"app"."site_version_thumbnails"."storage_bucket" is not null
		and "app"."site_version_thumbnails"."object_key" is not null
		and "app"."site_version_thumbnails"."mime_type" is not null
		and "app"."site_version_thumbnails"."byte_size" is not null
		and "app"."site_version_thumbnails"."width" is not null
		and "app"."site_version_thumbnails"."height" is not null
		and "app"."site_version_thumbnails"."checksum" is not null
		and "app"."site_version_thumbnails"."captured_at" is not null
	)),
	CONSTRAINT "site_version_thumbnails_dimensions_check" CHECK (
		("app"."site_version_thumbnails"."byte_size" is null or "app"."site_version_thumbnails"."byte_size" > 0)
		and ("app"."site_version_thumbnails"."width" is null or "app"."site_version_thumbnails"."width" > 0)
		and ("app"."site_version_thumbnails"."height" is null or "app"."site_version_thumbnails"."height" > 0)
	),
	CONSTRAINT "site_version_thumbnails_checksum_check" CHECK (
		"app"."site_version_thumbnails"."checksum" is null
		or "app"."site_version_thumbnails"."checksum" ~ '^[0-9a-f]{64}$'
	)
);
--> statement-breakpoint
ALTER TABLE "app"."site_version_thumbnails" ADD CONSTRAINT "site_version_thumbnails_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;
ALTER TABLE "app"."site_version_thumbnails" ADD CONSTRAINT "site_version_thumbnails_version_id_site_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "app"."site_versions"("id") ON DELETE restrict ON UPDATE no action;
ALTER TABLE "app"."site_version_thumbnails" ADD CONSTRAINT "site_version_thumbnails_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "site_version_thumbnails_site_status_idx" ON "app"."site_version_thumbnails" USING btree ("site_id","status","updated_at");
--> statement-breakpoint
CREATE TRIGGER "site_version_thumbnails_owner_guard"
BEFORE INSERT OR UPDATE ON "app"."site_version_thumbnails"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_site_scoped_owner"();
--> statement-breakpoint
ALTER TABLE "app"."site_version_thumbnails" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_version_thumbnails" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_version_thumbnails_management_context"
ON "app"."site_version_thumbnails" FOR ALL
USING (
	"internal"."current_user_can_access_site_owner"("owner_organization_id")
)
WITH CHECK (
	"internal"."current_user_can_access_site_owner"("owner_organization_id")
);
