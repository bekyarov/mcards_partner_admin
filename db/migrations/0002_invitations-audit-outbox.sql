CREATE SCHEMA "internal";
--> statement-breakpoint
CREATE TABLE "app"."invitation_batch_row_distributors" (
	"batch_row_id" uuid NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	CONSTRAINT "invitation_batch_row_distributors_pk" PRIMARY KEY("batch_row_id","distributor_organization_id")
);
--> statement-breakpoint
CREATE TABLE "app"."invitation_batch_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"row_number" integer NOT NULL,
	"client_row_id" varchar(100) NOT NULL,
	"raw_email" varchar(500) NOT NULL,
	"normalized_email" varchar(320),
	"resolved_user_id" uuid,
	"role_template_id" uuid,
	"access_scope_type" varchar(32),
	"expires_at" timestamp with time zone,
	"preflight_status" varchar(40) NOT NULL,
	"decision" varchar(16),
	"result_status" varchar(16) DEFAULT 'pending' NOT NULL,
	"invitation_id" uuid,
	"error_code" varchar(100),
	"error_detail" varchar(500),
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitation_batch_rows_number_unique" UNIQUE("batch_id","row_number"),
	CONSTRAINT "invitation_batch_rows_client_id_unique" UNIQUE("batch_id","client_row_id"),
	CONSTRAINT "invitation_batch_rows_number_check" CHECK ("app"."invitation_batch_rows"."row_number" > 0),
	CONSTRAINT "invitation_batch_rows_preflight_status_check" CHECK ("app"."invitation_batch_rows"."preflight_status" in ('ready_new_user', 'ready_existing_user', 'pending_invitation', 'existing_member', 'invalid', 'unauthorized', 'relationship_invalid', 'duplicate_in_batch')),
	CONSTRAINT "invitation_batch_rows_decision_check" CHECK ("app"."invitation_batch_rows"."decision" is null or "app"."invitation_batch_rows"."decision" in ('invite', 'keep', 'resend', 'replace', 'skip')),
	CONSTRAINT "invitation_batch_rows_result_status_check" CHECK ("app"."invitation_batch_rows"."result_status" in ('pending', 'created', 'resent', 'skipped', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "app"."invitation_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"requested_by_user_id" uuid NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"source" varchar(16) NOT NULL,
	"duplicate_policy" varchar(32) DEFAULT 'keep_first' NOT NULL,
	"idempotency_key" varchar(200) NOT NULL,
	"total_rows" integer DEFAULT 0 NOT NULL,
	"created_count" integer DEFAULT 0 NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL,
	"failed_count" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"preflight_expires_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "invitation_batches_idempotency_unique" UNIQUE("organization_id","requested_by_user_id","idempotency_key"),
	CONSTRAINT "invitation_batches_status_check" CHECK ("app"."invitation_batches"."status" in ('draft', 'preflighted', 'submitting', 'completed', 'partially_completed', 'failed')),
	CONSTRAINT "invitation_batches_source_check" CHECK ("app"."invitation_batches"."source" in ('paste', 'csv')),
	CONSTRAINT "invitation_batches_duplicate_policy_check" CHECK ("app"."invitation_batches"."duplicate_policy" in ('keep_first')),
	CONSTRAINT "invitation_batches_counts_check" CHECK ("app"."invitation_batches"."total_rows" >= 0 and "app"."invitation_batches"."created_count" >= 0 and "app"."invitation_batches"."skipped_count" >= 0 and "app"."invitation_batches"."failed_count" >= 0 and ("app"."invitation_batches"."created_count" + "app"."invitation_batches"."skipped_count" + "app"."invitation_batches"."failed_count") <= "app"."invitation_batches"."total_rows")
);
--> statement-breakpoint
CREATE TABLE "app"."invitation_scope_distributors" (
	"invitation_id" uuid NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitation_scope_distributors_pk" PRIMARY KEY("invitation_id","distributor_organization_id")
);
--> statement-breakpoint
CREATE TABLE "app"."invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid,
	"organization_id" uuid NOT NULL,
	"normalized_email" varchar(320) NOT NULL,
	"invited_user_id" uuid,
	"role_template_id" uuid NOT NULL,
	"access_scope_type" varchar(32) NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"token_version" integer DEFAULT 1 NOT NULL,
	"token_key_version" integer NOT NULL,
	"status" varchar(32) DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"invited_by_user_id" uuid NOT NULL,
	"superseded_invitation_id" uuid,
	"accepted_membership_id" uuid,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoked_by_user_id" uuid,
	"expired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "invitations_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invitations_status_check" CHECK ("app"."invitations"."status" in ('pending', 'accepted', 'revoked', 'expired')),
	CONSTRAINT "invitations_access_scope_type_check" CHECK ("app"."invitations"."access_scope_type" in ('organization_only', 'all_governed', 'selected_distributors')),
	CONSTRAINT "invitations_normalized_email_check" CHECK ("app"."invitations"."normalized_email" = lower(btrim("app"."invitations"."normalized_email")) and "app"."invitations"."normalized_email" ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
	CONSTRAINT "invitations_token_hash_check" CHECK ("app"."invitations"."token_hash" ~ '^[0-9a-f]{64}$' and "app"."invitations"."token_version" > 0 and "app"."invitations"."token_key_version" > 0),
	CONSTRAINT "invitations_accepted_state_check" CHECK (("app"."invitations"."status" = 'accepted') = ("app"."invitations"."accepted_at" is not null and "app"."invitations"."accepted_membership_id" is not null)),
	CONSTRAINT "invitations_revoked_state_check" CHECK (("app"."invitations"."status" = 'revoked') = ("app"."invitations"."revoked_at" is not null)),
	CONSTRAINT "invitations_expired_state_check" CHECK (("app"."invitations"."status" = 'expired') = ("app"."invitations"."expired_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "internal"."audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_type" varchar(16) NOT NULL,
	"actor_user_id" uuid,
	"selected_organization_id" uuid,
	"access_path" varchar(16) NOT NULL,
	"inherited_partner_organization_id" uuid,
	"target_type" varchar(100) NOT NULL,
	"target_id" varchar(200) NOT NULL,
	"action" varchar(160) NOT NULL,
	"request_id" uuid NOT NULL,
	"before_metadata" jsonb,
	"after_metadata" jsonb,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_events_actor_type_check" CHECK ("internal"."audit_events"."actor_type" in ('user', 'system', 'worker', 'support')),
	CONSTRAINT "audit_events_access_path_check" CHECK ("internal"."audit_events"."access_path" in ('direct', 'inherited', 'platform', 'system')),
	CONSTRAINT "audit_events_actor_user_check" CHECK (("internal"."audit_events"."actor_type" in ('user', 'support')) = ("internal"."audit_events"."actor_user_id" is not null)),
	CONSTRAINT "audit_events_inherited_partner_check" CHECK (("internal"."audit_events"."access_path" = 'inherited') = ("internal"."audit_events"."inherited_partner_organization_id" is not null)),
	CONSTRAINT "audit_events_action_format_check" CHECK ("internal"."audit_events"."action" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$')
);
--> statement-breakpoint
CREATE TABLE "internal"."job_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"attempt_number" integer NOT NULL,
	"worker_id" varchar(160) NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"outcome" varchar(24),
	"error_code" varchar(100),
	"error_detail" varchar(500),
	CONSTRAINT "job_attempts_job_number_unique" UNIQUE("job_id","attempt_number"),
	CONSTRAINT "job_attempts_number_check" CHECK ("internal"."job_attempts"."attempt_number" > 0),
	CONSTRAINT "job_attempts_outcome_check" CHECK ("internal"."job_attempts"."outcome" is null or "internal"."job_attempts"."outcome" in ('succeeded', 'retry_scheduled', 'dead_letter')),
	CONSTRAINT "job_attempts_completion_check" CHECK (("internal"."job_attempts"."completed_at" is null) = ("internal"."job_attempts"."outcome" is null))
);
--> statement-breakpoint
CREATE TABLE "internal"."outbox_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" varchar(160) NOT NULL,
	"schema_version" smallint NOT NULL,
	"aggregate_type" varchar(100) NOT NULL,
	"aggregate_id" varchar(200) NOT NULL,
	"organization_id" uuid,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"payload_hash" varchar(64) NOT NULL,
	"idempotency_key" varchar(240) NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"priority" smallint DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_owner" varchar(160),
	"lease_expires_at" timestamp with time zone,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 10 NOT NULL,
	"last_error_code" varchar(100),
	"last_error_detail" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "outbox_jobs_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "outbox_jobs_type_format_check" CHECK ("internal"."outbox_jobs"."type" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
	CONSTRAINT "outbox_jobs_schema_version_check" CHECK ("internal"."outbox_jobs"."schema_version" > 0),
	CONSTRAINT "outbox_jobs_payload_hash_check" CHECK ("internal"."outbox_jobs"."payload_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "outbox_jobs_status_check" CHECK ("internal"."outbox_jobs"."status" in ('pending', 'processing', 'succeeded', 'dead_letter', 'cancelled')),
	CONSTRAINT "outbox_jobs_attempts_check" CHECK ("internal"."outbox_jobs"."attempt_count" >= 0 and "internal"."outbox_jobs"."max_attempts" > 0 and "internal"."outbox_jobs"."attempt_count" <= "internal"."outbox_jobs"."max_attempts"),
	CONSTRAINT "outbox_jobs_lease_check" CHECK (("internal"."outbox_jobs"."lease_owner" is null) = ("internal"."outbox_jobs"."lease_expires_at" is null)),
	CONSTRAINT "outbox_jobs_completion_check" CHECK (("internal"."outbox_jobs"."status" in ('succeeded', 'dead_letter', 'cancelled')) = ("internal"."outbox_jobs"."completed_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "internal"."idempotency_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" uuid,
	"organization_id" uuid,
	"operation" varchar(160) NOT NULL,
	"key" varchar(200) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"state" varchar(20) DEFAULT 'in_progress' NOT NULL,
	"response_status" smallint,
	"response_envelope" jsonb,
	"resource_type" varchar(100),
	"resource_id" varchar(200),
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "idempotency_keys_scope_operation_key_unique" UNIQUE NULLS NOT DISTINCT("actor_user_id","organization_id","operation","key"),
	CONSTRAINT "idempotency_keys_operation_format_check" CHECK ("internal"."idempotency_keys"."operation" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
	CONSTRAINT "idempotency_keys_request_hash_check" CHECK ("internal"."idempotency_keys"."request_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "idempotency_keys_state_check" CHECK ("internal"."idempotency_keys"."state" in ('in_progress', 'completed', 'failed')),
	CONSTRAINT "idempotency_keys_completion_check" CHECK (("internal"."idempotency_keys"."state" = 'in_progress') = ("internal"."idempotency_keys"."completed_at" is null)),
	CONSTRAINT "idempotency_keys_response_status_check" CHECK ("internal"."idempotency_keys"."response_status" is null or ("internal"."idempotency_keys"."response_status" >= 100 and "internal"."idempotency_keys"."response_status" <= 599)),
	CONSTRAINT "idempotency_keys_resource_shape_check" CHECK (("internal"."idempotency_keys"."resource_type" is null) = ("internal"."idempotency_keys"."resource_id" is null))
);
--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_row_distributors" ADD CONSTRAINT "invitation_batch_row_distributors_batch_row_id_invitation_batch_rows_id_fk" FOREIGN KEY ("batch_row_id") REFERENCES "app"."invitation_batch_rows"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_row_distributors" ADD CONSTRAINT "invitation_batch_row_distributors_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_rows" ADD CONSTRAINT "invitation_batch_rows_batch_id_invitation_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "app"."invitation_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_rows" ADD CONSTRAINT "invitation_batch_rows_resolved_user_id_users_id_fk" FOREIGN KEY ("resolved_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_rows" ADD CONSTRAINT "invitation_batch_rows_role_template_id_role_templates_id_fk" FOREIGN KEY ("role_template_id") REFERENCES "app"."role_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_rows" ADD CONSTRAINT "invitation_batch_rows_invitation_id_invitations_id_fk" FOREIGN KEY ("invitation_id") REFERENCES "app"."invitations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_batches" ADD CONSTRAINT "invitation_batches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_batches" ADD CONSTRAINT "invitation_batches_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_scope_distributors" ADD CONSTRAINT "invitation_scope_distributors_invitation_id_invitations_id_fk" FOREIGN KEY ("invitation_id") REFERENCES "app"."invitations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_scope_distributors" ADD CONSTRAINT "invitation_scope_distributors_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_batch_id_invitation_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "app"."invitation_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_invited_user_id_users_id_fk" FOREIGN KEY ("invited_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_role_template_id_role_templates_id_fk" FOREIGN KEY ("role_template_id") REFERENCES "app"."role_templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_accepted_membership_id_organization_memberships_id_fk" FOREIGN KEY ("accepted_membership_id") REFERENCES "app"."organization_memberships"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_revoked_by_user_id_users_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_superseded_invitation_id_fk" FOREIGN KEY ("superseded_invitation_id") REFERENCES "app"."invitations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."job_attempts" ADD CONSTRAINT "job_attempts_job_id_outbox_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "internal"."outbox_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "invitation_batch_rows_invitation_unique" ON "app"."invitation_batch_rows" USING btree ("invitation_id") WHERE "app"."invitation_batch_rows"."invitation_id" is not null;--> statement-breakpoint
CREATE INDEX "invitation_batch_rows_batch_result_idx" ON "app"."invitation_batch_rows" USING btree ("batch_id","result_status","row_number");--> statement-breakpoint
CREATE INDEX "invitation_batches_organization_created_idx" ON "app"."invitation_batches" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "invitation_scope_distributors_distributor_idx" ON "app"."invitation_scope_distributors" USING btree ("distributor_organization_id","invitation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_pending_email_unique" ON "app"."invitations" USING btree ("organization_id","normalized_email") WHERE "app"."invitations"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_accepted_membership_unique" ON "app"."invitations" USING btree ("accepted_membership_id") WHERE "app"."invitations"."accepted_membership_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_superseded_invitation_unique" ON "app"."invitations" USING btree ("superseded_invitation_id") WHERE "app"."invitations"."superseded_invitation_id" is not null;--> statement-breakpoint
CREATE INDEX "invitations_user_status_idx" ON "app"."invitations" USING btree ("invited_user_id","status");--> statement-breakpoint
CREATE INDEX "invitations_expiry_idx" ON "app"."invitations" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "audit_events_organization_occurred_idx" ON "internal"."audit_events" USING btree ("selected_organization_id","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_events_actor_occurred_idx" ON "internal"."audit_events" USING btree ("actor_user_id","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_events_target_occurred_idx" ON "internal"."audit_events" USING btree ("target_type","target_id","occurred_at");--> statement-breakpoint
CREATE INDEX "audit_events_request_idx" ON "internal"."audit_events" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "job_attempts_job_started_idx" ON "internal"."job_attempts" USING btree ("job_id","started_at");--> statement-breakpoint
CREATE INDEX "outbox_jobs_claim_idx" ON "internal"."outbox_jobs" USING btree ("status","priority","available_at","created_at");--> statement-breakpoint
CREATE INDEX "outbox_jobs_lease_recovery_idx" ON "internal"."outbox_jobs" USING btree ("status","lease_expires_at");--> statement-breakpoint
CREATE INDEX "outbox_jobs_aggregate_idx" ON "internal"."outbox_jobs" USING btree ("aggregate_type","aggregate_id");--> statement-breakpoint
CREATE INDEX "idempotency_keys_expiry_idx" ON "internal"."idempotency_keys" USING btree ("expires_at");
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_invitation_shape"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	organization_type app.organization_type;
	role_scope_type varchar(32);
	role_key varchar(100);
	role_owner_organization_id uuid;
	role_archived_at timestamptz;
	superseded_organization_id uuid;
	superseded_email varchar(320);
	superseded_status varchar(32);
BEGIN
	SELECT organization.type INTO organization_type
	FROM app.organizations AS organization
	WHERE organization.id = NEW.organization_id;

	SELECT role.scope_type, role.key, role.owner_organization_id, role.archived_at
	INTO role_scope_type, role_key, role_owner_organization_id, role_archived_at
	FROM app.role_templates AS role
	WHERE role.id = NEW.role_template_id;

	IF organization_type IS NULL OR role_scope_type IS NULL THEN
		RETURN NEW;
	END IF;

	IF role_archived_at IS NOT NULL
		OR role_scope_type <> organization_type::text
		OR (role_owner_organization_id IS NOT NULL AND role_owner_organization_id <> NEW.organization_id) THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'invitation role is incompatible with its organization';
	END IF;

	IF organization_type = 'distributor' AND NEW.access_scope_type <> 'organization_only' THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'Distributor invitations require organization_only scope';
	END IF;

	IF role_key = 'partner_owner' AND NEW.access_scope_type <> 'all_governed' THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'Partner Owner invitations require all_governed scope';
	END IF;

	IF NEW.superseded_invitation_id IS NOT NULL THEN
		SELECT invitation.organization_id, invitation.normalized_email, invitation.status
		INTO superseded_organization_id, superseded_email, superseded_status
		FROM app.invitations AS invitation
		WHERE invitation.id = NEW.superseded_invitation_id;

		IF superseded_organization_id IS NULL THEN
			RETURN NEW;
		END IF;

		IF superseded_status <> 'revoked'
			OR superseded_organization_id <> NEW.organization_id
			OR superseded_email <> NEW.normalized_email THEN
			RAISE EXCEPTION USING
				ERRCODE = 'check_violation',
				MESSAGE = 'replacement invitation must supersede a revoked invitation for the same organization and email';
		END IF;
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "invitations_shape"
BEFORE INSERT OR UPDATE OF "organization_id", "role_template_id", "access_scope_type", "superseded_invitation_id"
ON "app"."invitations"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_invitation_shape"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_invitation_scope_distributor"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	inviting_organization_id uuid;
	inviting_organization_type app.organization_type;
	invitation_scope_type varchar(32);
	distributor_type app.organization_type;
BEGIN
	SELECT invitation.organization_id, organization.type, invitation.access_scope_type
	INTO inviting_organization_id, inviting_organization_type, invitation_scope_type
	FROM app.invitations AS invitation
	JOIN app.organizations AS organization ON organization.id = invitation.organization_id
	WHERE invitation.id = NEW.invitation_id;

	SELECT organization.type INTO distributor_type
	FROM app.organizations AS organization
	WHERE organization.id = NEW.distributor_organization_id;

	IF inviting_organization_type IS NULL OR distributor_type IS NULL THEN
		RETURN NEW;
	END IF;

	IF inviting_organization_type <> 'partner'
		OR invitation_scope_type <> 'selected_distributors'
		OR distributor_type <> 'distributor' THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'invitation selected scope must connect a Partner invitation to a Distributor';
	END IF;

	IF NOT EXISTS (
		SELECT 1 FROM app.organization_relationships AS governance
		WHERE governance.type = 'governs'
			AND governance.status = 'active'
			AND governance.parent_organization_id = inviting_organization_id
			AND governance.child_organization_id = NEW.distributor_organization_id
			AND governance.valid_from <= current_timestamp
			AND (governance.valid_until IS NULL OR governance.valid_until > current_timestamp)
	) THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'invitation Distributor scope is outside current governance';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "invitation_scope_distributors_compatibility"
BEFORE INSERT OR UPDATE OF "invitation_id", "distributor_organization_id"
ON "app"."invitation_scope_distributors"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_invitation_scope_distributor"();
--> statement-breakpoint
CREATE FUNCTION "app"."validate_invitation_scope_complete"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	target_invitation_id uuid;
	target_scope_type varchar(32);
	selected_count integer;
BEGIN
	IF TG_TABLE_NAME = 'invitations' THEN
		target_invitation_id := COALESCE(NEW.id, OLD.id);
	ELSE
		target_invitation_id := COALESCE(NEW.invitation_id, OLD.invitation_id);
	END IF;

	SELECT invitation.access_scope_type INTO target_scope_type
	FROM app.invitations AS invitation
	WHERE invitation.id = target_invitation_id;

	IF target_scope_type IS NULL THEN
		RETURN NULL;
	END IF;

	SELECT count(*) INTO selected_count
	FROM app.invitation_scope_distributors AS selected
	WHERE selected.invitation_id = target_invitation_id;

	IF (target_scope_type = 'selected_distributors' AND selected_count = 0)
		OR (target_scope_type <> 'selected_distributors' AND selected_count <> 0) THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'invitation scope selection is incomplete or inconsistent';
	END IF;

	RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "invitations_scope_complete"
AFTER INSERT OR UPDATE ON "app"."invitations"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "app"."validate_invitation_scope_complete"();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "invitation_scope_rows_complete"
AFTER INSERT OR UPDATE OR DELETE ON "app"."invitation_scope_distributors"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "app"."validate_invitation_scope_complete"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_invitation_lifecycle"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, app
AS $$
DECLARE
	accepted_user_id uuid;
	accepted_organization_id uuid;
	accepted_scope_type varchar(32);
BEGIN
	IF OLD.status <> 'pending' THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'terminal invitation records are immutable';
	END IF;

	IF OLD.organization_id IS DISTINCT FROM NEW.organization_id
		OR OLD.normalized_email IS DISTINCT FROM NEW.normalized_email
		OR OLD.role_template_id IS DISTINCT FROM NEW.role_template_id
		OR OLD.access_scope_type IS DISTINCT FROM NEW.access_scope_type
		OR OLD.batch_id IS DISTINCT FROM NEW.batch_id
		OR OLD.superseded_invitation_id IS DISTINCT FROM NEW.superseded_invitation_id
		OR OLD.invited_by_user_id IS DISTINCT FROM NEW.invited_by_user_id THEN
		RAISE EXCEPTION USING
			ERRCODE = 'check_violation',
			MESSAGE = 'invitation identity, role, and scope are immutable; replace the invitation instead';
	END IF;

	IF NEW.status NOT IN ('pending', 'accepted', 'revoked', 'expired') THEN
		RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'invalid invitation transition';
	END IF;

	IF OLD.token_hash IS DISTINCT FROM NEW.token_hash
		OR OLD.token_key_version IS DISTINCT FROM NEW.token_key_version THEN
		IF NEW.status <> 'pending' OR NEW.token_version <> OLD.token_version + 1 THEN
			RAISE EXCEPTION USING
				ERRCODE = 'check_violation',
				MESSAGE = 'token rotation requires a pending invitation and the next token version';
		END IF;
	ELSIF OLD.token_version IS DISTINCT FROM NEW.token_version THEN
		RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'token version changed without token rotation';
	END IF;

	IF NEW.status = 'accepted' THEN
		SELECT membership.user_id, membership.organization_id, access_scope.scope_type
		INTO accepted_user_id, accepted_organization_id, accepted_scope_type
		FROM app.organization_memberships AS membership
		JOIN app.membership_access_scopes AS access_scope ON access_scope.membership_id = membership.id
		WHERE membership.id = NEW.accepted_membership_id;

		IF accepted_user_id IS NULL
			OR accepted_user_id <> NEW.invited_user_id
			OR accepted_organization_id <> NEW.organization_id
			OR accepted_scope_type <> NEW.access_scope_type
			OR NOT EXISTS (
				SELECT 1 FROM app.membership_roles AS membership_role
				WHERE membership_role.membership_id = NEW.accepted_membership_id
					AND membership_role.role_template_id = NEW.role_template_id
			)
			OR EXISTS (
				(SELECT selected.distributor_organization_id
				 FROM app.invitation_scope_distributors AS selected
				 WHERE selected.invitation_id = NEW.id)
				EXCEPT
				(SELECT selected.distributor_organization_id
				 FROM app.membership_scope_distributors AS selected
				 WHERE selected.membership_id = NEW.accepted_membership_id)
			)
			OR EXISTS (
				(SELECT selected.distributor_organization_id
				 FROM app.membership_scope_distributors AS selected
				 WHERE selected.membership_id = NEW.accepted_membership_id)
				EXCEPT
				(SELECT selected.distributor_organization_id
				 FROM app.invitation_scope_distributors AS selected
				 WHERE selected.invitation_id = NEW.id)
			) THEN
			RAISE EXCEPTION USING
				ERRCODE = 'check_violation',
				MESSAGE = 'accepted membership does not match invitation identity, organization, role, and scope';
		END IF;
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "invitations_lifecycle"
BEFORE UPDATE ON "app"."invitations"
FOR EACH ROW
EXECUTE FUNCTION "app"."enforce_invitation_lifecycle"();
--> statement-breakpoint
CREATE FUNCTION "internal"."reject_audit_event_mutation"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, internal
AS $$
BEGIN
	RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'audit events are append-only';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "audit_events_append_only"
BEFORE UPDATE OR DELETE ON "internal"."audit_events"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_audit_event_mutation"();
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_outbox_envelope_immutable"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, internal
AS $$
BEGIN
	IF OLD.type IS DISTINCT FROM NEW.type
		OR OLD.schema_version IS DISTINCT FROM NEW.schema_version
		OR OLD.aggregate_type IS DISTINCT FROM NEW.aggregate_type
		OR OLD.aggregate_id IS DISTINCT FROM NEW.aggregate_id
		OR OLD.organization_id IS DISTINCT FROM NEW.organization_id
		OR OLD.payload IS DISTINCT FROM NEW.payload
		OR OLD.payload_hash IS DISTINCT FROM NEW.payload_hash
		OR OLD.idempotency_key IS DISTINCT FROM NEW.idempotency_key
		OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN
		RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'outbox job envelope is immutable';
	END IF;
	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "outbox_jobs_envelope_immutable"
BEFORE UPDATE ON "internal"."outbox_jobs"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_outbox_envelope_immutable"();
--> statement-breakpoint
CREATE FUNCTION "internal"."enforce_idempotency_record_lifecycle"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, internal
AS $$
BEGIN
	IF OLD.actor_user_id IS DISTINCT FROM NEW.actor_user_id
		OR OLD.organization_id IS DISTINCT FROM NEW.organization_id
		OR OLD.operation IS DISTINCT FROM NEW.operation
		OR OLD.key IS DISTINCT FROM NEW.key
		OR OLD.request_hash IS DISTINCT FROM NEW.request_hash
		OR OLD.expires_at IS DISTINCT FROM NEW.expires_at
		OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN
		RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'idempotency identity and request hash are immutable';
	END IF;

	IF OLD.state <> 'in_progress' THEN
		RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'completed idempotency records are immutable';
	END IF;

	IF NEW.state NOT IN ('completed', 'failed') THEN
		RAISE EXCEPTION USING ERRCODE = 'check_violation', MESSAGE = 'idempotency records can only transition to a terminal state';
	END IF;

	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "idempotency_keys_lifecycle"
BEFORE UPDATE ON "internal"."idempotency_keys"
FOR EACH ROW EXECUTE FUNCTION "internal"."enforce_idempotency_record_lifecycle"();
