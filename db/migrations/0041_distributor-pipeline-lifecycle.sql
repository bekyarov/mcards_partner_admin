ALTER TABLE "app"."distributor_launches"
ADD COLUMN "suspended_from_state" varchar(32);
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches"
ADD COLUMN "suspension_source" varchar(24);
--> statement-breakpoint
UPDATE "app"."distributor_launches"
SET
  "suspended_from_state" = CASE
    WHEN "active_mapping_set_id" IS NOT NULL THEN 'live'
    ELSE 'mapping_required'
  END,
  "suspension_source" = 'provider'
WHERE "state" = 'suspended';
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches"
DROP CONSTRAINT "distributor_launches_suspended_state_check";
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches"
ADD CONSTRAINT "distributor_launches_suspended_state_check"
CHECK (
  ("state" = 'suspended') = (
    "suspended_at" IS NOT NULL
    AND "suspended_by_user_id" IS NOT NULL
    AND "suspended_from_state" IS NOT NULL
    AND "suspension_source" IS NOT NULL
  )
);
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches"
ADD CONSTRAINT "distributor_launches_suspended_from_state_check"
CHECK (
  "suspended_from_state" IS NULL
  OR "suspended_from_state" IN (
    'draft',
    'mapping_required',
    'validating',
    'ready',
    'live',
    'mapping_error',
    'archived'
  )
);
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches"
ADD CONSTRAINT "distributor_launches_suspension_source_check"
CHECK (
  "suspension_source" IS NULL
  OR "suspension_source" IN ('agency', 'provider')
);
--> statement-breakpoint
DROP POLICY "invitations_select_context" ON "app"."invitations";
--> statement-breakpoint
CREATE POLICY "invitations_select_context"
ON "app"."invitations" FOR SELECT
USING (
  "organization_id" = "app"."current_organization_id"()
  OR "token_hash" = "app"."current_invitation_token_hash"()
  OR "id" = "app"."current_worker_invitation_id"()
  OR "internal"."current_user_can_access_distributor"("organization_id")
);
--> statement-breakpoint
CREATE POLICY "distributor_launches_partner_suspend_update"
ON "app"."distributor_launches" FOR UPDATE
USING (
  "internal"."current_user_has_permission"('partner.distributors.suspend')
  AND "internal"."current_user_can_access_distributor"("distributor_organization_id")
)
WITH CHECK (
  "internal"."current_user_has_permission"('partner.distributors.suspend')
  AND "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
--> statement-breakpoint
CREATE POLICY "distributor_launch_events_partner_suspend_insert"
ON "app"."distributor_launch_events" FOR INSERT
WITH CHECK (
  "internal"."current_user_has_permission"('partner.distributors.suspend')
  AND "internal"."current_user_can_access_distributor"("distributor_organization_id")
);
