CREATE TABLE "internal"."provider_resource_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distributor_organization_id" uuid NOT NULL,
	"connection_id" uuid NOT NULL,
	"mapping_set_id" uuid NOT NULL,
	"namespace" varchar(64) NOT NULL,
	"external_id" varchar(180) NOT NULL,
	"parent_namespace" varchar(64),
	"parent_external_id" varchar(180),
	"first_observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_observed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid,
	CONSTRAINT "provider_resource_links_identity_unique" UNIQUE("connection_id","namespace","external_id"),
	CONSTRAINT "provider_resource_links_namespace_check" CHECK ("internal"."provider_resource_links"."namespace" in ('cards.distributor_card', 'cards.cardholder_card', 'cards.payment_account', 'cards.card_transaction', 'cards.payment_account_transaction', 'cards.linked_bank_transaction', 'payment.gateway', 'payment.account')),
	CONSTRAINT "provider_resource_links_parent_pair_check" CHECK (("internal"."provider_resource_links"."parent_namespace" is null) = ("internal"."provider_resource_links"."parent_external_id" is null))
);
--> statement-breakpoint
ALTER TABLE "internal"."provider_resource_links" ADD CONSTRAINT "provider_resource_links_distributor_organization_id_organizations_id_fk" FOREIGN KEY ("distributor_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_resource_links" ADD CONSTRAINT "provider_resource_links_connection_id_external_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "internal"."external_connections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal"."provider_resource_links" ADD CONSTRAINT "provider_resource_links_mapping_set_id_mcards_mapping_sets_id_fk" FOREIGN KEY ("mapping_set_id") REFERENCES "internal"."mcards_mapping_sets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_resource_links_tenant_namespace_idx" ON "internal"."provider_resource_links" USING btree ("distributor_organization_id","namespace","last_observed_at");--> statement-breakpoint
CREATE INDEX "provider_resource_links_parent_idx" ON "internal"."provider_resource_links" USING btree ("connection_id","parent_namespace","parent_external_id");