WITH preset_versions (
	"vertical_key",
	"source_id",
	"version_id",
	"preset_key",
	"content_hash"
) AS (
	VALUES
		('retail', '40000000-0000-4000-8000-000000000002'::uuid, '41000000-0000-4000-8000-000000000002'::uuid, 'distributor_retail', 'e38bc5a04ff8adc7f1ad818f5264b476d4f1e12cd1b2fedfdec596f25b1b124e'),
		('hospitality', '40000000-0000-4000-8000-000000000003'::uuid, '41000000-0000-4000-8000-000000000003'::uuid, 'distributor_hospitality', '7fdda6bfefa7a2ac8c5926f8b932ec3d5f3008193bb376014ab00c831ae7aabd'),
		('membership', '40000000-0000-4000-8000-000000000004'::uuid, '41000000-0000-4000-8000-000000000004'::uuid, 'distributor_membership', 'efb15f68336d38cfd55dc38413a378f4f7f1bd0a38ecc8f9da80c9d6a687055b'),
		('nonprofit', '40000000-0000-4000-8000-000000000005'::uuid, '41000000-0000-4000-8000-000000000005'::uuid, 'distributor_nonprofit', 'd17f814d5d786dcdfdf33d235cb7b280607d0c233c9252e1bef53c0e35603699'),
		('celebrity', '40000000-0000-4000-8000-000000000006'::uuid, '41000000-0000-4000-8000-000000000006'::uuid, 'distributor_celebrity', '8121863f43986ebb2702a7e5e2990b5220323e3e2c5085425bcf9abdf021520d'),
		('church', '40000000-0000-4000-8000-000000000007'::uuid, '41000000-0000-4000-8000-000000000007'::uuid, 'distributor_church', 'c2086f76e865f4c2cae524727a1a99568ec0c23937c416cfe45088ac0c2dade2'),
		('school', '40000000-0000-4000-8000-000000000008'::uuid, '41000000-0000-4000-8000-000000000008'::uuid, 'distributor_school', 'a618ceb92e20b34c2813c15fd2274060b4ad36929226ab7f6237c4dda23e0a95'),
		('sports_team', '40000000-0000-4000-8000-000000000009'::uuid, '41000000-0000-4000-8000-000000000009'::uuid, 'distributor_sports_team', 'c964153dad9db6fe81ebd302eeac05ead84cb6e86e51442bccca16083a80ee5b')
)
INSERT INTO "app"."vertical_versions" (
	"id",
	"vertical_key",
	"version",
	"schema_version",
	"status",
	"definition",
	"content_hash",
	"published_at"
)
SELECT
	preset."version_id",
	preset."vertical_key",
	2,
	source."schema_version",
	'published',
	jsonb_set(
		source."definition",
		'{recommendations,sitePreset}',
		jsonb_build_object('key', preset."preset_key", 'version', 1),
		true
	),
	preset."content_hash",
	now()
FROM preset_versions preset
INNER JOIN "app"."vertical_versions" source
	ON source."id" = preset."source_id"
	AND source."vertical_key" = preset."vertical_key"
	AND source."version" = 1;
--> statement-breakpoint
WITH preset_versions ("vertical_key", "source_id", "version_id") AS (
	VALUES
		('retail', '40000000-0000-4000-8000-000000000002'::uuid, '41000000-0000-4000-8000-000000000002'::uuid),
		('hospitality', '40000000-0000-4000-8000-000000000003'::uuid, '41000000-0000-4000-8000-000000000003'::uuid),
		('membership', '40000000-0000-4000-8000-000000000004'::uuid, '41000000-0000-4000-8000-000000000004'::uuid),
		('nonprofit', '40000000-0000-4000-8000-000000000005'::uuid, '41000000-0000-4000-8000-000000000005'::uuid),
		('celebrity', '40000000-0000-4000-8000-000000000006'::uuid, '41000000-0000-4000-8000-000000000006'::uuid),
		('church', '40000000-0000-4000-8000-000000000007'::uuid, '41000000-0000-4000-8000-000000000007'::uuid),
		('school', '40000000-0000-4000-8000-000000000008'::uuid, '41000000-0000-4000-8000-000000000008'::uuid),
		('sports_team', '40000000-0000-4000-8000-000000000009'::uuid, '41000000-0000-4000-8000-000000000009'::uuid)
)
UPDATE "app"."distributor_profiles" profile
SET
	"vertical_version_id" = preset."version_id",
	"updated_at" = now()
FROM preset_versions preset
WHERE profile."vertical_key" = preset."vertical_key"
	AND profile."vertical_version_id" = preset."source_id";
--> statement-breakpoint
WITH preset_versions ("vertical_key", "source_id", "version_id") AS (
	VALUES
		('retail', '40000000-0000-4000-8000-000000000002'::uuid, '41000000-0000-4000-8000-000000000002'::uuid),
		('hospitality', '40000000-0000-4000-8000-000000000003'::uuid, '41000000-0000-4000-8000-000000000003'::uuid),
		('membership', '40000000-0000-4000-8000-000000000004'::uuid, '41000000-0000-4000-8000-000000000004'::uuid),
		('nonprofit', '40000000-0000-4000-8000-000000000005'::uuid, '41000000-0000-4000-8000-000000000005'::uuid),
		('celebrity', '40000000-0000-4000-8000-000000000006'::uuid, '41000000-0000-4000-8000-000000000006'::uuid),
		('church', '40000000-0000-4000-8000-000000000007'::uuid, '41000000-0000-4000-8000-000000000007'::uuid),
		('school', '40000000-0000-4000-8000-000000000008'::uuid, '41000000-0000-4000-8000-000000000008'::uuid),
		('sports_team', '40000000-0000-4000-8000-000000000009'::uuid, '41000000-0000-4000-8000-000000000009'::uuid)
)
UPDATE "app"."vertical_catalog" catalog
SET
	"current_published_version_id" = preset."version_id",
	"updated_at" = now()
FROM preset_versions preset
WHERE catalog."key" = preset."vertical_key"
	AND catalog."current_published_version_id" = preset."source_id";
--> statement-breakpoint
WITH preset_versions ("vertical_key", "source_id") AS (
	VALUES
		('retail', '40000000-0000-4000-8000-000000000002'::uuid),
		('hospitality', '40000000-0000-4000-8000-000000000003'::uuid),
		('membership', '40000000-0000-4000-8000-000000000004'::uuid),
		('nonprofit', '40000000-0000-4000-8000-000000000005'::uuid),
		('celebrity', '40000000-0000-4000-8000-000000000006'::uuid),
		('church', '40000000-0000-4000-8000-000000000007'::uuid),
		('school', '40000000-0000-4000-8000-000000000008'::uuid),
		('sports_team', '40000000-0000-4000-8000-000000000009'::uuid)
)
UPDATE "app"."vertical_versions" source
SET "status" = 'superseded'
FROM preset_versions preset
WHERE source."id" = preset."source_id"
	AND source."vertical_key" = preset."vertical_key"
	AND source."status" = 'published';
