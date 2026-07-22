CREATE SCHEMA IF NOT EXISTS "extensions";
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS "btree_gist" WITH SCHEMA "extensions";
--> statement-breakpoint
CREATE SCHEMA "app";
--> statement-breakpoint
CREATE TYPE "app"."organization_relationship_type" AS ENUM('governs');--> statement-breakpoint
CREATE TYPE "app"."organization_type" AS ENUM('partner', 'distributor');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"id_token" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"name" varchar(100),
	"image" text,
	"email_verified" boolean DEFAULT false NOT NULL,
	"role" varchar(20) DEFAULT 'user' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"phone" varchar(20),
	"mcard_cardholder_id" varchar(100),
	"mcard_cardholder_card_id" varchar(100),
	"mcard_access_token" text,
	"mcard_refresh_token" text,
	"mcard_token_expiry" timestamp,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_mcard_cardholder_id_unique" UNIQUE("mcard_cardholder_id")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."distributor_profiles" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"vertical" varchar(100),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid
);
--> statement-breakpoint
CREATE TABLE "app"."organization_relationships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "app"."organization_relationship_type" DEFAULT 'governs' NOT NULL,
	"parent_organization_id" uuid NOT NULL,
	"child_organization_id" uuid NOT NULL,
	"status" varchar(32) DEFAULT 'scheduled' NOT NULL,
	"valid_from" timestamp with time zone NOT NULL,
	"valid_until" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "organization_relationships_status_check" CHECK ("app"."organization_relationships"."status" in ('scheduled', 'active', 'ended', 'cancelled')),
	CONSTRAINT "organization_relationships_distinct_organizations_check" CHECK ("app"."organization_relationships"."parent_organization_id" <> "app"."organization_relationships"."child_organization_id"),
	CONSTRAINT "organization_relationships_valid_period_check" CHECK ("app"."organization_relationships"."valid_until" is null or "app"."organization_relationships"."valid_until" > "app"."organization_relationships"."valid_from"),
	CONSTRAINT "organization_relationships_ended_state_check" CHECK (("app"."organization_relationships"."status" = 'ended') = ("app"."organization_relationships"."ended_at" is not null)),
	CONSTRAINT "organization_relationships_ended_period_check" CHECK ("app"."organization_relationships"."status" <> 'ended' or ("app"."organization_relationships"."valid_until" is not null and "app"."organization_relationships"."ended_at" = "app"."organization_relationships"."valid_until"))
);
--> statement-breakpoint
CREATE TABLE "app"."organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "app"."organization_type" NOT NULL,
	"name" varchar(200) NOT NULL,
	"status" varchar(32) DEFAULT 'active' NOT NULL,
	"time_zone" varchar(64) DEFAULT 'UTC' NOT NULL,
	"default_currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "organizations_status_check" CHECK ("app"."organizations"."status" in ('active', 'suspended', 'archived')),
	CONSTRAINT "organizations_default_currency_check" CHECK ("app"."organizations"."default_currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "organizations_archived_state_check" CHECK (("app"."organizations"."status" = 'archived') = ("app"."organizations"."archived_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."partner_profiles" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"legal_name" varchar(200),
	"support_email" varchar(320),
	"billing_email" varchar(320),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_profiles" ADD CONSTRAINT "distributor_profiles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."organization_relationships" ADD CONSTRAINT "organization_relationships_parent_organization_id_organizations_id_fk" FOREIGN KEY ("parent_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."organization_relationships" ADD CONSTRAINT "organization_relationships_child_organization_id_organizations_id_fk" FOREIGN KEY ("child_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."partner_profiles" ADD CONSTRAINT "partner_profiles_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "organization_relationships_child_lookup_idx" ON "app"."organization_relationships" USING btree ("child_organization_id","type","status","valid_from","valid_until");--> statement-breakpoint
CREATE INDEX "organization_relationships_parent_lookup_idx" ON "app"."organization_relationships" USING btree ("parent_organization_id","type","status","valid_from","valid_until");--> statement-breakpoint
CREATE INDEX "organizations_type_status_idx" ON "app"."organizations" USING btree ("type","status");
--> statement-breakpoint
CREATE FUNCTION "app"."reject_organization_type_change"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
	IF OLD.type IS DISTINCT FROM NEW.type THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'organization type is immutable',
			DETAIL = format('organization %s cannot change from %s to %s', OLD.id, OLD.type, NEW.type);
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "organizations_type_immutable"
BEFORE UPDATE OF "type" ON "app"."organizations"
FOR EACH ROW
EXECUTE FUNCTION "app"."reject_organization_type_change"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_profile_organization_type"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	expected_type app.organization_type;
	actual_type app.organization_type;
BEGIN
	expected_type := CASE TG_TABLE_NAME
		WHEN 'partner_profiles' THEN 'partner'::app.organization_type
		WHEN 'distributor_profiles' THEN 'distributor'::app.organization_type
		ELSE NULL
	END;

	IF expected_type IS NULL THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'profile type enforcement attached to an unsupported table';
	END IF;

	SELECT organization.type
	INTO actual_type
	FROM app.organizations AS organization
	WHERE organization.id = NEW.organization_id;

	-- Let the foreign key report a missing organization with its canonical error.
	IF actual_type IS NULL THEN
		RETURN NEW;
	END IF;

	IF actual_type <> expected_type THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'profile does not match organization type',
			DETAIL = format('organization %s has type %s but %s requires %s', NEW.organization_id, actual_type, TG_TABLE_NAME, expected_type);
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "partner_profiles_organization_type"
BEFORE INSERT OR UPDATE OF "organization_id" ON "app"."partner_profiles"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_profile_organization_type"();
--> statement-breakpoint
CREATE TRIGGER "distributor_profiles_organization_type"
BEFORE INSERT OR UPDATE OF "organization_id" ON "app"."distributor_profiles"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_profile_organization_type"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_governance_relationship_shape"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	parent_type app.organization_type;
	child_type app.organization_type;
BEGIN
	SELECT organization.type
	INTO parent_type
	FROM app.organizations AS organization
	WHERE organization.id = NEW.parent_organization_id;

	SELECT organization.type
	INTO child_type
	FROM app.organizations AS organization
	WHERE organization.id = NEW.child_organization_id;

	-- Let the foreign keys report missing organizations with canonical errors.
	IF parent_type IS NULL OR child_type IS NULL THEN
		RETURN NEW;
	END IF;

	IF NEW.type = 'governs' AND (parent_type <> 'partner' OR child_type <> 'distributor') THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'governance relationships must connect a Partner to a Distributor',
			DETAIL = format('parent %s has type %s; child %s has type %s', NEW.parent_organization_id, parent_type, NEW.child_organization_id, child_type);
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "organization_relationships_shape"
BEFORE INSERT OR UPDATE OF "type", "parent_organization_id", "child_organization_id"
ON "app"."organization_relationships"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_governance_relationship_shape"();
--> statement-breakpoint
CREATE FUNCTION "app"."reject_governance_identity_change"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
	IF OLD.type IS DISTINCT FROM NEW.type
		OR OLD.parent_organization_id IS DISTINCT FROM NEW.parent_organization_id
		OR OLD.child_organization_id IS DISTINCT FROM NEW.child_organization_id THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'governance relationship identity is immutable';
	END IF;

	IF OLD.valid_from IS DISTINCT FROM NEW.valid_from
		AND NOT (OLD.status = 'scheduled' AND NEW.status = 'scheduled') THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'effective start of non-scheduled governance is immutable';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "organization_relationships_identity_immutable"
BEFORE UPDATE OF "type", "parent_organization_id", "child_organization_id", "valid_from"
ON "app"."organization_relationships"
FOR EACH ROW
EXECUTE FUNCTION "app"."reject_governance_identity_change"();
--> statement-breakpoint
ALTER TABLE "app"."organization_relationships"
ADD CONSTRAINT "organization_relationships_no_overlapping_active_governance"
EXCLUDE USING gist (
	"child_organization_id" extensions.gist_uuid_ops WITH =,
	tstzrange("valid_from", COALESCE("valid_until", 'infinity'::timestamptz), '[)') WITH &&
)
WHERE ("type" = 'governs' AND "status" = 'active');
