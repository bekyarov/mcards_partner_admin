CREATE UNIQUE INDEX "organization_memberships_non_ended_unique"
ON "app"."organization_memberships" USING btree ("user_id", "organization_id")
WHERE "status" <> 'ended';
--> statement-breakpoint
CREATE FUNCTION "app"."current_user_id"()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;
--> statement-breakpoint
CREATE FUNCTION "app"."current_organization_id"()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT nullif(current_setting('app.selected_organization_id', true), '')::uuid
$$;
--> statement-breakpoint
CREATE FUNCTION "app"."current_invitation_token_hash"()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT nullif(current_setting('app.invitation_token_hash', true), '')
$$;
--> statement-breakpoint
CREATE FUNCTION "app"."current_worker_invitation_id"()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT nullif(current_setting('app.worker_invitation_id', true), '')::uuid
$$;
--> statement-breakpoint
ALTER TABLE "app"."organization_memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."organization_memberships" FORCE ROW LEVEL SECURITY;
CREATE POLICY "organization_memberships_select_context"
ON "app"."organization_memberships" FOR SELECT
USING (
  "user_id" = "app"."current_user_id"()
  OR "organization_id" = "app"."current_organization_id"()
);
CREATE POLICY "organization_memberships_insert_context"
ON "app"."organization_memberships" FOR INSERT
WITH CHECK ("organization_id" = "app"."current_organization_id"());
CREATE POLICY "organization_memberships_update_context"
ON "app"."organization_memberships" FOR UPDATE
USING ("organization_id" = "app"."current_organization_id"())
WITH CHECK ("organization_id" = "app"."current_organization_id"());
--> statement-breakpoint
ALTER TABLE "app"."membership_roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."membership_roles" FORCE ROW LEVEL SECURITY;
CREATE POLICY "membership_roles_select_context"
ON "app"."membership_roles" FOR SELECT
USING (EXISTS (
  SELECT 1 FROM "app"."organization_memberships" membership
  WHERE membership."id" = "membership_roles"."membership_id"
));
CREATE POLICY "membership_roles_insert_context"
ON "app"."membership_roles" FOR INSERT
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."organization_memberships" membership
  WHERE membership."id" = "membership_roles"."membership_id"
    AND membership."organization_id" = "app"."current_organization_id"()
));
CREATE POLICY "membership_roles_delete_context"
ON "app"."membership_roles" FOR DELETE
USING (EXISTS (
  SELECT 1 FROM "app"."organization_memberships" membership
  WHERE membership."id" = "membership_roles"."membership_id"
    AND membership."organization_id" = "app"."current_organization_id"()
));
--> statement-breakpoint
ALTER TABLE "app"."membership_access_scopes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."membership_access_scopes" FORCE ROW LEVEL SECURITY;
CREATE POLICY "membership_access_scopes_select_context"
ON "app"."membership_access_scopes" FOR SELECT
USING (EXISTS (
  SELECT 1 FROM "app"."organization_memberships" membership
  WHERE membership."id" = "membership_access_scopes"."membership_id"
));
CREATE POLICY "membership_access_scopes_write_context"
ON "app"."membership_access_scopes" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."organization_memberships" membership
  WHERE membership."id" = "membership_access_scopes"."membership_id"
    AND membership."organization_id" = "app"."current_organization_id"()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."organization_memberships" membership
  WHERE membership."id" = "membership_access_scopes"."membership_id"
    AND membership."organization_id" = "app"."current_organization_id"()
));
--> statement-breakpoint
ALTER TABLE "app"."membership_scope_distributors" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."membership_scope_distributors" FORCE ROW LEVEL SECURITY;
CREATE POLICY "membership_scope_distributors_select_context"
ON "app"."membership_scope_distributors" FOR SELECT
USING (EXISTS (
  SELECT 1 FROM "app"."organization_memberships" membership
  WHERE membership."id" = "membership_scope_distributors"."membership_id"
));
CREATE POLICY "membership_scope_distributors_write_context"
ON "app"."membership_scope_distributors" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."organization_memberships" membership
  WHERE membership."id" = "membership_scope_distributors"."membership_id"
    AND membership."organization_id" = "app"."current_organization_id"()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."organization_memberships" membership
  WHERE membership."id" = "membership_scope_distributors"."membership_id"
    AND membership."organization_id" = "app"."current_organization_id"()
));
--> statement-breakpoint
ALTER TABLE "app"."invitations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."invitations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "invitations_select_context"
ON "app"."invitations" FOR SELECT
USING (
  "organization_id" = "app"."current_organization_id"()
  OR "token_hash" = "app"."current_invitation_token_hash"()
  OR "id" = "app"."current_worker_invitation_id"()
);
CREATE POLICY "invitations_insert_context"
ON "app"."invitations" FOR INSERT
WITH CHECK ("organization_id" = "app"."current_organization_id"());
CREATE POLICY "invitations_update_context"
ON "app"."invitations" FOR UPDATE
USING (
  "organization_id" = "app"."current_organization_id"()
  OR "token_hash" = "app"."current_invitation_token_hash"()
)
WITH CHECK ("organization_id" = "app"."current_organization_id"());
--> statement-breakpoint
ALTER TABLE "app"."invitation_scope_distributors" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."invitation_scope_distributors" FORCE ROW LEVEL SECURITY;
CREATE POLICY "invitation_scope_distributors_select_context"
ON "app"."invitation_scope_distributors" FOR SELECT
USING (EXISTS (
  SELECT 1 FROM "app"."invitations" invitation
  WHERE invitation."id" = "invitation_scope_distributors"."invitation_id"
));
CREATE POLICY "invitation_scope_distributors_write_context"
ON "app"."invitation_scope_distributors" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."invitations" invitation
  WHERE invitation."id" = "invitation_scope_distributors"."invitation_id"
    AND invitation."organization_id" = "app"."current_organization_id"()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."invitations" invitation
  WHERE invitation."id" = "invitation_scope_distributors"."invitation_id"
    AND invitation."organization_id" = "app"."current_organization_id"()
));
--> statement-breakpoint
ALTER TABLE "app"."invitation_batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."invitation_batches" FORCE ROW LEVEL SECURITY;
CREATE POLICY "invitation_batches_context"
ON "app"."invitation_batches" FOR ALL
USING ("organization_id" = "app"."current_organization_id"())
WITH CHECK ("organization_id" = "app"."current_organization_id"());
--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_rows" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."invitation_batch_rows" FORCE ROW LEVEL SECURITY;
CREATE POLICY "invitation_batch_rows_context"
ON "app"."invitation_batch_rows" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."invitation_batches" batch
  WHERE batch."id" = "invitation_batch_rows"."batch_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."invitation_batches" batch
  WHERE batch."id" = "invitation_batch_rows"."batch_id"
));
--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_row_distributors" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."invitation_batch_row_distributors" FORCE ROW LEVEL SECURITY;
CREATE POLICY "invitation_batch_row_distributors_context"
ON "app"."invitation_batch_row_distributors" FOR ALL
USING (EXISTS (
  SELECT 1
  FROM "app"."invitation_batch_rows" batch_row
  WHERE batch_row."id" = "invitation_batch_row_distributors"."batch_row_id"
))
WITH CHECK (EXISTS (
  SELECT 1
  FROM "app"."invitation_batch_rows" batch_row
  WHERE batch_row."id" = "invitation_batch_row_distributors"."batch_row_id"
));
