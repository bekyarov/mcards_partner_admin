# Implementation Baseline Inventory

## Snapshot identity

- Branch before implementation: `partner-admin-base`
- Commit: `0f780c9`
- Commit title: `feat: establish partner admin integration baseline`
- Implementation branch created from that commit: `feature/partner-admin-implementation`
- Working tree immediately after branch creation: clean
- Baseline verification: 56 tests passed; type-check, lint, and production build passed

This inventory prevents later phases from treating prototype breadth as production completion or rebuilding foundations that already exist.

## Package scripts at baseline

| Script | Command |
|---|---|
| `dev` | `next dev` |
| `build` | `next build` |
| `start` | `next start` |
| `lint` | `eslint` |
| `type-check` | `tsc --noEmit` |
| `test` | `vitest run` |
| `test:watch` | `vitest` |
| `db:generate` | `drizzle-kit generate` |
| `db:migrate` | `drizzle-kit migrate` |
| `db:seed:authorization` | `node --import tsx db/seeds/run-authorization-catalog.ts` |
| `db:push` | `drizzle-kit push` |
| `db:studio` | `drizzle-kit studio` |
| `docs:flow:build` | `node scripts/build-static-doc-flow-viewer.mjs` |
| `docs:api:render` | `node scripts/render-mcards-api-requirements-html.mjs` |
| `docs:build` | Documentation renderer composition |

P00 adds deterministic contract generation and implementation-spec validation to this set.

## Database migrations at baseline

| Migration | Principal responsibility |
|---|---|
| `0000_organization-foundation.sql` | Unified organizations and organization profiles |
| `0001_identity-access-foundation.sql` | Memberships, roles, permissions, scopes, platform access |
| `0002_invitations-audit-outbox.sql` | Invitations, batches, audit, outbox, attempts, idempotency |
| `0003_invitation-state-hardening.sql` | Invitation lifecycle constraints |
| `0004_tenant-rls-runtime.sql` | Tenant RLS and runtime policies |
| `0005_platform-membership-hardening.sql` | Platform membership constraints |
| `0006_schema-snapshot-sync.sql` | Schema snapshot synchronization |
| `0007_governance-transfers.sql` | Governance relationships and transfer workflow |
| `0008_membership-lifecycle-hardening.sql` | Membership validity and lifecycle constraints |
| `0009_support-elevation.sql` | Time-limited support elevation |
| `0010_platform-transfer-override.sql` | Controlled platform transfer override |
| `0011_mcards-mappings-launch.sql` | Connections, mappings, validation, launch/readiness |
| `0012_sudden_drax.sql` | Identity status, organization slug, Distributor profile hardening, removal of mCards user tokens |

## Production domain modules at baseline

| Module/platform area | Existing responsibilities |
|---|---|
| `modules/identity-access` | Request context, authorization, memberships, invitations, support, platform users |
| `modules/organizations` | Organizations, profiles, governance, transfers |
| `modules/governance-audit` | Append-only audit event service/schema |
| `modules/integrations-mcards` | Connections, mappings, validation probes, launch readiness |
| `platform/idempotency` | Idempotency domain and store |
| `platform/jobs` | Outbox enqueue, processing, worker dispatch |
| `platform/email` | Resend adapter and invitation templates |
| `platform/security` | Invitation-token protection |
| `platform/db` | Shared database/timestamp helpers |

The architecture target additionally requires applications/onboarding, program configuration, sites/publishing, cardholders/enrollment, engagement, ledger/analytics, moderation, storage, domains, verification, communications, and search/help modules.

## Local API routes at baseline

### Identity, organizations, governance, and support

