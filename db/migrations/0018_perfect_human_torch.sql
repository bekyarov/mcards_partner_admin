CREATE TABLE "app"."access_review_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"subject_user_id" uuid NOT NULL,
	"snapshot" jsonb NOT NULL,
	"decision" varchar(32) DEFAULT 'pending' NOT NULL,
	"decision_reason" text,
	"decided_at" timestamp with time zone,
	"decided_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "access_review_items_decision_check" CHECK ("app"."access_review_items"."decision" in ('pending', 'retain', 'revoke_requested', 'change_requested')),
	CONSTRAINT "access_review_items_decided_check" CHECK (("app"."access_review_items"."decision" = 'pending') = ("app"."access_review_items"."decided_at" is null and "app"."access_review_items"."decided_by_user_id" is null))
);
--> statement-breakpoint
CREATE TABLE "app"."access_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'open' NOT NULL,
	"period_started_at" timestamp with time zone NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"completed_by_user_id" uuid,
	"cancelled_at" timestamp with time zone,
	"cancelled_by_user_id" uuid,
	"summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "access_reviews_status_check" CHECK ("app"."access_reviews"."status" in ('open', 'completed', 'cancelled')),
	CONSTRAINT "access_reviews_period_check" CHECK ("app"."access_reviews"."due_at" > "app"."access_reviews"."opened_at" and "app"."access_reviews"."opened_at" >= "app"."access_reviews"."period_started_at"),
	CONSTRAINT "access_reviews_completion_check" CHECK (("app"."access_reviews"."status" = 'completed') = ("app"."access_reviews"."completed_at" is not null and "app"."access_reviews"."completed_by_user_id" is not null)),
	CONSTRAINT "access_reviews_cancellation_check" CHECK (("app"."access_reviews"."status" = 'cancelled') = ("app"."access_reviews"."cancelled_at" is not null and "app"."access_reviews"."cancelled_by_user_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "internal"."audit_events" ALTER COLUMN "request_id" SET DATA TYPE varchar(128);--> statement-breakpoint
ALTER TABLE "app"."access_review_items" ADD CONSTRAINT "access_review_items_review_id_access_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "app"."access_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."access_review_items" ADD CONSTRAINT "access_review_items_membership_id_organization_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "app"."organization_memberships"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."access_review_items" ADD CONSTRAINT "access_review_items_subject_user_id_users_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."access_review_items" ADD CONSTRAINT "access_review_items_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."access_reviews" ADD CONSTRAINT "access_reviews_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."access_reviews" ADD CONSTRAINT "access_reviews_completed_by_user_id_users_id_fk" FOREIGN KEY ("completed_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."access_reviews" ADD CONSTRAINT "access_reviews_cancelled_by_user_id_users_id_fk" FOREIGN KEY ("cancelled_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "access_review_items_review_membership_unique" ON "app"."access_review_items" USING btree ("review_id","membership_id");--> statement-breakpoint
CREATE INDEX "access_review_items_review_decision_idx" ON "app"."access_review_items" USING btree ("review_id","decision");--> statement-breakpoint
CREATE UNIQUE INDEX "access_reviews_open_organization_unique" ON "app"."access_reviews" USING btree ("organization_id") WHERE "app"."access_reviews"."status" = 'open';--> statement-breakpoint
CREATE INDEX "access_reviews_due_idx" ON "app"."access_reviews" USING btree ("status","due_at");--> statement-breakpoint
CREATE INDEX "access_reviews_organization_opened_idx" ON "app"."access_reviews" USING btree ("organization_id","opened_at");
--> statement-breakpoint
ALTER TABLE "app"."access_reviews" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."access_reviews" FORCE ROW LEVEL SECURITY;
CREATE POLICY "access_reviews_organization_context"
ON "app"."access_reviews" FOR ALL
USING ("organization_id" = "app"."current_organization_id"())
WITH CHECK ("organization_id" = "app"."current_organization_id"());
--> statement-breakpoint
ALTER TABLE "app"."access_review_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."access_review_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "access_review_items_review_context"
ON "app"."access_review_items" FOR ALL
USING (EXISTS (
  SELECT 1
  FROM "app"."access_reviews" review
  WHERE review."id" = "access_review_items"."review_id"
))
WITH CHECK (EXISTS (
  SELECT 1
  FROM "app"."access_reviews" review
  WHERE review."id" = "access_review_items"."review_id"
    AND review."organization_id" = "app"."current_organization_id"()
));
--> statement-breakpoint
