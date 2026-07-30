ALTER TABLE "app"."site_preview_grants" DROP CONSTRAINT "site_preview_grants_shape_check";--> statement-breakpoint
ALTER TABLE "app"."site_preview_grants" ADD COLUMN "schema_version" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."site_preview_grants" ADD COLUMN "content_hash" varchar(64) NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."site_preview_grants" ADD COLUMN "snapshot" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."site_preview_grants" ADD CONSTRAINT "site_preview_grants_shape_check" CHECK ("app"."site_preview_grants"."draft_revision" > 0
          and "app"."site_preview_grants"."schema_version" > 0
          and "app"."site_preview_grants"."content_hash" ~ '^[0-9a-f]{64}$'
          and "app"."site_preview_grants"."token_hash" ~ '^[0-9a-f]{64}$'
          and "app"."site_preview_grants"."expires_at" > "app"."site_preview_grants"."created_at");
--> statement-breakpoint
CREATE POLICY "route_claims_public_active"
ON "app"."route_claims" FOR SELECT
USING (
  "released_at" IS NULL
  AND "claim_type" IN ('primary', 'alias')
);
--> statement-breakpoint
CREATE POLICY "custom_domains_public_active"
ON "app"."custom_domains" FOR SELECT
USING (
  "status" = 'active'
  AND "verification_status" = 'verified'
  AND "tls_status" = 'active'
);
--> statement-breakpoint
CREATE FUNCTION "app"."resolve_public_site_asset"(requested_asset_id uuid)
RETURNS TABLE (
  storage_bucket varchar(120),
  object_key text,
  checksum varchar(64)
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, app
AS $$
  SELECT
    asset.storage_bucket,
    asset.derivatives->'public'->>'objectKey',
    asset.checksum
  FROM app.site_assets asset
  WHERE asset.id = requested_asset_id
    AND asset.status = 'ready'
    AND asset.scan_status = 'clean'
    AND jsonb_typeof(asset.derivatives->'public') = 'object'
    AND length(asset.derivatives->'public'->>'objectKey') > 0
    AND EXISTS (
      SELECT 1
      FROM app.site_reference_usages usage
      JOIN app.sites site
        ON site.id = usage.site_id
      WHERE usage.asset_id = asset.id
        AND usage.reference_type = 'asset'
        AND usage.version_id = site.published_version_id
        AND site.status = 'active'
    )
  LIMIT 1
$$;