- `/api/auth/[...all]`
- `/api/v1/invitations/[token]/accept`
- `/api/v1/session/organization`
- `/api/v1/users`
- `/api/v1/users/[userId]`
- `/api/v1/organizations/[organizationId]`
- `/api/v1/organizations/[organizationId]/distributors`
- `/api/v1/organizations/[organizationId]/distributors/[distributorId]`
- `/api/v1/organizations/[organizationId]/users`
- `/api/v1/organizations/[organizationId]/memberships/[membershipId]`
- `/api/v1/organizations/[organizationId]/invitations`
- `/api/v1/organizations/[organizationId]/invitations/[invitationId]`
- `/api/v1/organizations/[organizationId]/invitations/[invitationId]/resend`
- `/api/v1/organizations/[organizationId]/invitation-batches`
- `/api/v1/organizations/[organizationId]/invitation-batches/preflight`
- `/api/v1/organizations/[organizationId]/invitation-batches/[batchId]`
- `/api/v1/organizations/[organizationId]/invitation-batches/[batchId]/retry`
- `/api/v1/organizations/[organizationId]/invitation-batches/[batchId]/results.csv`
- `/api/v1/organizations/[organizationId]/transfers`
- `/api/v1/organizations/[organizationId]/transfers/[transferId]`
- `/api/v1/platform/organizations`
- `/api/v1/platform/support-elevations`
- `/api/v1/platform/support-elevations/[requestId]`
- `/api/v1/platform/transfers/[transferId]`

### mCards control plane and launch

- `/api/v1/platform/mcards/connections`
- `/api/v1/platform/mcards/connections/[connectionId]`
- `/api/v1/platform/distributors/[distributorId]/mcards-mappings`
- `/api/v1/platform/distributors/[distributorId]/mcards-mappings/[mappingSetId]/validate`
- `/api/v1/platform/distributors/[distributorId]/launch/readiness`
- `/api/v1/platform/distributors/[distributorId]/launch/go-live`
- `/api/internal/jobs/outbox`

### Legacy mCards routes requiring containment/replacement

- `/api/mcards/auth`
- `/api/mcards/campaigns`
- `/api/mcards/cardholders`
- `/api/mcards/cards`
- `/api/mcards/locations`

## Automated tests at baseline

| Suite | Coverage |
|---|---|
| `tests/identity-access/access-domain.test.ts` | Access paths and scope behavior |
| `tests/identity-access/authorization-policy.test.ts` | Authorization policy |
| `tests/identity-access/catalog.test.ts` | Role/permission catalog |
| `tests/identity-access/invitation-domain.test.ts` | Invitation lifecycle |
| `tests/integrations-mcards/integration-domain.test.ts` | Connection/mapping domain invariants |
| `tests/organizations/distributor-transfer-domain.test.ts` | Transfer state |
| `tests/organizations/governance-period.test.ts` | Governance interval rules |
| `tests/organizations/organization-domain.test.ts` | Organization invariants |
| `tests/platform/canonical.test.ts` | Canonical representation helpers |
| `tests/platform/database-timestamp.test.ts` | Database timestamp behavior |
| `tests/platform/email.test.ts` | Transactional email adapter/templates |
| `tests/security/auth-config.test.ts` | Authentication configuration |
| `tests/security/mcards-proxy-containment.test.ts` | Legacy proxy containment |

The baseline lacks comprehensive database integration, migration, route, browser E2E, accessibility, provider contract, provider failure, and release-gate suites.

## Known prototype authority at baseline

The following are useful visual/product references but are not production systems of record:

- `lib/network-builder/fixtures.ts`;
- `lib/network-builder/service.ts`;
- `lib/network-builder/prototype-created-distributors.ts`;
- `components/prototype/*`;
- `components/distributor/use-prototype-distributor-state.ts`;
- `components/app-preview/prototype-phone-app-preview.tsx`;
- `components/public/prototype-distributor-landing.tsx`;
- page builder preview/localStorage state;
- Distributor wizard localStorage-created records;
- card, app, features, currency, cardholder, campaign, journey, site, application, analytics, and public-page fixture state;
- prototype role switcher and debug scenario panel.

Each vertical phase must identify its exact replacement, migrate or reconcile durable state where required, switch behind a flag, observe, and remove only that capability's fallback.

## Baseline conclusion

Amber has substantial foundations but requires an evidence-based completion audit. Lyra, Mensa, and Norma have broad prototype UI coverage but little production persistence or provider integration. Phase status must therefore be based on exit gates, not apparent screen completeness.
