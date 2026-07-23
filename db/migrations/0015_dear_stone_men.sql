ALTER TABLE "accounts" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "users" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "verification" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "public"."accounts" SET SCHEMA "identity";
--> statement-breakpoint
ALTER TABLE "public"."sessions" SET SCHEMA "identity";
--> statement-breakpoint
ALTER TABLE "public"."users" SET SCHEMA "identity";
--> statement-breakpoint
ALTER TABLE "public"."verification" SET SCHEMA "identity";
--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" DROP CONSTRAINT "distributor_transfers_requested_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."transfer_approvals" DROP CONSTRAINT "transfer_approvals_decided_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."transfer_status_events" DROP CONSTRAINT "transfer_status_events_actor_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."membership_access_scopes" DROP CONSTRAINT "membership_access_scopes_granted_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."membership_roles" DROP CONSTRAINT "membership_roles_granted_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."organization_memberships" DROP CONSTRAINT "organization_memberships_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."platform_membership_roles" DROP CONSTRAINT "platform_membership_roles_granted_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."platform_memberships" DROP CONSTRAINT "platform_memberships_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" DROP CONSTRAINT "support_elevation_requests_requester_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" DROP CONSTRAINT "support_elevation_requests_approved_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" DROP CONSTRAINT "support_elevation_requests_rejected_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" DROP CONSTRAINT "support_elevation_requests_revoked_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_rows" DROP CONSTRAINT "invitation_batch_rows_resolved_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."invitation_batches" DROP CONSTRAINT "invitation_batches_requested_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."invitations" DROP CONSTRAINT "invitations_invited_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."invitations" DROP CONSTRAINT "invitations_invited_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."invitations" DROP CONSTRAINT "invitations_revoked_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."distributor_launch_events" DROP CONSTRAINT "distributor_launch_events_actor_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" DROP CONSTRAINT "distributor_launches_readiness_checked_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" DROP CONSTRAINT "distributor_launches_live_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" DROP CONSTRAINT "distributor_launches_suspended_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" DROP CONSTRAINT "distributor_launches_archived_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."launch_readiness_checks" DROP CONSTRAINT "launch_readiness_checks_checked_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" DROP CONSTRAINT "mcards_mapping_sets_confirmed_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" DROP CONSTRAINT "mcards_mapping_sets_activated_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" DROP CONSTRAINT "mcards_mapping_sets_retired_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "internal"."mapping_validation_runs" DROP CONSTRAINT "mapping_validation_runs_requested_by_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "app"."distributor_transfers" ADD CONSTRAINT "distributor_transfers_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_approvals" ADD CONSTRAINT "transfer_approvals_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transfer_status_events" ADD CONSTRAINT "transfer_status_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_access_scopes" ADD CONSTRAINT "membership_access_scopes_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_roles" ADD CONSTRAINT "membership_roles_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."organization_memberships" ADD CONSTRAINT "organization_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."platform_membership_roles" ADD CONSTRAINT "platform_membership_roles_granted_by_user_id_users_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."platform_memberships" ADD CONSTRAINT "platform_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" ADD CONSTRAINT "support_elevation_requests_requester_user_id_users_id_fk" FOREIGN KEY ("requester_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" ADD CONSTRAINT "support_elevation_requests_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" ADD CONSTRAINT "support_elevation_requests_rejected_by_user_id_users_id_fk" FOREIGN KEY ("rejected_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."support_elevation_requests" ADD CONSTRAINT "support_elevation_requests_revoked_by_user_id_users_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_batch_rows" ADD CONSTRAINT "invitation_batch_rows_resolved_user_id_users_id_fk" FOREIGN KEY ("resolved_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitation_batches" ADD CONSTRAINT "invitation_batches_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_invited_user_id_users_id_fk" FOREIGN KEY ("invited_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_revoked_by_user_id_users_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launch_events" ADD CONSTRAINT "distributor_launch_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_readiness_checked_by_user_id_users_id_fk" FOREIGN KEY ("readiness_checked_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_live_by_user_id_users_id_fk" FOREIGN KEY ("live_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_suspended_by_user_id_users_id_fk" FOREIGN KEY ("suspended_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."distributor_launches" ADD CONSTRAINT "distributor_launches_archived_by_user_id_users_id_fk" FOREIGN KEY ("archived_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."launch_readiness_checks" ADD CONSTRAINT "launch_readiness_checks_checked_by_user_id_users_id_fk" FOREIGN KEY ("checked_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD CONSTRAINT "mcards_mapping_sets_confirmed_by_user_id_users_id_fk" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD CONSTRAINT "mcards_mapping_sets_activated_by_user_id_users_id_fk" FOREIGN KEY ("activated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mcards_mapping_sets" ADD CONSTRAINT "mcards_mapping_sets_retired_by_user_id_users_id_fk" FOREIGN KEY ("retired_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."mapping_validation_runs" ADD CONSTRAINT "mapping_validation_runs_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;