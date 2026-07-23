ALTER TABLE "users" DROP CONSTRAINT "users_mcard_cardholder_id_unique";--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "identity_status" varchar(16) DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "disabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."distributor_profiles" ADD COLUMN "contact_email" varchar(320);--> statement-breakpoint
ALTER TABLE "app"."distributor_profiles" ADD COLUMN "contact_phone" varchar(32);--> statement-breakpoint
ALTER TABLE "app"."distributor_profiles" ADD COLUMN "website_url" text;--> statement-breakpoint
ALTER TABLE "app"."distributor_profiles" ADD COLUMN "brand_color" varchar(7);--> statement-breakpoint
ALTER TABLE "app"."organizations" ADD COLUMN "slug" varchar(100);--> statement-breakpoint
UPDATE "app"."organizations"
SET "slug" = concat(
  coalesce(
    nullif(trim(both '-' from regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')), ''),
    'organization'
  ),
  '-',
  left("id"::text, 8)
)
WHERE "slug" IS NULL;--> statement-breakpoint
ALTER TABLE "app"."organizations" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "users_identity_status_idx" ON "users" USING btree ("identity_status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "organizations_slug_unique" ON "app"."organizations" USING btree ("slug") WHERE "app"."organizations"."slug" is not null;--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "mcard_cardholder_id";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "mcard_cardholder_card_id";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "mcard_access_token";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "mcard_refresh_token";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "mcard_token_expiry";--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_identity_status_check" CHECK ("users"."identity_status" in ('active', 'disabled', 'archived'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_disabled_state_check" CHECK (("users"."identity_status" = 'disabled') = ("users"."disabled_at" is not null));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_archived_state_check" CHECK (("users"."identity_status" = 'archived') = ("users"."archived_at" is not null));--> statement-breakpoint
ALTER TABLE "app"."organizations" ADD CONSTRAINT "organizations_slug_format_check" CHECK ("app"."organizations"."slug" ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$');--> statement-breakpoint
INSERT INTO "app"."permissions" ("key", "description", "risk_level") VALUES
  ('platform.users.read', 'Read local user identities and organization access.', 'high'),
  ('platform.users.manage', 'Manage identity lifecycle and revoke sessions.', 'critical')
ON CONFLICT ("key") DO UPDATE SET
  "description" = excluded."description",
  "risk_level" = excluded."risk_level";--> statement-breakpoint
INSERT INTO "app"."role_template_permissions" ("role_template_id", "permission_key")
SELECT rt."id", p."key"
FROM "app"."role_templates" rt
CROSS JOIN "app"."permissions" p
WHERE rt."scope_type" = 'platform'
  AND rt."key" = 'platform_admin'
  AND rt."owner_organization_id" IS NULL
  AND p."key" IN ('platform.users.read', 'platform.users.manage')
ON CONFLICT DO NOTHING;
