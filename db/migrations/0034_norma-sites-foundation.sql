CREATE TABLE "app"."custom_domains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"owner_organization_id" uuid NOT NULL,
	"hostname" varchar(253) NOT NULL,
	"status" varchar(32) DEFAULT 'reserved' NOT NULL,
	"verification_status" varchar(24) DEFAULT 'pending' NOT NULL,
	"tls_status" varchar(24) DEFAULT 'pending' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"provider_name" varchar(80) NOT NULL,
	"provider_domain_id" varchar(240),
	"provider_state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"dns_instructions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_checked_at" timestamp with time zone,
	"activated_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	CONSTRAINT "custom_domains_hostname_unique" UNIQUE("hostname"),
	CONSTRAINT "custom_domains_status_check" CHECK ("app"."custom_domains"."status" in ('reserved', 'registering', 'awaiting_dns', 'verifying', 'certificate_pending', 'active', 'needs_attention', 'disabled', 'removing', 'removed')),
	CONSTRAINT "custom_domains_verification_check" CHECK ("app"."custom_domains"."verification_status" in ('pending', 'verified', 'failed')),
	CONSTRAINT "custom_domains_tls_check" CHECK ("app"."custom_domains"."tls_status" in ('pending', 'provisioning', 'active', 'failed')),
	CONSTRAINT "custom_domains_hostname_check" CHECK ("app"."custom_domains"."hostname" = lower("app"."custom_domains"."hostname")
          and "app"."custom_domains"."hostname" !~ '[:/\\@]'
          and length("app"."custom_domains"."hostname") between 3 and 253),
	CONSTRAINT "custom_domains_active_shape_check" CHECK (("app"."custom_domains"."status" = 'active') =
          ("app"."custom_domains"."activated_at" is not null
           and "app"."custom_domains"."verification_status" = 'verified'
           and "app"."custom_domains"."tls_status" = 'active')),
	CONSTRAINT "custom_domains_disabled_shape_check" CHECK (("app"."custom_domains"."status" in ('disabled', 'removed')) = ("app"."custom_domains"."disabled_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."domain_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"domain_id" uuid NOT NULL,
	"event_type" varchar(40) NOT NULL,
	"actor_type" varchar(16) NOT NULL,
	"actor_user_id" uuid,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "domain_events_actor_check" CHECK ("app"."domain_events"."actor_type" in ('user', 'system', 'provider')
          and (("app"."domain_events"."actor_type" = 'user') = ("app"."domain_events"."actor_user_id" is not null)))
);
--> statement-breakpoint
CREATE TABLE "app"."governed_site_package_drafts" (
	"package_id" uuid PRIMARY KEY NOT NULL,
	"revision" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	CONSTRAINT "governed_site_package_drafts_shape_check" CHECK ("app"."governed_site_package_drafts"."revision" > 0
          and "app"."governed_site_package_drafts"."schema_version" > 0
          and "app"."governed_site_package_drafts"."content_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "app"."governed_site_package_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"package_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"source_draft_revision" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"value" jsonb NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_by_user_id" uuid NOT NULL,
	CONSTRAINT "governed_site_package_versions_package_number_unique" UNIQUE("package_id","version_number"),
	CONSTRAINT "governed_site_package_versions_shape_check" CHECK ("app"."governed_site_package_versions"."version_number" > 0
          and "app"."governed_site_package_versions"."source_draft_revision" > 0
          and "app"."governed_site_package_versions"."schema_version" > 0
          and "app"."governed_site_package_versions"."content_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "app"."governed_site_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_agency_organization_id" uuid NOT NULL,
	"name" varchar(160) NOT NULL,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"current_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "governed_site_packages_status_check" CHECK ("app"."governed_site_packages"."status" in ('active', 'archived')),
	CONSTRAINT "governed_site_packages_archived_shape_check" CHECK (("app"."governed_site_packages"."status" = 'archived') = ("app"."governed_site_packages"."archived_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."route_claim_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"route_claim_id" uuid NOT NULL,
	"event_type" varchar(32) NOT NULL,
	"actor_user_id" uuid NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."route_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"claim_type" varchar(24) NOT NULL,
	"normalized_path" varchar(240) NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"redirect_to_claim_id" uuid,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_by_user_id" uuid NOT NULL,
	"released_at" timestamp with time zone,
	"cooldown_until" timestamp with time zone,
	CONSTRAINT "route_claims_path_unique" UNIQUE("normalized_path"),
	CONSTRAINT "route_claims_type_check" CHECK ("app"."route_claims"."claim_type" in ('primary', 'alias', 'reserved', 'tombstone')),
	CONSTRAINT "route_claims_path_check" CHECK ("app"."route_claims"."normalized_path" ~ '^/[a-z0-9]+(?:-[a-z0-9]+)*(?:/[a-z0-9]+(?:-[a-z0-9]+)*)*$'),
	CONSTRAINT "route_claims_redirect_shape_check" CHECK (("app"."route_claims"."claim_type" = 'alias') = ("app"."route_claims"."redirect_to_claim_id" is not null)),
	CONSTRAINT "route_claims_release_shape_check" CHECK ("app"."route_claims"."released_at" is null or "app"."route_claims"."cooldown_until" >= "app"."route_claims"."released_at")
);
--> statement-breakpoint
CREATE TABLE "app"."site_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"owner_organization_id" uuid NOT NULL,
	"kind" varchar(24) NOT NULL,
	"storage_bucket" varchar(120) NOT NULL,
	"object_key" text NOT NULL,
	"object_version" varchar(240),
	"mime_type" varchar(160) NOT NULL,
	"byte_size" integer NOT NULL,
	"width" integer,
	"height" integer,
	"checksum" varchar(64) NOT NULL,
	"status" varchar(24) DEFAULT 'processing' NOT NULL,
	"scan_status" varchar(24) DEFAULT 'pending' NOT NULL,
	"rejection_reason" varchar(240),
	"derivatives" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "site_assets_storage_object_unique" UNIQUE("storage_bucket","object_key","object_version"),
	CONSTRAINT "site_assets_kind_check" CHECK ("app"."site_assets"."kind" in ('image', 'logo', 'icon', 'video', 'document')),
	CONSTRAINT "site_assets_status_check" CHECK ("app"."site_assets"."status" in ('processing', 'ready', 'rejected', 'deleted')),
	CONSTRAINT "site_assets_scan_status_check" CHECK ("app"."site_assets"."scan_status" in ('pending', 'clean', 'infected', 'failed')),
	CONSTRAINT "site_assets_size_check" CHECK ("app"."site_assets"."byte_size" > 0
          and ("app"."site_assets"."width" is null or "app"."site_assets"."width" > 0)
          and ("app"."site_assets"."height" is null or "app"."site_assets"."height" > 0)),
	CONSTRAINT "site_assets_checksum_check" CHECK ("app"."site_assets"."checksum" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "site_assets_deleted_state_check" CHECK (("app"."site_assets"."status" = 'deleted') = ("app"."site_assets"."deleted_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."site_content_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"entry_type" varchar(40) NOT NULL,
	"name" varchar(160) NOT NULL,
	"current_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "site_content_entries_type_check" CHECK ("app"."site_content_entries"."entry_type" in ('contact_profile', 'social_links', 'benefit', 'testimonial', 'faq', 'media', 'legal_document', 'cta_destination', 'distributor_profile'))
);
--> statement-breakpoint
CREATE TABLE "app"."site_content_entry_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entry_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"value" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	CONSTRAINT "site_content_entry_versions_entry_number_unique" UNIQUE("entry_id","version_number"),
	CONSTRAINT "site_content_entry_versions_shape_check" CHECK ("app"."site_content_entry_versions"."version_number" > 0
          and "app"."site_content_entry_versions"."schema_version" > 0
          and "app"."site_content_entry_versions"."content_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "app"."site_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"document" jsonb NOT NULL,
	"based_on_published_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	CONSTRAINT "site_drafts_site_unique" UNIQUE("site_id"),
	CONSTRAINT "site_drafts_revision_check" CHECK ("app"."site_drafts"."revision" > 0 and "app"."site_drafts"."schema_version" > 0),
	CONSTRAINT "site_drafts_hash_check" CHECK ("app"."site_drafts"."content_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "app"."site_moderation_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"from_status" varchar(24),
	"to_status" varchar(24) NOT NULL,
	"reason" text,
	"actor_user_id" uuid NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."site_moderation_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"source_draft_id" uuid NOT NULL,
	"source_draft_revision" integer NOT NULL,
	"policy_id" uuid NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"schema_version" integer NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"snapshot" jsonb NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_by_user_id" uuid NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by_user_id" uuid,
	"decision_reason" text,
	CONSTRAINT "site_moderation_submissions_revision_unique" UNIQUE("site_id","source_draft_revision","content_hash"),
	CONSTRAINT "site_moderation_submissions_status_check" CHECK ("app"."site_moderation_submissions"."status" in ('pending', 'changes_requested', 'approved', 'cancelled', 'superseded')),
	CONSTRAINT "site_moderation_submissions_shape_check" CHECK ("app"."site_moderation_submissions"."source_draft_revision" > 0
          and "app"."site_moderation_submissions"."schema_version" > 0
          and "app"."site_moderation_submissions"."content_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "site_moderation_submissions_decision_check" CHECK (("app"."site_moderation_submissions"."status" in ('changes_requested', 'approved')) =
          ("app"."site_moderation_submissions"."decided_at" is not null and "app"."site_moderation_submissions"."decided_by_user_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."site_preview_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"draft_id" uuid NOT NULL,
	"draft_revision" integer NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "site_preview_grants_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "site_preview_grants_shape_check" CHECK ("app"."site_preview_grants"."draft_revision" > 0
          and "app"."site_preview_grants"."token_hash" ~ '^[0-9a-f]{64}$'
          and "app"."site_preview_grants"."expires_at" > "app"."site_preview_grants"."created_at")
);
--> statement-breakpoint
CREATE TABLE "app"."site_publishing_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"mode" varchar(24) NOT NULL,
	"require_approval_for" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"valid_from" timestamp with time zone DEFAULT now() NOT NULL,
	"valid_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	CONSTRAINT "site_publishing_policies_org_version_unique" UNIQUE("organization_id","version_number"),
	CONSTRAINT "site_publishing_policies_mode_check" CHECK ("app"."site_publishing_policies"."mode" in ('direct', 'agency_approval')),
	CONSTRAINT "site_publishing_policies_validity_check" CHECK ("app"."site_publishing_policies"."version_number" > 0
          and ("app"."site_publishing_policies"."valid_until" is null or "app"."site_publishing_policies"."valid_until" > "app"."site_publishing_policies"."valid_from"))
);
--> statement-breakpoint
CREATE TABLE "app"."site_reference_usages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"draft_id" uuid,
	"version_id" uuid,
	"reference_type" varchar(40) NOT NULL,
	"asset_id" uuid,
	"content_entry_version_id" uuid,
	"governed_package_version_id" uuid,
	"binding_type" varchar(40),
	"binding_reference_id" uuid,
	"page_id" uuid,
	"section_id" uuid,
	"field_path" text NOT NULL,
	"behavior" varchar(16),
	CONSTRAINT "site_reference_usages_owner_check" CHECK (num_nonnulls("app"."site_reference_usages"."draft_id", "app"."site_reference_usages"."version_id") = 1),
	CONSTRAINT "site_reference_usages_target_check" CHECK (num_nonnulls(
            "app"."site_reference_usages"."asset_id",
            "app"."site_reference_usages"."content_entry_version_id",
            "app"."site_reference_usages"."governed_package_version_id",
            "app"."site_reference_usages"."binding_reference_id"
          ) = 1),
	CONSTRAINT "site_reference_usages_type_check" CHECK ("app"."site_reference_usages"."reference_type" in ('asset', 'content_entry', 'governed_package', 'binding')),
	CONSTRAINT "site_reference_usages_behavior_check" CHECK ("app"."site_reference_usages"."behavior" is null or "app"."site_reference_usages"."behavior" in ('snapshot', 'dynamic'))
);
--> statement-breakpoint
CREATE TABLE "app"."site_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"source_draft_id" uuid NOT NULL,
	"source_draft_revision" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"content_hash" varchar(64) NOT NULL,
	"bundle" jsonb NOT NULL,
	"publish_reason" text,
	"rollback_of_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_versions_site_number_unique" UNIQUE("site_id","version_number"),
	CONSTRAINT "site_versions_number_check" CHECK ("app"."site_versions"."version_number" > 0
          and "app"."site_versions"."source_draft_revision" > 0
          and "app"."site_versions"."schema_version" > 0),
	CONSTRAINT "site_versions_hash_check" CHECK ("app"."site_versions"."content_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "app"."sites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_organization_id" uuid NOT NULL,
	"site_type" varchar(24) NOT NULL,
	"status" varchar(24) DEFAULT 'draft' NOT NULL,
	"publication_status" varchar(24) DEFAULT 'unpublished' NOT NULL,
	"capability_profile_key" varchar(120) NOT NULL,
	"capability_profile_version" integer NOT NULL,
	"preset_key" varchar(120),
	"preset_version" integer,
	"published_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	"suspended_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	CONSTRAINT "sites_owner_type_unique" UNIQUE("owner_organization_id","site_type"),
	CONSTRAINT "sites_type_check" CHECK ("app"."sites"."site_type" in ('agency', 'distributor')),
	CONSTRAINT "sites_status_check" CHECK ("app"."sites"."status" in ('draft', 'active', 'suspended', 'archived')),
	CONSTRAINT "sites_publication_status_check" CHECK ("app"."sites"."publication_status" in ('unpublished', 'published', 'changes_pending', 'in_review', 'publish_failed')),
	CONSTRAINT "sites_profile_version_check" CHECK ("app"."sites"."capability_profile_version" > 0),
	CONSTRAINT "sites_preset_shape_check" CHECK (("app"."sites"."preset_key" is null) = ("app"."sites"."preset_version" is null)),
	CONSTRAINT "sites_lifecycle_timestamps_check" CHECK (("app"."sites"."status" = 'suspended') = ("app"."sites"."suspended_at" is not null)
          and ("app"."sites"."status" = 'archived') = ("app"."sites"."archived_at" is not null)),
	CONSTRAINT "sites_published_shape_check" CHECK (("app"."sites"."publication_status" not in ('published', 'changes_pending')
            or "app"."sites"."published_version_id" is not null)
          and ("app"."sites"."publication_status" <> 'unpublished'
            or "app"."sites"."published_version_id" is null))
);
--> statement-breakpoint
ALTER TABLE "app"."custom_domains" ADD CONSTRAINT "custom_domains_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."custom_domains" ADD CONSTRAINT "custom_domains_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."custom_domains" ADD CONSTRAINT "custom_domains_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."custom_domains" ADD CONSTRAINT "custom_domains_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."domain_events" ADD CONSTRAINT "domain_events_domain_id_custom_domains_id_fk" FOREIGN KEY ("domain_id") REFERENCES "app"."custom_domains"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."domain_events" ADD CONSTRAINT "domain_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."governed_site_package_drafts" ADD CONSTRAINT "governed_site_package_drafts_package_id_governed_site_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "app"."governed_site_packages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."governed_site_package_drafts" ADD CONSTRAINT "governed_site_package_drafts_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."governed_site_package_versions" ADD CONSTRAINT "governed_site_package_versions_package_id_governed_site_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "app"."governed_site_packages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."governed_site_package_versions" ADD CONSTRAINT "governed_site_package_versions_published_by_user_id_users_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."governed_site_packages" ADD CONSTRAINT "governed_site_packages_owner_agency_organization_id_organizations_id_fk" FOREIGN KEY ("owner_agency_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."governed_site_packages" ADD CONSTRAINT "governed_site_packages_current_version_id_governed_site_package_versions_id_fk" FOREIGN KEY ("current_version_id") REFERENCES "app"."governed_site_package_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."governed_site_packages" ADD CONSTRAINT "governed_site_packages_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."route_claim_events" ADD CONSTRAINT "route_claim_events_route_claim_id_route_claims_id_fk" FOREIGN KEY ("route_claim_id") REFERENCES "app"."route_claims"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."route_claim_events" ADD CONSTRAINT "route_claim_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."route_claims" ADD CONSTRAINT "route_claims_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."route_claims" ADD CONSTRAINT "route_claims_redirect_to_claim_id_route_claims_id_fk" FOREIGN KEY ("redirect_to_claim_id") REFERENCES "app"."route_claims"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."route_claims" ADD CONSTRAINT "route_claims_claimed_by_user_id_users_id_fk" FOREIGN KEY ("claimed_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_assets" ADD CONSTRAINT "site_assets_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_assets" ADD CONSTRAINT "site_assets_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_assets" ADD CONSTRAINT "site_assets_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_assets" ADD CONSTRAINT "site_assets_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_content_entries" ADD CONSTRAINT "site_content_entries_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_content_entries" ADD CONSTRAINT "site_content_entries_current_version_id_site_content_entry_versions_id_fk" FOREIGN KEY ("current_version_id") REFERENCES "app"."site_content_entry_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_content_entries" ADD CONSTRAINT "site_content_entries_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_content_entry_versions" ADD CONSTRAINT "site_content_entry_versions_entry_id_site_content_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "app"."site_content_entries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_content_entry_versions" ADD CONSTRAINT "site_content_entry_versions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_drafts" ADD CONSTRAINT "site_drafts_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_drafts" ADD CONSTRAINT "site_drafts_based_on_published_version_id_site_versions_id_fk" FOREIGN KEY ("based_on_published_version_id") REFERENCES "app"."site_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_drafts" ADD CONSTRAINT "site_drafts_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_drafts" ADD CONSTRAINT "site_drafts_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_moderation_events" ADD CONSTRAINT "site_moderation_events_submission_id_site_moderation_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "app"."site_moderation_submissions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_moderation_events" ADD CONSTRAINT "site_moderation_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_moderation_submissions" ADD CONSTRAINT "site_moderation_submissions_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_moderation_submissions" ADD CONSTRAINT "site_moderation_submissions_source_draft_id_site_drafts_id_fk" FOREIGN KEY ("source_draft_id") REFERENCES "app"."site_drafts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_moderation_submissions" ADD CONSTRAINT "site_moderation_submissions_policy_id_site_publishing_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "app"."site_publishing_policies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_moderation_submissions" ADD CONSTRAINT "site_moderation_submissions_submitted_by_user_id_users_id_fk" FOREIGN KEY ("submitted_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_moderation_submissions" ADD CONSTRAINT "site_moderation_submissions_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_preview_grants" ADD CONSTRAINT "site_preview_grants_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_preview_grants" ADD CONSTRAINT "site_preview_grants_draft_id_site_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "app"."site_drafts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_preview_grants" ADD CONSTRAINT "site_preview_grants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_publishing_policies" ADD CONSTRAINT "site_publishing_policies_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_publishing_policies" ADD CONSTRAINT "site_publishing_policies_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_reference_usages" ADD CONSTRAINT "site_reference_usages_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_reference_usages" ADD CONSTRAINT "site_reference_usages_draft_id_site_drafts_id_fk" FOREIGN KEY ("draft_id") REFERENCES "app"."site_drafts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_reference_usages" ADD CONSTRAINT "site_reference_usages_version_id_site_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "app"."site_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_reference_usages" ADD CONSTRAINT "site_reference_usages_asset_id_site_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "app"."site_assets"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_reference_usages" ADD CONSTRAINT "site_reference_usages_content_entry_version_id_site_content_entry_versions_id_fk" FOREIGN KEY ("content_entry_version_id") REFERENCES "app"."site_content_entry_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_reference_usages" ADD CONSTRAINT "site_reference_usages_governed_package_version_id_governed_site_package_versions_id_fk" FOREIGN KEY ("governed_package_version_id") REFERENCES "app"."governed_site_package_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_versions" ADD CONSTRAINT "site_versions_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "app"."sites"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_versions" ADD CONSTRAINT "site_versions_source_draft_id_site_drafts_id_fk" FOREIGN KEY ("source_draft_id") REFERENCES "app"."site_drafts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_versions" ADD CONSTRAINT "site_versions_rollback_of_version_id_site_versions_id_fk" FOREIGN KEY ("rollback_of_version_id") REFERENCES "app"."site_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."site_versions" ADD CONSTRAINT "site_versions_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."sites" ADD CONSTRAINT "sites_owner_organization_id_organizations_id_fk" FOREIGN KEY ("owner_organization_id") REFERENCES "app"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."sites" ADD CONSTRAINT "sites_published_version_id_site_versions_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "app"."site_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."sites" ADD CONSTRAINT "sites_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."sites" ADD CONSTRAINT "sites_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "custom_domains_site_primary_unique" ON "app"."custom_domains" USING btree ("site_id") WHERE "app"."custom_domains"."is_primary" = true and "app"."custom_domains"."status" = 'active';--> statement-breakpoint
CREATE INDEX "custom_domains_site_status_idx" ON "app"."custom_domains" USING btree ("site_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "domain_events_domain_idx" ON "app"."domain_events" USING btree ("domain_id","occurred_at");--> statement-breakpoint
CREATE INDEX "governed_site_packages_agency_status_idx" ON "app"."governed_site_packages" USING btree ("owner_agency_organization_id","status");--> statement-breakpoint
CREATE INDEX "route_claim_events_claim_idx" ON "app"."route_claim_events" USING btree ("route_claim_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "route_claims_site_primary_unique" ON "app"."route_claims" USING btree ("site_id") WHERE "app"."route_claims"."is_primary" = true and "app"."route_claims"."released_at" is null;--> statement-breakpoint
CREATE INDEX "route_claims_site_type_idx" ON "app"."route_claims" USING btree ("site_id","claim_type","released_at");--> statement-breakpoint
CREATE INDEX "site_assets_site_status_idx" ON "app"."site_assets" USING btree ("site_id","status","created_at");--> statement-breakpoint
CREATE INDEX "site_content_entries_site_type_idx" ON "app"."site_content_entries" USING btree ("site_id","entry_type","archived_at");--> statement-breakpoint
CREATE INDEX "site_drafts_updated_idx" ON "app"."site_drafts" USING btree ("updated_at","site_id");--> statement-breakpoint
CREATE INDEX "site_moderation_events_submission_idx" ON "app"."site_moderation_events" USING btree ("submission_id","occurred_at");--> statement-breakpoint
CREATE INDEX "site_moderation_submissions_site_status_idx" ON "app"."site_moderation_submissions" USING btree ("site_id","status","submitted_at");--> statement-breakpoint
CREATE INDEX "site_preview_grants_site_expiry_idx" ON "app"."site_preview_grants" USING btree ("site_id","expires_at");--> statement-breakpoint
CREATE INDEX "site_publishing_policies_resolution_idx" ON "app"."site_publishing_policies" USING btree ("organization_id","valid_from","valid_until");--> statement-breakpoint
CREATE INDEX "site_reference_usages_draft_idx" ON "app"."site_reference_usages" USING btree ("draft_id","reference_type");--> statement-breakpoint
CREATE INDEX "site_reference_usages_version_idx" ON "app"."site_reference_usages" USING btree ("version_id","reference_type");--> statement-breakpoint
CREATE INDEX "site_reference_usages_asset_idx" ON "app"."site_reference_usages" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "site_reference_usages_content_idx" ON "app"."site_reference_usages" USING btree ("content_entry_version_id");--> statement-breakpoint
CREATE INDEX "site_reference_usages_package_idx" ON "app"."site_reference_usages" USING btree ("governed_package_version_id");--> statement-breakpoint
CREATE INDEX "site_versions_site_time_idx" ON "app"."site_versions" USING btree ("site_id","published_at");--> statement-breakpoint
CREATE INDEX "site_versions_site_hash_idx" ON "app"."site_versions" USING btree ("site_id","content_hash");--> statement-breakpoint
CREATE INDEX "sites_owner_status_idx" ON "app"."sites" USING btree ("owner_organization_id","status","updated_at");
--> statement-breakpoint
ALTER TABLE "app"."site_drafts"
ADD CONSTRAINT "site_drafts_schema_mirror_check"
CHECK (("document"->>'schemaVersion')::integer = "schema_version");
ALTER TABLE "app"."site_versions"
ADD CONSTRAINT "site_versions_bundle_mirror_check"
CHECK (
  ("bundle"->>'siteId')::uuid = "site_id"
  AND ("bundle"->>'versionId')::uuid = "id"
  AND ("bundle"->>'versionNumber')::integer = "version_number"
  AND ("bundle"->>'schemaVersion')::integer = "schema_version"
  AND "bundle"->>'contentHash' = "content_hash"
);
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_site_owner_type"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  owner_type text;
BEGIN
  SELECT "type"::text
  INTO owner_type
  FROM app.organizations
  WHERE "id" = NEW."owner_organization_id";

  IF owner_type IS NULL
    OR (NEW."site_type" = 'agency' AND owner_type <> 'partner')
    OR (NEW."site_type" = 'distributor' AND owner_type <> 'distributor') THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'site type must match the owner organization type';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "sites_owner_type_guard"
BEFORE INSERT OR UPDATE ON "app"."sites"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_site_owner_type"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_site_identity_and_publication"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."owner_organization_id" IS DISTINCT FROM NEW."owner_organization_id"
    OR OLD."site_type" IS DISTINCT FROM NEW."site_type"
    OR OLD."capability_profile_key" IS DISTINCT FROM NEW."capability_profile_key"
    OR OLD."capability_profile_version" IS DISTINCT FROM NEW."capability_profile_version"
    OR OLD."created_at" IS DISTINCT FROM NEW."created_at"
    OR OLD."created_by_user_id" IS DISTINCT FROM NEW."created_by_user_id" THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'site identity is immutable';
  END IF;
  IF NEW."published_version_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM app.site_versions version
    WHERE version."id" = NEW."published_version_id"
      AND version."site_id" = NEW."id"
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'published version must belong to the site';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "sites_identity_publication_guard"
BEFORE UPDATE ON "app"."sites"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_site_identity_and_publication"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_site_draft_revision"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD."site_id" IS DISTINCT FROM NEW."site_id"
    OR OLD."id" IS DISTINCT FROM NEW."id"
    OR OLD."created_at" IS DISTINCT FROM NEW."created_at"
    OR OLD."created_by_user_id" IS DISTINCT FROM NEW."created_by_user_id"
    OR NEW."revision" <> OLD."revision" + 1 THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'site draft identity is immutable and revision must advance once';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "site_drafts_revision_guard"
BEFORE UPDATE ON "app"."site_drafts"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_site_draft_revision"();
--> statement-breakpoint
CREATE FUNCTION "app"."enforce_site_scoped_owner"()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
  site_owner uuid;
BEGIN
  SELECT "owner_organization_id"
  INTO site_owner
  FROM app.sites
  WHERE "id" = NEW."site_id";
  IF site_owner IS NULL
    OR site_owner IS DISTINCT FROM NEW."owner_organization_id" THEN
    RAISE EXCEPTION USING ERRCODE = 'check_violation',
      MESSAGE = 'site-scoped owner must match the site owner';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER "site_assets_owner_guard"
BEFORE INSERT OR UPDATE ON "app"."site_assets"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_site_scoped_owner"();
CREATE TRIGGER "custom_domains_owner_guard"
BEFORE INSERT OR UPDATE ON "app"."custom_domains"
FOR EACH ROW EXECUTE FUNCTION "app"."enforce_site_scoped_owner"();
--> statement-breakpoint
CREATE TRIGGER "site_versions_no_update"
BEFORE UPDATE ON "app"."site_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "site_versions_no_delete"
BEFORE DELETE ON "app"."site_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "site_content_entry_versions_no_update"
BEFORE UPDATE ON "app"."site_content_entry_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "site_content_entry_versions_no_delete"
BEFORE DELETE ON "app"."site_content_entry_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "governed_site_package_versions_no_update"
BEFORE UPDATE ON "app"."governed_site_package_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "governed_site_package_versions_no_delete"
BEFORE DELETE ON "app"."governed_site_package_versions"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "site_moderation_events_append_only"
BEFORE UPDATE OR DELETE ON "app"."site_moderation_events"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "route_claim_events_append_only"
BEFORE UPDATE OR DELETE ON "app"."route_claim_events"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
CREATE TRIGGER "domain_events_append_only"
BEFORE UPDATE OR DELETE ON "app"."domain_events"
FOR EACH ROW EXECUTE FUNCTION "internal"."reject_append_only_change"();
--> statement-breakpoint
CREATE FUNCTION "internal"."current_user_can_access_site_owner"(owner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
  SELECT
    owner_id = app.current_organization_id()
    OR internal.current_user_has_permission('platform.organizations.read')
$$;
CREATE FUNCTION "internal"."current_selected_distributor_is_governed_by"(agency_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, app
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM app.organization_relationships governance
    WHERE governance.type = 'governs'
      AND governance.status = 'active'
      AND governance.parent_organization_id = agency_id
      AND governance.child_organization_id = app.current_organization_id()
      AND governance.valid_from <= current_timestamp
      AND (
        governance.valid_until IS NULL
        OR governance.valid_until > current_timestamp
      )
  )
$$;
CREATE FUNCTION "app"."current_public_site_id"()
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = pg_catalog
AS $$
  SELECT nullif(current_setting('app.public_site_id', true), '')::uuid
$$;
--> statement-breakpoint
ALTER TABLE "app"."sites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."sites" FORCE ROW LEVEL SECURITY;
CREATE POLICY "sites_management_context"
ON "app"."sites" FOR ALL
USING (
  "internal"."current_user_can_access_site_owner"("owner_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_site_owner"("owner_organization_id")
);
CREATE POLICY "sites_public_context"
ON "app"."sites" FOR SELECT
USING (
  "id" = "app"."current_public_site_id"()
  AND "status" = 'active'
  AND "published_version_id" IS NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."site_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_drafts" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_drafts_management_context"
ON "app"."site_drafts" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_drafts"."site_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_drafts"."site_id"
));
--> statement-breakpoint
ALTER TABLE "app"."site_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_versions_management_context"
ON "app"."site_versions" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_versions"."site_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_versions"."site_id"
));
CREATE POLICY "site_versions_public_context"
ON "app"."site_versions" FOR SELECT
USING (
  "site_id" = "app"."current_public_site_id"()
  AND EXISTS (
    SELECT 1 FROM "app"."sites" site
    WHERE site."id" = "site_versions"."site_id"
      AND site."published_version_id" = "site_versions"."id"
      AND site."status" = 'active'
  )
);
--> statement-breakpoint
ALTER TABLE "app"."site_assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_assets" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_assets_management_context"
ON "app"."site_assets" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_assets"."site_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_assets"."site_id"
));
CREATE POLICY "site_assets_public_context"
ON "app"."site_assets" FOR SELECT
USING (
  "site_id" = "app"."current_public_site_id"()
  AND "status" = 'ready'
  AND "scan_status" = 'clean'
);
--> statement-breakpoint
ALTER TABLE "app"."site_content_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_content_entries" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_content_entries_context"
ON "app"."site_content_entries" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_content_entries"."site_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_content_entries"."site_id"
));
ALTER TABLE "app"."site_content_entry_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_content_entry_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_content_entry_versions_context"
ON "app"."site_content_entry_versions" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."site_content_entries" entry
  WHERE entry."id" = "site_content_entry_versions"."entry_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."site_content_entries" entry
  WHERE entry."id" = "site_content_entry_versions"."entry_id"
));
--> statement-breakpoint
ALTER TABLE "app"."governed_site_packages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."governed_site_packages" FORCE ROW LEVEL SECURITY;
CREATE POLICY "governed_site_packages_management_context"
ON "app"."governed_site_packages" FOR ALL
USING (
  "internal"."current_user_can_access_site_owner"("owner_agency_organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_site_owner"("owner_agency_organization_id")
);
CREATE POLICY "governed_site_packages_distributor_read"
ON "app"."governed_site_packages" FOR SELECT
USING (
  "status" = 'active'
  AND "current_version_id" IS NOT NULL
  AND "internal"."current_selected_distributor_is_governed_by"("owner_agency_organization_id")
);
ALTER TABLE "app"."governed_site_package_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."governed_site_package_drafts" FORCE ROW LEVEL SECURITY;
CREATE POLICY "governed_site_package_drafts_management_context"
ON "app"."governed_site_package_drafts" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."governed_site_packages" package
  WHERE package."id" = "governed_site_package_drafts"."package_id"
    AND "internal"."current_user_can_access_site_owner"(package."owner_agency_organization_id")
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."governed_site_packages" package
  WHERE package."id" = "governed_site_package_drafts"."package_id"
    AND "internal"."current_user_can_access_site_owner"(package."owner_agency_organization_id")
));
ALTER TABLE "app"."governed_site_package_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."governed_site_package_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "governed_site_package_versions_management_context"
ON "app"."governed_site_package_versions" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."governed_site_packages" package
  WHERE package."id" = "governed_site_package_versions"."package_id"
    AND "internal"."current_user_can_access_site_owner"(package."owner_agency_organization_id")
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."governed_site_packages" package
  WHERE package."id" = "governed_site_package_versions"."package_id"
    AND "internal"."current_user_can_access_site_owner"(package."owner_agency_organization_id")
));
CREATE POLICY "governed_site_package_versions_distributor_read"
ON "app"."governed_site_package_versions" FOR SELECT
USING (EXISTS (
  SELECT 1 FROM "app"."governed_site_packages" package
  WHERE package."id" = "governed_site_package_versions"."package_id"
    AND package."status" = 'active'
    AND "internal"."current_selected_distributor_is_governed_by"(package."owner_agency_organization_id")
));
--> statement-breakpoint
ALTER TABLE "app"."site_reference_usages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_reference_usages" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_reference_usages_context"
ON "app"."site_reference_usages" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_reference_usages"."site_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_reference_usages"."site_id"
));
--> statement-breakpoint
ALTER TABLE "app"."site_publishing_policies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_publishing_policies" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_publishing_policies_context"
ON "app"."site_publishing_policies" FOR ALL
USING (
  "internal"."current_user_can_access_site_owner"("organization_id")
)
WITH CHECK (
  "internal"."current_user_can_access_site_owner"("organization_id")
);
ALTER TABLE "app"."site_moderation_submissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_moderation_submissions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_moderation_submissions_context"
ON "app"."site_moderation_submissions" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_moderation_submissions"."site_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_moderation_submissions"."site_id"
));
ALTER TABLE "app"."site_moderation_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_moderation_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_moderation_events_context"
ON "app"."site_moderation_events" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."site_moderation_submissions" submission
  WHERE submission."id" = "site_moderation_events"."submission_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."site_moderation_submissions" submission
  WHERE submission."id" = "site_moderation_events"."submission_id"
));
ALTER TABLE "app"."site_preview_grants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."site_preview_grants" FORCE ROW LEVEL SECURITY;
CREATE POLICY "site_preview_grants_context"
ON "app"."site_preview_grants" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_preview_grants"."site_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "site_preview_grants"."site_id"
));
--> statement-breakpoint
ALTER TABLE "app"."route_claims" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."route_claims" FORCE ROW LEVEL SECURITY;
CREATE POLICY "route_claims_context"
ON "app"."route_claims" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "route_claims"."site_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "route_claims"."site_id"
));
ALTER TABLE "app"."route_claim_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."route_claim_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "route_claim_events_context"
ON "app"."route_claim_events" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."route_claims" claim
  WHERE claim."id" = "route_claim_events"."route_claim_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."route_claims" claim
  WHERE claim."id" = "route_claim_events"."route_claim_id"
));
--> statement-breakpoint
ALTER TABLE "app"."custom_domains" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."custom_domains" FORCE ROW LEVEL SECURITY;
CREATE POLICY "custom_domains_context"
ON "app"."custom_domains" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "custom_domains"."site_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."sites" site
  WHERE site."id" = "custom_domains"."site_id"
));
ALTER TABLE "app"."domain_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app"."domain_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "domain_events_context"
ON "app"."domain_events" FOR ALL
USING (EXISTS (
  SELECT 1 FROM "app"."custom_domains" domain
  WHERE domain."id" = "domain_events"."domain_id"
))
WITH CHECK (EXISTS (
  SELECT 1 FROM "app"."custom_domains" domain
  WHERE domain."id" = "domain_events"."domain_id"
));
