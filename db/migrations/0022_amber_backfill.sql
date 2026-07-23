-- Amber closure backfill. Every choice is fail-closed and locally authoritative.
-- No organization, role, governance relationship, or external identifier is
-- inferred from an mCards token, email, display name, or provider UUID.

INSERT INTO "app"."partner_profiles" ("organization_id")
SELECT organization.id
FROM "app"."organizations" AS organization
LEFT JOIN "app"."partner_profiles" AS profile
  ON profile.organization_id = organization.id
WHERE organization.type = 'partner'
  AND profile.organization_id IS NULL
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "app"."distributor_profiles" ("organization_id")
SELECT organization.id
FROM "app"."organizations" AS organization
LEFT JOIN "app"."distributor_profiles" AS profile
  ON profile.organization_id = organization.id
WHERE organization.type = 'distributor'
  AND profile.organization_id IS NULL
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "app"."membership_access_scopes" (
  "membership_id",
  "scope_type"
)
SELECT membership.id, 'organization_only'
FROM "app"."organization_memberships" AS membership
LEFT JOIN "app"."membership_access_scopes" AS scope
  ON scope.membership_id = membership.id
WHERE scope.membership_id IS NULL
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "app"."distributor_launches" (
  "distributor_organization_id",
  "state",
  "readiness_status",
  "readiness_version"
)
SELECT organization.id, 'mapping_required', 'unknown', 0
FROM "app"."organizations" AS organization
LEFT JOIN "app"."distributor_launches" AS launch
  ON launch.distributor_organization_id = organization.id
WHERE organization.type = 'distributor'
  AND launch.distributor_organization_id IS NULL
ON CONFLICT DO NOTHING;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'identity'
      AND table_name = 'users'
      AND column_name = 'role'
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'legacy global identity role remains after Amber backfill';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "app"."organization_memberships" AS membership
    LEFT JOIN "app"."membership_access_scopes" AS scope
      ON scope.membership_id = membership.id
    WHERE scope.membership_id IS NULL
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'check_violation',
      MESSAGE = 'organization membership remains without an explicit access scope';
  END IF;
END;
$$;
