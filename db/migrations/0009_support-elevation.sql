CREATE TABLE "app"."support_elevation_permissions" (
	"request_id" uuid NOT NULL,
	"permission_key" varchar(160) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_elevation_permissions_pk" PRIMARY KEY("request_id","permission_key")
);
--> statement-breakpoint
CREATE TABLE "app"."support_elevation_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requester_user_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"profile" varchar(32) NOT NULL,
	"status" varchar(24) DEFAULT 'requested' NOT NULL,
	"reason" text NOT NULL,
	"duration_minutes" smallint NOT NULL,
	"assignability_rank" smallint DEFAULT 0 NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_by_user_id" uuid,
	"approved_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"rejected_by_user_id" uuid,
	"rejected_at" timestamp with time zone,
	"revoked_by_user_id" uuid,
	"revoked_at" timestamp with time zone,
	"decision_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "support_elevation_requests_profile_check" CHECK ("app"."support_elevation_requests"."profile" in ('read_only', 'user_support')),
	CONSTRAINT "support_elevation_requests_status_check" CHECK ("app"."support_elevation_requests"."status" in ('requested', 'approved', 'rejected', 'revoked')),
	CONSTRAINT "support_elevation_requests_duration_check" CHECK ("app"."support_elevation_requests"."duration_minutes" between 15 and 240),
	CONSTRAINT "support_elevation_requests_rank_check" CHECK ("app"."support_elevation_requests"."assignability_rank" between 0 and 80),
	CONSTRAINT "support_elevation_requests_approval_shape_check" CHECK (("app"."support_elevation_requests"."status" = 'approved') = ("app"."support_elevation_requests"."approved_by_user_id" is not null and "app"."support_elevation_requests"."approved_at" is not null and "app"."support_elevation_requests"."expires_at" is not null and "app"."support_elevation_requests"."revoked_at" is null)),
	CONSTRAINT "support_elevation_requests_rejection_shape_check" CHECK (("app"."support_elevation_requests"."status" = 'rejected') = ("app"."support_elevation_requests"."rejected_by_user_id" is not null and "app"."support_elevation_requests"."rejected_at" is not null)),
	CONSTRAINT "support_elevation_requests_revocation_shape_check" CHECK (("app"."support_elevation_requests"."status" = 'revoked') = ("app"."support_elevation_requests"."revoked_by_user_id" is not null and "app"."support_elevation_requests"."revoked_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "app"."support_elevation_permissions" ADD CONSTRAINT "support_elevation_permissions_request_id_support_elevation_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "app"."support_elevation_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_permissions" ADD CONSTRAINT "support_elevation_permissions_permission_key_permissions_key_fk" FOREIGN KEY ("permission_key") REFERENCES "app"."permissions"("key") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" ADD CONSTRAINT "support_elevation_requests_requester_user_id_users_id_fk" FOREIGN KEY ("requester_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" ADD CONSTRAINT "support_elevation_requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" ADD CONSTRAINT "support_elevation_requests_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" ADD CONSTRAINT "support_elevation_requests_rejected_by_user_id_users_id_fk" FOREIGN KEY ("rejected_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" ADD CONSTRAINT "support_elevation_requests_revoked_by_user_id_users_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "support_elevation_requests_open_unique" ON "app"."support_elevation_requests" USING btree ("requester_user_id","organization_id") WHERE "app"."support_elevation_requests"."status" = 'requested';--> statement-breakpoint
CREATE INDEX "support_elevation_requests_status_requested_idx" ON "app"."support_elevation_requests" USING btree ("status","requested_at");--> statement-breakpoint
CREATE INDEX "support_elevation_requests_active_lookup_idx" ON "app"."support_elevation_requests" USING btree ("requester_user_id","organization_id","status","expires_at");
--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests"
ADD CONSTRAINT "support_elevation_requests_separate_approver_check"
CHECK ("approved_by_user_id" IS NULL OR "approved_by_user_id" <> "requester_user_id");
--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests"
ADD CONSTRAINT "support_elevation_requests_expiry_window_check"
CHECK ("expires_at" IS NULL OR ("approved_at" IS NOT NULL AND "expires_at" > "approved_at" AND "expires_at" <= "approved_at" + interval '4 hours'));
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_support_elevation_transition"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
	IF OLD.requester_user_id IS DISTINCT FROM NEW.requester_user_id
		OR OLD.organization_id IS DISTINCT FROM NEW.organization_id
		OR OLD.profile IS DISTINCT FROM NEW.profile
		OR OLD.reason IS DISTINCT FROM NEW.reason
		OR OLD.duration_minutes IS DISTINCT FROM NEW.duration_minutes
		OR OLD.assignability_rank IS DISTINCT FROM NEW.assignability_rank
		OR OLD.requested_at IS DISTINCT FROM NEW.requested_at THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'support elevation request identity is immutable';
	END IF;

	IF OLD.status IN ('rejected', 'revoked') AND NEW IS DISTINCT FROM OLD THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'final support elevation requests are immutable';
	END IF;

	IF OLD.status = 'approved' AND NEW.status = 'approved' AND NEW IS DISTINCT FROM OLD THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'approved support elevation grants are immutable';
	END IF;

	IF OLD.status = 'approved' AND NEW.status = 'revoked' AND (
		OLD.approved_by_user_id IS DISTINCT FROM NEW.approved_by_user_id
		OR OLD.approved_at IS DISTINCT FROM NEW.approved_at
		OR OLD.expires_at IS DISTINCT FROM NEW.expires_at
	) THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'revocation cannot rewrite the approved elevation grant';
	END IF;

	IF OLD.status IS DISTINCT FROM NEW.status AND NOT (
		(OLD.status = 'requested' AND NEW.status IN ('approved', 'rejected'))
		OR (OLD.status = 'approved' AND NEW.status = 'revoked')
	) THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'invalid support elevation state transition';
	END IF;
	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "support_elevation_requests_transition"
BEFORE UPDATE ON "app"."support_elevation_requests"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_support_elevation_transition"();
--> statement-breakpoint
CREATE TRIGGER "support_elevation_permissions_immutable"
BEFORE UPDATE OR DELETE ON "app"."support_elevation_permissions"
FOR EACH ROW EXECUTE FUNCTION "app"."reject_transfer_history_mutation"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_support_elevation_permission_insert"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
BEGIN
	IF NOT EXISTS (
		SELECT 1 FROM app.support_elevation_requests request
		WHERE request.id = NEW.request_id AND request.status = 'requested'
	) THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'support elevation permissions can only be snapshotted during approval';
	END IF;
	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "support_elevation_permissions_insert_guard"
BEFORE INSERT ON "app"."support_elevation_permissions"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_support_elevation_permission_insert"();
