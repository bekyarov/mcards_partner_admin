CREATE TABLE "app"."vertical_catalog" (
	"key" varchar(64) PRIMARY KEY NOT NULL,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"current_published_version_id" uuid,
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "vertical_catalog_key_check" CHECK ("app"."vertical_catalog"."key" ~ '^[a-z][a-z0-9_]{1,63}$'),
	CONSTRAINT "vertical_catalog_status_check" CHECK ("app"."vertical_catalog"."status" in ('active', 'retired')),
	CONSTRAINT "vertical_catalog_retired_state_check" CHECK (("app"."vertical_catalog"."status" = 'retired') = ("app"."vertical_catalog"."retired_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."vertical_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vertical_key" varchar(64) NOT NULL,
	"version" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"status" varchar(24) DEFAULT 'draft' NOT NULL,
	"definition" jsonb NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"published_at" timestamp with time zone,
	"published_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "vertical_versions_key_version_unique" UNIQUE("vertical_key","version"),
	CONSTRAINT "vertical_versions_key_id_unique" UNIQUE("vertical_key","id"),
	CONSTRAINT "vertical_versions_numbers_check" CHECK ("app"."vertical_versions"."version" > 0 and "app"."vertical_versions"."schema_version" > 0),
	CONSTRAINT "vertical_versions_status_check" CHECK ("app"."vertical_versions"."status" in ('draft', 'published', 'superseded')),
	CONSTRAINT "vertical_versions_hash_check" CHECK ("app"."vertical_versions"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "vertical_versions_published_state_check" CHECK (("app"."vertical_versions"."status" in ('published', 'superseded')) = ("app"."vertical_versions"."published_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "app"."vertical_versions" ADD CONSTRAINT "vertical_versions_vertical_key_vertical_catalog_key_fk" FOREIGN KEY ("vertical_key") REFERENCES "app"."vertical_catalog"("key") ON DELETE restrict ON UPDATE no action;
ALTER TABLE "app"."vertical_versions" ADD CONSTRAINT "vertical_versions_published_by_user_id_users_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;
CREATE INDEX "vertical_catalog_status_idx" ON "app"."vertical_catalog" USING btree ("status","key");
CREATE INDEX "vertical_versions_catalog_status_idx" ON "app"."vertical_versions" USING btree ("vertical_key","status","version");
--> statement-breakpoint
INSERT INTO "app"."vertical_catalog" ("key")
VALUES
	('general'),
	('retail'),
	('hospitality'),
	('membership'),
	('nonprofit'),
	('celebrity'),
	('church'),
	('school'),
	('sports_team');
--> statement-breakpoint
WITH seed (
	"key", "id", "content_hash", "label", "description", "icon_key",
	"member_singular", "member_plural", "reward_singular", "reward_plural",
	"activity_singular", "activity_plural", "navigation_labels",
	"campaigns_profile", "analytics_profile", "onboarding_profile"
) AS (
	VALUES
		('general', '40000000-0000-4000-8000-000000000001'::uuid, 'd877bd03df0d2ddee2bf1327325e17d447c683ca3c092d7c86c66050c9e8d035', 'General', 'A flexible card program for Distributors that do not fit a specialized experience.', 'building', 'member', 'members', 'reward', 'rewards', 'activity', 'activity', '{"cardholders":"Members","campaigns":"Campaigns","benefits":"Benefits","analytics":"Analytics"}'::jsonb, 'standard', 'standard', 'standard'),
		('retail', '40000000-0000-4000-8000-000000000002'::uuid, '7b52c74213240ddd59dafe8561d4824c69de47447cb54fac1c700a9554330560', 'Retail', 'Stores, cafés, local merchants, and loyalty programs.', 'store', 'customer', 'customers', 'reward', 'rewards', 'transaction', 'transactions', '{"cardholders":"Customers","campaigns":"Campaigns","benefits":"Benefits","analytics":"Analytics"}'::jsonb, 'standard', 'commerce', 'commerce'),
		('hospitality', '40000000-0000-4000-8000-000000000003'::uuid, '7c295bfba7c332f34b2546bdbd4b12267241273a356ed3ad076b589020067913', 'Hospitality', 'Hotels, venues, restaurants, and guest programs.', 'hotel', 'supporter', 'supporters', 'reward', 'rewards', 'transaction', 'transactions', '{"cardholders":"Supporters","campaigns":"Campaigns","benefits":"Benefits","analytics":"Analytics"}'::jsonb, 'standard', 'commerce', 'commerce'),
		('membership', '40000000-0000-4000-8000-000000000004'::uuid, 'e40461c8075cdeec5ef8aca13c0c9c08bf886abf25431407861084d7114e4102', 'Membership', 'Clubs, associations, and member communities.', 'users', 'supporter', 'supporters', 'benefit', 'benefits', 'transaction', 'transactions', '{"cardholders":"Supporters","campaigns":"Campaigns","benefits":"Benefits","analytics":"Analytics"}'::jsonb, 'community', 'community', 'community'),
		('nonprofit', '40000000-0000-4000-8000-000000000005'::uuid, '5d5c443579932de10370bccdbc794a91b4acc2737eb6f392a8e56c3dbbd7205e', 'Nonprofit', 'Donors, volunteers, supporters, and community causes.', 'heart_handshake', 'supporter', 'supporters', 'benefit', 'benefits', 'gift', 'gifts', '{"cardholders":"Supporters","campaigns":"Campaigns","benefits":"Benefits","analytics":"Reports"}'::jsonb, 'giving', 'giving', 'giving'),
		('celebrity', '40000000-0000-4000-8000-000000000006'::uuid, 'b210484b57093ad958ec23cb9bbaeca75898ffcb437988f8a1ba3f821eb2d088', 'Celebrity', 'Creators, public figures, followers, and fan communities.', 'star', 'follower', 'followers', 'benefit', 'benefits', 'purchase', 'purchases', '{"cardholders":"Followers","campaigns":"Drops","benefits":"Benefits","analytics":"Reports","site":"Follower Page","card":"Follower Card"}'::jsonb, 'drops', 'commerce', 'fandom'),
		('church', '40000000-0000-4000-8000-000000000007'::uuid, '9ee0f226957c830c8dced537dc6facf398f8628a19fc20b470117f142f5a6d36', 'Church', 'Congregations, ministries, givers, and faith communities.', 'church', 'giver', 'givers', 'benefit', 'benefits', 'gift', 'gifts', '{"cardholders":"Givers","campaigns":"Campaigns","benefits":"Benefits","analytics":"Reports","site":"Branding","card":"Cards"}'::jsonb, 'giving', 'giving', 'giving'),
		('school', '40000000-0000-4000-8000-000000000008'::uuid, 'f311f13cdaf051bd5deed3ed6a980c5cec3db2b23b63bdd127878c0f7996b7a1', 'School', 'Students, families, alumni, and education communities.', 'graduation_cap', 'supporter', 'supporters', 'benefit', 'benefits', 'activity', 'activity', '{"cardholders":"Supporters","campaigns":"Campaigns","benefits":"Benefits","analytics":"Reports","site":"Enrollment Page","card":"Supporter Card"}'::jsonb, 'community', 'community', 'community'),
		('sports_team', '40000000-0000-4000-8000-000000000009'::uuid, 'eff6c8135ac92e2278d79b9d70e8cdd2b3d9378823311455e44a5793f9fe2806', 'Sports Team', 'Fans, club members, teams, and booster communities.', 'trophy', 'supporter', 'supporters', 'benefit', 'benefits', 'purchase', 'purchases', '{"cardholders":"Supporters","campaigns":"Campaigns","benefits":"Benefits","analytics":"Reports","site":"Supporter Page","card":"Supporter Card"}'::jsonb, 'community', 'community', 'fandom')
)
INSERT INTO "app"."vertical_versions" (
	"id", "vertical_key", "version", "schema_version", "status", "definition",
	"content_hash", "published_at"
)
SELECT
	"id",
	"key",
	1,
	1,
	'published',
	jsonb_build_object(
		'schemaVersion', 1,
		'presentation', jsonb_build_object(
			'label', "label",
			'description', "description",
			'iconKey', "icon_key"
		),
		'terminology', jsonb_build_object(
			'memberSingular', "member_singular",
			'memberPlural', "member_plural",
			'rewardSingular', "reward_singular",
			'rewardPlural', "reward_plural",
			'activitySingular', "activity_singular",
			'activityPlural', "activity_plural"
		),
		'navigationLabels', "navigation_labels",
		'experienceProfiles', jsonb_build_object(
			'campaigns', "campaigns_profile",
			'analytics', "analytics_profile",
			'onboarding', "onboarding_profile"
		),
		'recommendations', jsonb_build_object(
			'featureKeys', jsonb_build_array(),
			'sitePreset', jsonb_build_object('key', 'distributor_general', 'version', 1)
		)
	),
	"content_hash",
	now()
FROM seed;
--> statement-breakpoint
UPDATE "app"."vertical_catalog" catalog
SET "current_published_version_id" = version."id"
FROM "app"."vertical_versions" version
WHERE version."vertical_key" = catalog."key"
	AND version."version" = 1;
--> statement-breakpoint
ALTER TABLE "app"."vertical_catalog"
ADD CONSTRAINT "vertical_catalog_current_version_fk"
FOREIGN KEY ("key", "current_published_version_id")
REFERENCES "app"."vertical_versions" ("vertical_key", "id")
ON DELETE RESTRICT
DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
ALTER TABLE "app"."distributor_profiles" RENAME COLUMN "vertical" TO "vertical_key";
ALTER TABLE "app"."distributor_profiles" ADD COLUMN "vertical_version_id" uuid;
ALTER TABLE "app"."distributor_profiles" ADD COLUMN "legacy_vertical_label" varchar(100);
--> statement-breakpoint
UPDATE "app"."distributor_profiles"
SET
	"legacy_vertical_label" = CASE
		WHEN "vertical_key" IS NULL OR btrim("vertical_key") = '' THEN NULL
		WHEN lower(regexp_replace(btrim("vertical_key"), '[ -]+', '_', 'g')) IN (
			'general', 'retail', 'hospitality', 'membership', 'nonprofit',
			'celebrity', 'church', 'school', 'sports_team'
		) THEN NULL
		ELSE "vertical_key"
	END,
	"vertical_key" = CASE lower(regexp_replace(btrim(coalesce("vertical_key", '')), '[ -]+', '_', 'g'))
		WHEN 'retail' THEN 'retail'
		WHEN 'hospitality' THEN 'hospitality'
		WHEN 'membership' THEN 'membership'
		WHEN 'association' THEN 'membership'
		WHEN 'club' THEN 'membership'
		WHEN 'community' THEN 'membership'
		WHEN 'nonprofit' THEN 'nonprofit'
		WHEN 'non_profit' THEN 'nonprofit'
		WHEN 'celebrity' THEN 'celebrity'
		WHEN 'creator' THEN 'celebrity'
		WHEN 'church' THEN 'church'
		WHEN 'faith' THEN 'church'
		WHEN 'school' THEN 'school'
		WHEN 'education' THEN 'school'
		WHEN 'sports_team' THEN 'sports_team'
		WHEN 'sports' THEN 'sports_team'
		ELSE 'general'
	END;
--> statement-breakpoint
UPDATE "app"."distributor_profiles" profile
SET "vertical_version_id" = catalog."current_published_version_id"
FROM "app"."vertical_catalog" catalog
WHERE catalog."key" = profile."vertical_key";
--> statement-breakpoint
ALTER TABLE "app"."distributor_profiles" ALTER COLUMN "vertical_key" SET NOT NULL;
ALTER TABLE "app"."distributor_profiles" ALTER COLUMN "vertical_version_id" SET NOT NULL;
ALTER TABLE "app"."distributor_profiles" ADD CONSTRAINT "distributor_profiles_vertical_key_vertical_catalog_key_fk" FOREIGN KEY ("vertical_key") REFERENCES "app"."vertical_catalog"("key") ON DELETE restrict ON UPDATE no action;
ALTER TABLE "app"."distributor_profiles" ADD CONSTRAINT "distributor_profiles_vertical_version_fk" FOREIGN KEY ("vertical_key","vertical_version_id") REFERENCES "app"."vertical_versions"("vertical_key","id") ON DELETE restrict ON UPDATE no action;
CREATE INDEX "distributor_profiles_vertical_idx" ON "app"."distributor_profiles" USING btree ("vertical_key","vertical_version_id");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "internal"."validate_distributor_vertical_assignment"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
	assigned_status varchar(24);
	catalog_status varchar(24);
BEGIN
	SELECT version.status, catalog.status
	INTO assigned_status, catalog_status
	FROM app.vertical_versions version
	JOIN app.vertical_catalog catalog ON catalog.key = version.vertical_key
	WHERE version.id = NEW.vertical_version_id
		AND version.vertical_key = NEW.vertical_key;

	IF assigned_status IS NULL OR assigned_status NOT IN ('published', 'superseded') THEN
		RAISE EXCEPTION 'Distributor vertical assignment must reference a published version';
	END IF;

	IF catalog_status <> 'active' THEN
		RAISE EXCEPTION 'Distributor vertical assignment must reference an active vertical';
	END IF;

	RETURN NEW;
END;
$$;
CREATE TRIGGER "validate_distributor_vertical_assignment"
BEFORE INSERT OR UPDATE OF "vertical_key", "vertical_version_id"
ON "app"."distributor_profiles"
FOR EACH ROW EXECUTE FUNCTION "internal"."validate_distributor_vertical_assignment"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "internal"."validate_vertical_catalog_pointer"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
	target_status varchar(24);
BEGIN
	IF NEW.current_published_version_id IS NULL THEN
		RETURN NEW;
	END IF;

	SELECT status
	INTO target_status
	FROM app.vertical_versions
	WHERE id = NEW.current_published_version_id
		AND vertical_key = NEW.key;

	IF target_status IS DISTINCT FROM 'published' THEN
		RAISE EXCEPTION 'Current vertical catalog pointer must reference its published version';
	END IF;

	RETURN NEW;
END;
$$;
CREATE TRIGGER "validate_vertical_catalog_pointer"
BEFORE INSERT OR UPDATE OF "current_published_version_id"
ON "app"."vertical_catalog"
FOR EACH ROW EXECUTE FUNCTION "internal"."validate_vertical_catalog_pointer"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "internal"."protect_published_vertical_version"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
	IF OLD.status IN ('published', 'superseded') AND (
		NEW.id IS DISTINCT FROM OLD.id
		OR NEW.vertical_key IS DISTINCT FROM OLD.vertical_key
		OR NEW.version IS DISTINCT FROM OLD.version
		OR NEW.schema_version IS DISTINCT FROM OLD.schema_version
		OR NEW.definition IS DISTINCT FROM OLD.definition
		OR NEW.content_hash IS DISTINCT FROM OLD.content_hash
		OR NEW.published_at IS DISTINCT FROM OLD.published_at
		OR NEW.published_by_user_id IS DISTINCT FROM OLD.published_by_user_id
		OR NEW.created_at IS DISTINCT FROM OLD.created_at
		OR NEW.created_by_user_id IS DISTINCT FROM OLD.created_by_user_id
		OR NOT (
			NEW.status = OLD.status
			OR (OLD.status = 'published' AND NEW.status = 'superseded')
		)
	) THEN
		RAISE EXCEPTION 'Published vertical versions are immutable';
	END IF;

	RETURN NEW;
END;
$$;
CREATE TRIGGER "protect_published_vertical_version"
BEFORE UPDATE ON "app"."vertical_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."protect_published_vertical_version"();
CREATE TRIGGER "prevent_vertical_version_delete"
BEFORE DELETE ON "app"."vertical_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
ALTER TABLE "app"."vertical_catalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."vertical_catalog" FORCE ROW LEVEL SECURITY;
ALTER TABLE "app"."vertical_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."vertical_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "vertical_catalog_read"
ON "app"."vertical_catalog" FOR SELECT USING (true);
CREATE POLICY "vertical_catalog_platform_write"
ON "app"."vertical_catalog" FOR ALL
USING (
	"internal"."current_user_has_permission"('platform.verticals.manage')
	OR "internal"."current_user_has_permission"('platform.verticals.publish')
)
WITH CHECK (
	"internal"."current_user_has_permission"('platform.verticals.manage')
	OR "internal"."current_user_has_permission"('platform.verticals.publish')
);
CREATE POLICY "vertical_versions_read"
ON "app"."vertical_versions" FOR SELECT
USING (
	"status" <> 'draft'
	OR "internal"."current_user_has_permission"('platform.verticals.read')
);
CREATE POLICY "vertical_versions_platform_insert"
ON "app"."vertical_versions" FOR INSERT
WITH CHECK (
	"internal"."current_user_has_permission"('platform.verticals.manage')
	OR "internal"."current_user_has_permission"('platform.verticals.publish')
);
CREATE POLICY "vertical_versions_platform_update"
ON "app"."vertical_versions" FOR UPDATE
USING (
	"internal"."current_user_has_permission"('platform.verticals.manage')
	OR "internal"."current_user_has_permission"('platform.verticals.publish')
)
WITH CHECK (
	"internal"."current_user_has_permission"('platform.verticals.manage')
	OR "internal"."current_user_has_permission"('platform.verticals.publish')
);
