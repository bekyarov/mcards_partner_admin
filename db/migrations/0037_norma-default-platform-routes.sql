WITH missing_default_routes AS (
	SELECT
		site."id" AS "site_id",
		'/networks/' || lower(site."owner_organization_id"::text) AS "normalized_path",
		site."created_at" AS "claimed_at",
		site."created_by_user_id" AS "claimed_by_user_id"
	FROM "app"."sites" site
	WHERE NOT EXISTS (
		SELECT 1
		FROM "app"."route_claims" claim
		WHERE claim."site_id" = site."id"
			AND claim."is_primary" = true
			AND claim."released_at" IS NULL
	)
	AND NOT EXISTS (
		SELECT 1
		FROM "app"."route_claims" claim
		WHERE claim."normalized_path" =
			'/networks/' || lower(site."owner_organization_id"::text)
	)
),
inserted_routes AS (
	INSERT INTO "app"."route_claims" (
		"site_id",
		"claim_type",
		"normalized_path",
		"is_primary",
		"claimed_at",
		"claimed_by_user_id"
	)
	SELECT
		"site_id",
		'primary',
		"normalized_path",
		true,
		"claimed_at",
		"claimed_by_user_id"
	FROM missing_default_routes
	ON CONFLICT DO NOTHING
	RETURNING
		"id",
		"normalized_path",
		"claimed_at",
		"claimed_by_user_id"
)
INSERT INTO "app"."route_claim_events" (
	"route_claim_id",
	"event_type",
	"actor_user_id",
	"metadata",
	"occurred_at"
)
SELECT
	"id",
	'claimed',
	"claimed_by_user_id",
	jsonb_build_object(
		'path', "normalized_path",
		'source', 'site_default_backfill'
	),
	"claimed_at"
FROM inserted_routes;
