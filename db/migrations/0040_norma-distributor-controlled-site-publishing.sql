ALTER TABLE "app"."sites" DROP CONSTRAINT "sites_publication_status_check";
--> statement-breakpoint
ALTER TABLE "app"."sites" ADD CONSTRAINT "sites_publication_status_check" CHECK ("app"."sites"."publication_status" in ('unpublished', 'published', 'changes_pending', 'in_review', 'approved', 'publish_failed'));
--> statement-breakpoint
ALTER TABLE "app"."site_moderation_submissions" ADD COLUMN "approved_bundle" jsonb;
