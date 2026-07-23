# Data Architecture, Persistence, and Ownership

## Status

- Status: Proposed canonical data model
- Date: July 16, 2026
- Database platform: Supabase Postgres and Supabase Storage
- ORM and migration source: Drizzle ORM and Drizzle Kit
- Identity system: Better Auth only; no shared mCards end-user authentication
- Primary architecture sources:
  - [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md)
  - [Distributor Transfers and Multi-Organization Membership](../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)
  - [Site Builder Architecture and Publishing](../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md)
  - [Custom Domains](../specs/custom-domains-public-sites-2026-07-15_12-32-39_EEST.md)
  - [Batch Organization User Invitations](../specs/batch-organization-user-invitations-2026-07-15.md)
  - [Fully Functional Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## 1. Purpose

Define the complete logical data model, physical PostgreSQL organization, ownership rules, constraints, indexing, Row Level Security strategy, Supabase usage, Drizzle schema organization, migrations, storage, retention, and rollout for the production Partner Admin.

This document is the canonical cross-module persistence model. Capability documents continue to own workflow behavior and may add module-specific columns, but they must preserve the identities, ownership, relationships, and invariants defined here.

## 2. Decisions summary

### Accepted from existing specifications

- PostgreSQL owns organizations, access, applications, configuration, publishing, engagement intent, external mappings, audit, and asynchronous work.
- mCards owns issued-card operational state, balances, balance mutations, and settled transaction/activity facts.
- Partner Admin users, sessions, organizations, roles, and permissions never map into an mCards authentication principal. Connection-scoped external mappings relate local domain resources to mCards UUIDs.
- Agencies and Distributors are stable organizations connected by time-bound governance relationships.
- Distributor-owned records do not copy the current Agency ID.
- Historical facts retain immutable Distributor ID, attributed Agency ID, and occurrence time when Agency reporting requires attribution.
- Direct Distributor membership survives an Agency transfer; inherited access follows the active governance relationship.
- Publishable content uses a mutable draft and immutable published versions.
- Transaction facts, consent evidence, and audit events are append-only; current-state projections are replaceable.
- External effects use an outbox, idempotent workers, webhooks, and reconciliation.

### Proposed Supabase and Drizzle decisions

- Use Supabase as managed Postgres, backups, and object storage; continue using Better Auth rather than introducing Supabase Auth as a second identity system.
- Disable the Supabase Data API for application tables at first. All domain reads and writes go through authenticated Next.js/application services using Drizzle.
- Keep application tables out of `public` and use four schemas: `identity`, `app`, `internal`, and `analytics`.
- Use separate runtime and migration database URLs. Runtime uses a pooler appropriate to the deployment and `prepare: false` in transaction mode; migrations use a direct or session connection.
- Use a dedicated non-owner runtime database role without `BYPASSRLS`; never run application traffic as `postgres` or the migration owner.
- Use repository scoping as the primary authorization enforcement and selected PostgreSQL RLS policies as defense in depth.
- Use Supabase Storage through server-side adapters and signed URLs. The service-role key remains server-only because it bypasses Storage RLS.
- Use Drizzle as the single migration authority. Better Auth schema generation may update Drizzle source definitions, but production DDL is applied through reviewed Drizzle migrations.

## 3. Supabase deployment and access model

```text
Browser
  │ HTTPS; Better Auth cookie
  ▼
Next.js routes / server components
  │ RequestContext + application service
  ▼
Drizzle runtime connection ──> Supavisor/dedicated pooler ──> Supabase Postgres
  │
  ├──> Supabase Storage adapter ──> signed upload/download or server operation
  └──> Outbox ──> workers ──> mCards and other providers

CI/release migrator ──> direct/session database connection ──> reviewed Drizzle migrations
```

### 3.1 Database access

- `DATABASE_URL`: application and worker traffic. Use the deployment-appropriate Supabase pooler. Transaction mode requires prepared statements to be disabled.
- `MIGRATION_DATABASE_URL`: direct connection when reachable, otherwise session pooler. Use it for migrations, schema inspection, verification, and backup tooling.
- `DATABASE_READ_URL`: optional future read-only connection for analytics/support workloads; do not add it before workload evidence requires it.
- All connections use TLS and validated environment configuration.

### 3.2 Data API and browser access

The initial production application does not call `supabase.from(...)` for domain data. Better Auth is authoritative for sessions, so Supabase Data API policies based on `auth.uid()` would not identify the application user without an additional custom-JWT bridge.

Therefore:

- Disable the Data API if no other project consumer requires it.
- If it must remain enabled, expose only a deliberate `api` schema; never expose `identity`, `app`, `internal`, or `analytics` directly.
- Anonymous forms submit through rate-limited application routes, not direct database inserts.
- Supabase Realtime is deferred until a concrete workflow justifies its additional JWT/RLS model.

### 3.3 Storage access

- Store asset metadata and tenant ownership in `app.site_assets` or another owning application table.
- Use private buckets for drafts, imports, exports, and sensitive assets.
- Public published assets may use a dedicated public bucket or controlled CDN URL only after validation and publication.
- Uploads use server-created signed upload URLs or server streaming after authorization.
- Downloads use short-lived signed URLs when the object is not public.
- The Storage object key includes a non-authoritative organization/resource prefix for operations and cleanup; authorization uses the application metadata row, not the path alone.
- Service-role operations must recheck organization/resource authorization in the application service because the key bypasses Storage RLS.

## 4. PostgreSQL schemas and roles

### 4.1 Physical schemas

| Schema | Purpose | Exposure |
|---|---|---|
| `identity` | Better Auth identities, accounts, sessions, verification records | Server-only |
| `app` | Business entities and workflows owned by application modules | Server-only |
| `internal` | Audit, outbox, idempotency, provider mappings, webhooks, synchronization, support elevation | Server/worker-only |
| `analytics` | Derived aggregates, refresh state, and reporting projections | Server-only/read-only roles |
| `public` | No application tables; extension helpers only when unavoidable | Not an application API |
| `auth`, `storage`, other Supabase schemas | Owned by Supabase platform services | Do not modify except documented Storage policies |

Do not name the Better Auth schema `auth`; Supabase already owns that schema even when Supabase Auth is not the application identity provider.

### 4.2 Database roles

| Role | Intended use | Privileges |
|---|---|---|
| `app_migrator` | CI/release migrations | DDL and grants; no application traffic |
| `app_runtime` | Next.js requests | Required DML and function execution; no DDL, no role management, no `BYPASSRLS` |
| `app_worker` | Outbox/webhook/sync workers | Required DML for claimed work and target modules; no DDL |
| `app_readonly` | Controlled diagnostics/reporting | Selected views/projections only |

- Schema/table owners are not runtime roles.
- Passwords and connection grants are provisioned outside committed migration text where secrets would be required.
- Default privileges must not grant new tables to `public`, `anon`, or `authenticated`.
- `identity` and `internal` access is narrower than ordinary `app` access.

## 5. Common data conventions

### 5.1 Identifiers and references

- Use UUID primary keys with database defaults.
- Use explicit foreign keys for stable internal references.
- Slugs, hostnames, emails, provider IDs, and public reference strings are not primary keys.
- Use `ON DELETE RESTRICT` by default for business data.
- Use `ON DELETE CASCADE` only for true owned internals such as draft child rows, membership-role joins, or Better Auth session/account rows.
- Archive organizations and operational aggregates rather than cascading deletion.

### 5.2 Time

- Store instants as `timestamptz` and operate in UTC.
- Use explicit names: `occurred_at`, `valid_from`, `valid_until`, `scheduled_for`, `published_at`.
- Store organization time zone separately for scheduling and presentation.
- Use half-open validity intervals: `[valid_from, valid_until)`.
- Inject a clock into domain services; database timestamps remain the durable commit record.

### 5.3 Money, balances, points, and rates

- Store fiat amounts as signed `bigint` minor units plus ISO-4217 currency code.
- Never store monetary values as JavaScript floating point or PostgreSQL `real`/`double precision`.
- Store percentage rates as integer basis points when that precision is sufficient.
- Store configurable reward conversion rates as `numeric(20,8)` and map them to strings/decimal objects in TypeScript.
- Persist the units and rounding rule used by every balance-affecting calculation.

### 5.4 Text and normalized identifiers

- Preserve user-entered email/phone values separately from normalized lookup values.
- Use normalized email and E.164 phone where possible; never apply provider-specific destructive normalization.
- Use hashes of normalized contact values for privacy-aware duplicate lookup when plaintext lookup is unnecessary.
- Normalize hostnames to lowercase ASCII IDNA with no scheme, port, path, query, or fragment.
- Sanitize rich text and store only the supported document representation.

### 5.5 Statuses and enums

- Use PostgreSQL enums only for stable classifications such as organization type or relationship type.
- Use text plus named check constraints for workflow statuses that may evolve.
- Store status transition history for applications, transfers, enrollments, jobs, domains, and other operational workflows.
- Do not infer historical state only from the current status column.

### 5.6 JSONB

Use JSONB for:

- Versioned builder/configuration documents validated by Zod and a schema version.
- Provider payload snapshots with retention and redaction.
- Bounded metadata that is not queried as a core relationship.
- Durable preflight/result details whose shape varies by check.

Do not use JSONB as the sole representation for memberships, roles, entitlement decisions, ownership, governance, joins, uniqueness, current status, money, or frequently filtered reporting dimensions. A versioned, schema-validated entitlement constraint document is acceptable only when effective allow/deny state and query-critical limits are projected into typed rows.

### 5.7 Standard columns

Mutable records normally include `id`, `created_at`, `created_by_user_id`, `updated_at`, `updated_by_user_id`, and optional `archived_at`. Append-only facts omit `updated_at`. Drafts include `revision`. Published versions include `version_number`, `schema_version`, `source_revision`, canonical `content_hash`, `published_at`, and provenance.

## 6. High-level relationship model

This diagram shows the main ownership and persistence paths rather than every table in the
catalog. Nodes containing multiple table names represent one aggregate or a repeated
root/draft/version pattern. `app.organizations` represents both Agencies and Distributors;
`type` distinguishes the role, and `app.organization_relationships` stores time-bound
governance.

```mermaid
flowchart LR
    subgraph Identity[identity schema]
        USERS["users"]
        AUTH["accounts / sessions / verifications"]
    end

    subgraph App[app schema]
        ORGS["organizations<br/>(Agency or Distributor)"]
        RELS["organization_relationships<br/>(time-bound governance)"]
        TRANSFERS["distributor_transfers<br/>+ approvals / preflight / events"]

        MEMBERSHIPS["organization_memberships"]
        ACCESS["membership_roles<br/>+ role_templates / permissions<br/>+ access_scopes"]
        INVITES["invitations<br/>+ invitation_batches"]

        APPLICATIONS["distributor_applications<br/>+ reviews / consent / status events"]
        PROVISIONING["provisioning_drafts<br/>+ distributor_launches"]

        GRANTS["entitlement_grants<br/>+ grant events"]
        EFFECTIVE["effective_entitlements<br/>+ sources / limits"]
        FEATURES["distributor_features"]
        CONFIG["program_configurations<br/>+ draft / immutable versions / references"]

        SITES["sites<br/>+ draft / immutable versions"]
        SITE_CONTENT["assets / content entries<br/>+ governed packages / usages"]
        ROUTES["route_claims / custom_domains<br/>+ append-only events"]

        PEOPLE["people / person_contact_points"]
        FLOWS["signup_flows<br/>+ draft / immutable versions"]
        ENROLLMENTS["enrollments<br/>+ consent / status events"]
        CARDS["card_instances<br/>+ status events"]

        CONTACTS["contacts<br/>+ consent / suppressions / imports"]
        OFFERS["offers<br/>+ draft / immutable versions"]
        CAMPAIGNS["campaigns<br/>+ versions / messages / deliveries"]
        JOURNEYS["journeys<br/>+ versions / enrollments / executions"]

        STREAMS["transaction_streams"]
        FACTS["transaction_facts<br/>(append-only)"]
        CURRENT["transaction_current<br/>(replaceable projection)"]
        BALANCES["balance_operations / events<br/>+ balance_snapshots"]
    end

    subgraph Internal[internal schema]
        CONNECTIONS["external_connections"]
        MAPPINGS["external_mappings"]
        WEBHOOKS["webhook_events / sync_runs"]
        OUTBOX["outbox_jobs / job_attempts<br/>+ idempotency_keys"]
        AUDIT["audit_events<br/>(append-only)"]
    end

    subgraph Analytics[analytics schema]
        METRICS["distributor / agency / campaign<br/>daily metrics"]
        REFRESH["refresh_runs"]
    end

    MCARDS["mCards<br/>(issued-card state, balances,<br/>settled activity facts)"]

    USERS --> AUTH
    USERS --> MEMBERSHIPS
    MEMBERSHIPS --> ORGS
    MEMBERSHIPS --> ACCESS
    ORGS --> INVITES

    ORGS -->|parent Agency| RELS
    RELS -->|child Distributor| ORGS
    ORGS --> TRANSFERS
    TRANSFERS --> RELS

    ORGS -->|Agency-owned| APPLICATIONS
    APPLICATIONS --> PROVISIONING
    PROVISIONING -->|creates Distributor| ORGS

    ORGS --> GRANTS
    GRANTS --> EFFECTIVE
    EFFECTIVE --> FEATURES
    EFFECTIVE --> CONFIG

    ORGS --> SITES
    SITES --> SITE_CONTENT
    SITES --> ROUTES
    CONFIG --> SITES

    USERS -. optional controlled link .-> PEOPLE
    ORGS -->|Distributor-owned| FLOWS
    FLOWS --> ENROLLMENTS
    PEOPLE --> ENROLLMENTS
    ORGS -->|Distributor-owned| ENROLLMENTS
    ENROLLMENTS --> CARDS

    ORGS -->|Distributor-owned| CONTACTS
    PEOPLE -. optional link .-> CONTACTS
    ORGS --> OFFERS
    ORGS --> CAMPAIGNS
    OFFERS --> CAMPAIGNS
    CONTACTS --> CAMPAIGNS
    CAMPAIGNS --> JOURNEYS

    CONNECTIONS --> MAPPINGS
    CONNECTIONS --> WEBHOOKS
    MAPPINGS --> MCARDS
    CARDS --> MAPPINGS
    MCARDS --> STREAMS
    ORGS -->|Distributor-owned| STREAMS
    STREAMS --> FACTS
    FACTS --> CURRENT
    CARDS --> BALANCES
    BALANCES --> MCARDS

    ORGS -. scopes .-> OUTBOX
    OUTBOX --> MCARDS
    ORGS -. scopes .-> AUDIT
    FACTS --> METRICS
    CAMPAIGNS --> METRICS
    METRICS --> REFRESH
```

## 7. Logical table catalog

Columns listed below are the identifying and behaviorally important columns, not every audit timestamp or descriptive field.

### 7.1 Identity

Physical schema: `identity`. Owner: Better Auth integration and `identity-access` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `users` | `id`, normalized unique `email`, `email_verified`, `name`, `image`, timestamps | One login identity. Remove the global domain role and mCards token/resource columns after migration. |
| `accounts` | `id`, `user_id`, `provider_id`, `account_id`, provider token fields; unique `(provider_id, account_id)` | Better Auth credential/provider account. Provider tokens are encrypted where retained. |
| `sessions` | `id`, `user_id`, unique token/hash, `expires_at`, IP/user-agent metadata | Better Auth sessions. Cascade from user is acceptable. |
| `verifications` | Better Auth generated identifier/value/expiry fields | Better Auth verification and recovery. Exact schema follows the installed Better Auth generator. |
| `user_preferences` | `user_id` PK, `last_organization_id`, locale, time zone, accessibility/preferences JSONB | Non-authoritative user experience preferences. Last organization never grants access. |

Better Auth schema changes are generated against the installed version, reviewed into Drizzle definitions, and applied through the same migration chain as the rest of the application.

### 7.2 Organizations, governance, and transfers

Physical schema: `app`. Owner: `organizations` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `organizations` | `id`, `type`, `name`, `status`, `time_zone`, `default_currency`, `archived_at` | Stable identity for Agency or Distributor. Public/admin handles are route claims, not identity fields. |
| `agency_profiles` | `organization_id` PK/FK, legal/support/billing profile fields | Agency-only extension. A trigger or service invariant verifies organization type. |
| `distributor_profiles` | `organization_id` PK/FK, `vertical`, lifecycle fields | Distributor-only extension. Resolve the current Agency from the indexed governance relationship until profiling proves a cache is needed. |
| `organization_relationships` | `id`, `type`, `parent_organization_id`, `child_organization_id`, `valid_from`, `valid_until`, `status` | Time-bound governance history. No overlapping active `governs` range for one Distributor. |
| `distributor_transfers` | `id`, Distributor/source/target Agency IDs, status, requester, schedule, reason, history policy, idempotency key | Transfer aggregate and immutable completion record. |
| `transfer_status_events` | transfer, from/to status, actor/job, reason/error code, occurred_at; append-only | Complete workflow and execution history without relying on the root's current status. |
| `transfer_approvals` | `id`, `transfer_id`, `side`, decision, actor, decided_at, reason; unique `(transfer_id, side)` | Source, target, and audited platform approval/override. |
| `transfer_preflight_checks` | `id`, `transfer_id`, `check_key`, status, blocking, details JSONB, checked_at | Durable entitlement/integration/domain/workflow preflight. |
| `transfer_history_policies` | `transfer_id` PK, source/target visibility flags, effective time, details | Explicit historical visibility contract. |

Current governance means `type = 'governs'`, `status = 'active'`, and database transaction time inside `[valid_from, valid_until)`. Authorization, transfer locks, and RLS helpers use this one predicate. The exclusion constraint covers every status that can confer access; a future or expired interval never grants access merely because status was updated early or late.

### 7.3 Memberships, roles, permissions, and invitations

Physical schema: `app`. Owner: `identity-access` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `organization_memberships` | `id`, `user_id`, `organization_id`, status, `valid_from`, `valid_until`; no overlapping active period for the same user/organization | Direct membership period. A later rejoin may create a new non-overlapping period. |
| `permissions` | stable string `key` PK, description, risk level | Canonical granular permission vocabulary. |
| `role_templates` | `id`, scope type (`platform`, `agency`, `distributor`), stable `key`, name, optional owner organization, assignability rank, archived_at | Scope-compatible role definition. Platform-managed roles have no owner and unique `(scope_type, key)`; a future custom role has an owner and unique `(owner_organization_id, key)`. |
| `role_template_permissions` | role-template/permission composite PK | Permission grants. |
| `platform_memberships` | `id`, `user_id`, status, `valid_from`, `valid_until` | Platform admin/support access, separate from the two organization types. |
| `platform_membership_roles` | platform-membership/role-template composite PK, grant metadata | Platform role assignment. |
| `membership_roles` | membership/role-template composite PK, granted_by, granted_at | One or more compatible roles per membership. |
| `membership_access_scopes` | `membership_id` PK, scope type (`organization_only`, `all_governed`, `selected_distributors`) | Separates role from resource reach. |
| `membership_scope_distributors` | membership/distributor composite PK | Selected inherited Distributor scope. |
| `invitations` | organization, normalized email, invited user, role, scope, token hash, status, expiry, inviter; one pending invitation per organization/email | Secure membership proposal. |
| `invitation_scope_distributors` | invitation/distributor composite PK | Scope snapshot revalidated at acceptance. |
| `invitation_batches` | organization, requester, status, source, idempotency key, counts, timestamps | Durable batch orchestration. |
| `invitation_batch_rows` | batch, row number, normalized email, resolved user, effective role/scope, decision, status, invitation, error | Durable per-recipient review/result. |
| `invitation_batch_row_distributors` | row/distributor composite PK | Per-row selected scope. |
| `access_review_campaigns` | organization, period, status, reviewer, due date | Periodic membership review. |
| `access_review_items` | campaign, membership, decision, reviewer, completed_at | Individual access certification result. |

The initial release ships only platform-managed role templates. Custom roles remain a schema-compatible extension but are not enabled until permission-subset rules, assignability, lifecycle, and cross-organization copying have complete product semantics. Invitations assign one role initially; multiple membership roles remain supported for deliberate administrator changes.

A membership grants access only when `status = 'active'` and the database transaction time is inside `[valid_from, valid_until)`. Services and RLS helpers share this exact predicate. Ending access closes the interval and records the lifecycle/audit event; it does not reinterpret an expired interval as current because a stale status remains.

### 7.4 Distributor applications, provisioning, and launch

Physical schema: `app`. Owner: `applications-onboarding` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `distributor_applications` | `id`, `agency_organization_id`, company/contact fields, desired vertical, status, submitted_at, applicant identity/consent, approved Distributor reference | Agency-owned prospect/application. |
| `application_status_events` | application, from/to status, actor, occurred_at, reason | Append-only lifecycle history. |
| `application_consent_events` | application, purpose, policy version, action/evidence reference, occurred_at; append-only | Applicant consent evidence separated from mutable application workflow state. |
| `application_reviews` | application, reviewer, decision/recommendation, notes, revision | Review work without overwriting the application. |
| `provisioning_drafts` | application or Distributor reference, schema version, revision, document JSONB, updated_by | Durable Identity/Card/Features/Benefits/Review draft. |
| `distributor_launches` | Distributor, status, activated_at, suspended_at, suspension reason | Launch and operational lifecycle. |
| `launch_check_results` | Distributor, check key, status, blocking, evidence JSONB, evaluated_at | Derived-but-durable readiness result and diagnostics. |

Application approval is idempotent and transactionally creates the Distributor organization, governance relationship, baseline program roots and entitlement grants, launch record, owner invitation, audit events, and outbox jobs.

### 7.5 Entitlements and program configuration

Physical schema: `app`. Owner: `program-config` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `feature_catalog` | stable `key` PK, category, availability, configuration schema/version, archived_at | Platform feature/module definition. |
| `entitlement_grants` | `id`, subject organization, feature key, source kind/source organization/source reference, status, valid range, transfer behavior, constraint schema/version/hash and JSONB; unique provenance key | One provenance-preserving grant. Issued terms are immutable; renewal or changed limits issue a new grant, while lifecycle transitions append an event. |
| `entitlement_grant_events` | grant, from/to status, actor/source, reason, occurred_at; append-only | Suspension, revocation, expiry observation, transfer review, and reinstatement history. |
| `effective_entitlements` | subject organization/feature PK, effective status, algorithm version, source revision, evaluated_at, next-recompute-at | Replaceable resolution projection; never the source of grant history. |
| `effective_entitlement_sources` | subject organization/feature/grant composite key | Relational provenance for every grant contributing to the effective result. |
| `effective_entitlement_limits` | subject organization/feature/limit key, typed numeric/text value and unit | Query-critical merged limits without opaque authorization JSON. |
| `distributor_features` | Distributor/feature composite key, enabled, configuration JSONB | Distributor selection. Publication/enablement validates the effective entitlement instead of pinning one arbitrary grant. |
| `merchant_categories` | stable code PK, label, taxonomy/provider metadata, status | Normalized merchant-category reference catalog. |
| `merchant_locations` | `id`, owner organization, external mapping, category code, name/address summary, status, last synced | Scoped read model of mCards/provider merchant locations. |
| `program_configurations` | `id`, Distributor, type (`brand`, `card_product`, `app`, `benefit_program`, `currency`), stable key, lifecycle, published version pointer; unique active `(Distributor, type, key)` | Typed configuration aggregate root. Supports one or multiple instances according to type policy. |
| `program_configuration_drafts` | configuration ID unique, revision, schema version, typed document JSONB, based-on version, updater | One mutable draft per configuration root. |
| `program_configuration_versions` | configuration/version unique, type/schema version, immutable document, canonical content hash, source revision, publisher/provenance | Published configuration history. |
| `program_configuration_references` | configuration version, reference kind, field path, typed nullable target FKs (merchant category/location, site asset, external mapping, or other approved target); exactly one target | Extracted references with database integrity for validation and impact analysis. New target classes require a migration, not an unchecked type/ID pair. |

This three-table configuration pattern is not EAV: `type` is a closed discriminator, every type has a dedicated Zod/domain contract, and relationships used for integrity are projected relationally. It removes twelve nearly identical tables, one-off publication implementations, and schema drift while preserving stable configuration IDs and version-specific external mappings.

Grant mutations and their affected effective-entitlement rows update in one transaction. Because validity changes with time even without a write, the resolver records the next `valid_from`/`valid_until` boundary. Authorization may use the projection only before that boundary and for the expected algorithm/source revision; otherwise it recomputes or fails closed. A scheduled refresh improves latency but is not the correctness boundary.

### 7.6 Moderation and publication coordination

Physical schema: `app`. Owner: source configuration module for the resource; queue/query ownership in `governance-audit`.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `moderation_policies` | `id`, owner organization, resource type, stable key, status, current-version pointer | Direct-versus-reviewed policy identity and lifecycle. |
| `moderation_policy_versions` | policy/version unique, immutable mode/reviewer/escalation/effective rules, publisher, published_at | Exact policy evaluated and pinned by a submission/publication decision. |
| `moderation_submissions` | policy version, source organization, target Distributor, resource type/id, fixed draft revision/version reference, status, submitter | Shared approval workflow envelope for immutable submitted content. |
| `moderation_decisions` | submission, reviewer, decision, reason, decided_at; append-only | Approval, rejection, or requested changes. |

Moderation is one intentionally polymorphic workflow boundary, not a generic repository for domain data. Each resource type registers a module-owned validator and immutable submission snapshot. Successful publication is represented by the module's immutable version row and current pointer; accountability is represented by `internal.audit_events`. A second generic publication-event copy is not maintained.

### 7.7 Site builder, assets, and domains

Physical schema: `app`. Owner: `sites-publishing` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `sites` | `id`, `owner_organization_id`, site type, status, preset provenance, published-version pointer, moderation policy | Site aggregate. Owner organization type must match site type; Distributor sites do not copy current Agency ownership. Public handles are `route_claims`; the unique draft FK replaces a redundant draft pointer. |
| `site_drafts` | `site_id` unique, revision, schema version, document JSONB, based-on version, updater | One mutable working draft. |
| `site_versions` | site/version unique, source revision, schema version, immutable document, canonical content hash, publisher, provenance | Reproducible published snapshot. |
| `site_assets` | site, owner organization, storage bucket/key/object version, media type, bytes, checksum, state, scan result, delivery path | Application ownership and stable object identity for Supabase Storage assets. Origins and signed URLs are resolved at delivery time. |
| `site_content_entries` | `id`, site/owner, key, entry type, current-version pointer, lifecycle | Reusable content identity. Current pointer is nullable only during transactional creation. |
| `site_content_entry_versions` | entry/version unique, schema version, immutable validated content JSONB, creator, created_at | Immutable reusable-content values. |
| `governed_site_packages` | `id`, Agency organization, stable key, status, published-version pointer | Agency-owned upstream theme tokens, legal disclosures, attribution, support, and required-language identity. |
| `governed_site_package_drafts` | package unique, revision, schema version, typed document | Mutable governed-content proposal. |
| `governed_site_package_versions` | package/version unique, immutable document, canonical content hash, publisher, published_at | Exact upstream values that Distributor field ownership may reference. |
| `site_asset_usages` | site, draft XOR version, asset FK, page/section IDs, field path | Extracted reference projection for deletion protection and impact analysis. |
| `site_content_entry_usages` | site, draft XOR version, content-entry-version FK, page/section IDs, field path | Extracted pinned reusable-content reference projection. |
| `site_governed_package_usages` | site, draft XOR version, governed-package-version FK, page/section IDs, field path | Extracted inherited/locked upstream reference projection. |
| `site_binding_usages` | site, draft XOR version, binding type/path, reference kind, typed nullable source FKs, page/section IDs, snapshot/dynamic behavior; exactly one source target | Extracted operational-binding projection with database reference integrity. |
| `route_claims` | `id`, namespace, normalized value, target organization/site, kind (`primary`, `alias`, `reservation`, `tombstone`), status, optional redirect target, cooldown expiry; unique `(namespace, normalized_value)` | One durable reservation row per public value. It may transition through release, cooldown, and policy-approved reassignment without creating a colliding row. |
| `route_claim_events` | route claim, from/to kind/status/target, actor, reason, occurred_at; append-only | Auditable handle assignment, redirect, tombstone, release, and reassignment history. |
| `site_moderation_snapshots` | moderation submission PK/FK, site, submitted draft revision, schema version, immutable submitted document/snapshot | Site-owned typed submission payload unaffected by later working-draft edits. Workflow status and decisions remain in the shared moderation tables. |
| `site_preview_grants` | site, draft revision, user, nonce hash, expires/revoked timestamps | Optional revocable server-backed preview access. |
| `custom_domains` | `id`, site, normalized unique hostname, kind, status, primary flag, provider IDs/status, verification JSONB, timestamps | Exact-host routing and TLS lifecycle. |
| `domain_events` | domain, event type, old/new state, actor/job, metadata, occurred_at | Append-only domain history. |

Required uniqueness includes one draft per site, unique `(site_id, version_number)`, one route claim per normalized namespace value, globally unique hostname reservations, and at most one active primary domain per site.

#### Embedded page and section model

`site_drafts.document` and `site_versions.document` are typed documents rather than opaque arbitrary JSON:

```text
SiteDocument
├── schemaVersion
├── theme, navigation, SEO, and footer
├── field ownership keyed by stable target IDs and paths
└── ordered pages[]
    ├── stable page ID, functional page type, path, navigation, and SEO
    └── ordered sections[]
        ├── stable section ID
        ├── section type + definition version + variant
        ├── enabled state
        ├── typed content validated by the section registry
        ├── typed semantic appearance settings
        └── controlled operational bindings
```

Site type and preset provenance live on the relational aggregate and published snapshot, not in the editable document. Section definitions, presets, Zod schemas, variants, renderers, and deterministic migrations are versioned application code in the first release. Agency-governed values are data in immutable governed-package versions. Section instances remain embedded so a draft revision and published snapshot are atomic. The usage tables provide relational reference integrity and queryability for assets, pinned library versions, governed package versions, and operational bindings. The complete contract and initial twenty-section catalog are defined in [Site Builder, Sections, Publishing, and Domains](08-site-builder-publishing-and-domains.md).

### 7.8 People, enrollment, verification, and cards

Physical schema: `app`. Owner: `cardholders-enrollment` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `people` | `id`, optional unique `user_id`, created/merged/archived metadata | A person independent of a Distributor enrollment. Avoid global-unique contact assumptions. |
| `person_contact_points` | person, type, encrypted value, normalized hash, verified_at, primary flag | Protected lookup/contact data. Plain normalized values may be retained only when operationally required. |
| `signup_flows` | `id`, Distributor, stable key, status, published-version pointer | Public enrollment-flow identity and lifecycle. |
| `signup_flow_drafts` | signup flow unique, revision, schema version, typed fields/eligibility/consent/verification document | Mutable public signup contract. |
| `signup_flow_versions` | flow/version unique, immutable public contract, canonical content hash, publisher, published_at | Exact flow enforced for a public signup and referenced by site bindings. |
| `enrollments` | `id`, Distributor, person, source signup-flow version/site version, status, display/profile fields, invited/verified/activated/suspended timestamps; unique `(distributor_id, person_id)` | Person participation in one Distributor program with acquisition provenance. |
| `enrollment_status_events` | enrollment, from/to status, actor, reason, occurred_at | Append-only lifecycle. |
| `verification_challenges` | enrollment/person, channel, destination hash, token/code hash, status, expires_at, attempts, sent_at | Signup verification without plaintext codes. |
| `enrollment_consent_events` | enrollment, purpose, channel, action (`granted`, `withdrawn`, `expired`, `corrected`), policy version, source/evidence reference, occurred_at; append-only | Enrollment/legal consent evidence ledger. Effective state is derived from ordered valid events. |
| `effective_enrollment_consents` | enrollment/purpose/channel projection, current state, governing event, evaluated_at, next-recompute-at | Replaceable current-consent projection for bounded authorization queries. |
| `card_instances` | `id`, enrollment, card product/version, status, external mapping reference, issued/activated/suspended timestamps | Local representation of an mCards-issued card. |
| `card_status_events` | card instance, external/local status, occurred_at, source, raw event reference | Append-only operational status history. |

The identity user and person are linked only after controlled authentication or claim. Email equality alone must not silently merge identities across organizations.

### 7.9 Contacts, imports, campaigns, journeys, and delivery

Physical schema: `app`. Owner: `engagement` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `contacts` | `id`, Distributor, optional person/enrollment, encrypted contact values, normalized hashes, status, source | Distributor-owned engagement contact. |
| `contact_sources` | contact, Distributor, type, provider/import reference, captured_at | Provenance for contacts and consent. |
| `contact_consent_events` | contact, channel, purpose, action, policy version, evidence/source reference, occurred_at; append-only | Channel-consent evidence ledger. A withdrawal is a new event, never an update to evidence. |
| `effective_contact_consents` | contact/channel/purpose projection, current state, governing event, evaluated_at, next-recompute-at | Replaceable send-time consent projection. Suppressions are still evaluated independently. |
| `contact_suppressions` | Distributor, channel, normalized destination hash, reason, source, valid range | Send-time suppression independent of contact row. |
| `contact_flows` | `id`, Distributor, stable key, status, published-version pointer | Approved lead/contact field, consent, routing, and success-behavior identity. |
| `contact_flow_drafts` | contact flow unique, revision, schema version, typed document | Mutable approved contact contract; arbitrary webhook configuration is prohibited. |
| `contact_flow_versions` | flow/version unique, immutable public contract, canonical content hash, publisher, published_at | Exact contact contract referenced by a published site. |
| `lead_submissions` | Distributor/site/site version/contact-flow version, idempotency hash, status, resulting contact, encrypted bounded response document, attribution, submitted_at | Durable public lead intake with schema provenance and short raw-response retention. |
| `contact_imports` | Distributor, storage asset, status, schema/mapping, counts, requester | Asynchronous import aggregate. |
| `contact_import_rows` | import, row number, normalized hashes, parsed data JSONB, decision, status, contact, error | Durable row result; raw PII retention is limited. |
| `audiences` | Distributor, name, mode (`dynamic`/`snapshot`), definition JSONB, status | Audience definition. |
| `audience_members` | audience, contact/enrollment, snapshot revision/time | Materialized recipients for reproducible sends. |
| `offers` | `id`, Distributor, kind (`perk`, `discount`, `cashback`, `boost`, `benefit`), status, draft/published pointers, external mapping state | Stable promotional-value aggregate distinct from program-wide benefit policy and message delivery. |
| `offer_drafts` | offer unique, revision, schema version, typed value/copy/eligibility/schedule document | Mutable offer proposal. |
| `offer_versions` | offer/version unique, immutable document, canonical content hash, publisher, published_at | Public/app-safe published offer or perk snapshot. |
| `offer_reference_usages` | offer version, reference kind, typed merchant-category/location/configuration/asset FK, field path; exactly one target | Eligibility, merchant, configuration, and asset integrity/impact projection. |
| `campaigns` | `id`, Distributor, type, status, schedule, draft/published pointers, external mapping state | Campaign aggregate. |
| `campaign_drafts` | campaign unique, revision, schema version, document JSONB | Mutable content/audience/channel draft. |
| `campaign_versions` | campaign/version unique, immutable document, canonical content hash, publisher, published_at | Approved campaign snapshot. |
| `campaign_offer_versions` | campaign version/offer version composite key | Pins the exact offers promoted by a published campaign. |
| `campaign_status_events` | campaign, from/to status, actor/job, reason, occurred_at; append-only | Scheduling, cancellation, publication, execution, and terminal-state history. |
| `campaign_messages` | campaign version, channel, template/content reference, provider template mapping | Channel-specific message intent. |
| `message_deliveries` | message, contact/enrollment, protected contact-point reference, channel, destination hash, status, provider ID, scheduled/sent timestamps, attributed Agency | Per-recipient durable delivery without copying plaintext destination into the delivery row. |
| `delivery_events` | delivery, provider event ID, type, occurred_at, received_at, payload JSONB; unique provider event | Append-only delivery history. |
| `journeys` | `id`, Distributor, status, draft/published pointers | Automated lifecycle definition. |
| `journey_drafts` | journey unique, revision, schema version, document JSONB | Mutable trigger/step draft. |
| `journey_versions` | journey/version unique, immutable document, publication metadata | Published journey definition. |
| `journey_enrollments` | journey version, contact/enrollment, state, entered/exited timestamps | Recipient journey state. |
| `journey_step_executions` | journey enrollment, step key, scheduled/executed state, idempotency key | Durable step execution. |

The terms are intentionally distinct: a **benefit program configuration** defines program-wide reward and eligibility policy; an **offer/perk** is a publishable, commonly time- or merchant-scoped value proposition; a **campaign** selects an audience, channels, message, schedule, and optionally pinned offer versions. The site and cardholder app consume only registered public DTOs from published configuration, offer, or campaign versions.

Consent projections follow the same freshness rule as entitlement projections: a decision may use them only before their next known policy/expiry boundary and after all relevant events through the required watermark. Message execution rechecks consent and suppression immediately before provider submission; campaign audience materialization is not consent authorization.

### 7.10 Ledger, balances, transactions, analytics, and exports

Physical schemas: `app` for operational records, `analytics` for derived projections. Owner: `ledger-analytics` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `transaction_streams` | `id`, connection, provider transaction ID, Distributor; unique `(connection_id, provider_transaction_id)` | Stable identity for one provider transaction across pending, settled, reversed, and corrected facts. |
| `transaction_facts` | stream, enrollment/card references, attributed Agency, provider version/event ID, fact type/status, amount minor, currency, merchant fields, occurred_at, received_at, optional superseded fact; unique provider fact key | Append-only provider facts. Corrections and status changes create a new fact that supersedes or advances the prior fact. |
| `transaction_current` | stream PK, effective fact unique FK, resolver version, resolved_at | Replaceable operational projection maintained with fact ingestion/reconciliation. Never the source for historical reporting. |
| `activity_events` | Distributor, enrollment/card, attributed Agency, provider key, type, value JSONB, occurred_at | Non-transaction operational activity. |
| `balance_operations` | Distributor, card/enrollment, actor, permission/access path, idempotency key, type, amount/points, status, provider reference, reason | Intent and result for sensitive Currency API mutations. |
| `balance_operation_events` | operation, attempt/provider event, from/to status, result/error code, occurred_at; append-only | Complete sensitive-mutation execution and reconciliation history. |
| `balance_snapshots` | card/enrollment, balance minor/points, currency/unit, provider time, observed_at | Observed balance history/freshness. |
| `exports` | organization, Distributor scope, type, filters JSONB, requester, status, expiry, row count | Asynchronous export request. |
| `export_files` | export, private storage bucket/key, checksum, bytes, encryption metadata, expires_at | Generated export artifact. |
| `analytics.distributor_daily_metrics` | date, Distributor, attributed Agency, dimensions, counts/amounts; unique metric grain | Distributor time-series aggregate. |
| `analytics.agency_daily_metrics` | date, Agency, dimensions, counts/amounts; unique metric grain | Portfolio aggregate preserving historical attribution. |
| `analytics.campaign_daily_metrics` | date, campaign/version/channel, delivery and engagement counts | Campaign reporting. |
| `analytics.refresh_runs` | projection key, status, watermark, started/completed, error | Aggregate freshness and recovery. |

Raw transaction and activity facts remain the source for recomputation. Provider ordering rules must be explicit per connection; a late event cannot replace a newer fact merely because it arrived later. Ingestion inserts the fact and advances `transaction_current` in one transaction when the resolver says it wins. Reconciliation can rebuild the projection from facts. Current-state and analytics aggregates are replaceable projections, not authoritative business records.

### 7.11 Integrations, webhooks, synchronization, jobs, and idempotency

Physical schema: `internal`. Owner: `integrations` and platform job infrastructure.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `external_connections` | owner organization, provider, environment, status, encrypted credential reference, capabilities, health | Provider connection without plaintext secrets. |
| `external_mappings` | provider, connection, local resource type/ID, external resource type/ID, status; unique both mapping directions | Stable local/provider identity mapping. Polymorphism is deliberate and isolated here. |
| `webhook_events` | provider, external event ID, signature status, received_at, event type, payload JSONB, processing state; unique provider event | Store/deduplicate before processing. |
| `sync_runs` | connection, resource type, mode, status, cursor/watermark, counts, timestamps, error | Observable synchronization/reconciliation execution. |
| `sync_cursors` | connection/resource/scope unique, cursor, watermark, updated_at | Incremental synchronization position. |
| `outbox_jobs` | type/schema version, aggregate/resource reference, organization scope, bounded safe payload JSONB, idempotency key, status, priority, available_at, lease, attempts; unique idempotency key | Transactional external work queue. Payloads are reference-oriented and schema-validated, not copies of secrets or large PII. |
| `job_attempts` | job, attempt number, worker, started/completed, outcome, error code/detail | Durable retry diagnostics. |
| `idempotency_keys` | actor/organization/operation/key unique, canonical request hash, state, safe response envelope or resource reference, expires_at | API command replay and conflict prevention without retaining arbitrary request/response bodies. |
| `transactional_notifications` | organization/resource, target contact-point reference, template key/version, channel, destination hash, status, provider ID, scheduled/sent timestamps | Invitation, verification, provisioning, transfer, and security notifications distinct from marketing messages. Destination is resolved through a protected contact resource. |
| `transactional_notification_events` | notification, provider event ID/type, occurred/received timestamps, payload JSONB | Append-only transactional-delivery history. |

Raw webhook/provider payloads have a shorter retention than normalized facts unless an operational or legal need requires otherwise. Every generic integration envelope has a registered provider/event schema and a normalization owner. Secrets, full tokens, unnecessary message bodies, and broad contact payloads are never stored in job, event, or idempotency metadata.

### 7.12 Audit, support, and platform operations

Physical schema: `internal`. Owner: `governance-audit` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `audit_events` | actor user/type, selected organization, access path, inherited Agency, target type/ID, action, request ID, before/after metadata, occurred_at | Immutable accountability record. Partition when scale requires it. |
| `support_cases` | organization/resource references, requester, status, severity, assigned user, safe summary, timestamps | Structured operational support. |
| `support_access_elevations` | support user, organization/scope, permissions, approver, reason, valid range, revoked_at | Time-limited audited support access. |
| `security_events` | actor/IP/session, event type, risk, resource, metadata, occurred_at | Authentication, abuse, and policy-denial events without sensitive payloads. |
| `feature_flags` | stable key, description, default state, owner, expiry | Platform rollout definition. |
| `organization_feature_flags` | flag/organization unique, state, cohort, valid range, actor | Organization-level rollout override. |

Audit is not an analytics event stream. Product analytics must not receive raw emails, tokens, unredacted PII, or sensitive audit details.

### 7.13 Education, help, and onboarding progress

Physical schema: `app` when repository-owned; provider mappings may live in `internal`. Owner: `education-support` module.

| Table | Important columns and constraints | Purpose |
|---|---|---|
| `help_articles` | stable key, audience/capability metadata, status, current version, owner, review date | Article identity and lifecycle. |
| `help_article_versions` | article/version unique, content/document, author, published_at | Immutable published help content. |
| `help_context_mappings` | stable route/capability key, article, role, vertical, priority | Contextual help resolution. |
| `onboarding_progress` | user, organization, module/check key, state, completed_at, source; unique progress grain | Role/organization-specific guidance progress. |
| `help_feedback` | article version, user/organization optional, rating/category, safe comment, created_at | Article usefulness signal. |

If a hosted help platform is selected, retain stable local capability mappings and external mappings while avoiding duplicate editable article authority.

## 8. Critical invariants and database enforcement

| Invariant | Enforcement |
|---|---|
| A Distributor has at most one active governing Agency | GiST exclusion constraint over Distributor and governance `tstzrange`, plus service lock |
| Governance interval is valid | Check `valid_until IS NULL OR valid_until > valid_from` |
| Public handles cannot collide with aliases/tombstones | Unique `(namespace, normalized_value)` in the single `route_claims` registry |
| At most one active membership per user/organization | Partial unique index for active status and/or exclusion constraint preventing overlapping validity ranges |
| Roles match organization type | Composite FK/trigger or transaction validation plus constraint tests |
| Selected Distributor scope is currently governed | Validate at invite preflight, submit, acceptance, and protected request |
| One pending invitation per organization/email | Partial unique index on normalized email where status is pending |
| One active working draft per aggregate | Unique root foreign key on each draft table |
| Published versions are immutable | Revoke update/delete from runtime; optional trigger rejecting mutation |
| Version numbers do not collide | Unique `(aggregate_id, version_number)` |
| A current-version pointer cannot cross aggregates | Composite FK `(aggregate_id, published_version_id)` to the version's `(aggregate_id, id)`; same rule for content-entry current versions |
| Configuration type is stable across root/draft/version | Root discriminator copied only as a checked indexed mirror, or validation joins the root before every write; document schema selected by the root type |
| An embedded reference projection has one source | Check exactly one of `draft_id`/`version_id`, composite FK to the same site, typed target FK, and transactionally replace draft usages |
| A route claim targets a valid resource for its namespace | Check target shape plus service/constraint trigger; unique namespace/value reservation and append-only transition events |
| One primary active domain per site | Partial unique index on `site_id` where active and primary |
| Domain hostname is globally reserved | Unique normalized hostname including disabled cooldown/tombstone policy |
| One enrollment per person/Distributor | Unique `(distributor_organization_id, person_id)` |
| External events are not applied twice | Unique `(provider, external_event_id)` and idempotent handler |
| Provider resource maps one-to-one in a connection | Unique local and external mapping indexes |
| Historical Agency attribution cannot change | No update grant/immutable trigger on fact fields |
| Consent evidence cannot be rewritten | Insert-only event grants; corrections and withdrawals append new events |
| Provider transaction corrections retain history | Immutable fact rows plus unique provider version/event identity and explicit supersession |
| Current transaction fact belongs to its stream | Composite FK from `(stream_id, effective_fact_id)` to the fact's `(stream_id, id)` |
| Completed transfers cannot change | State/trigger guard and no ordinary update path |
| Audit events are append-only | Insert-only grant; no runtime update/delete |
| Job/API retries do not duplicate effects | Unique idempotency keys and recorded outcomes |
| Reusing an idempotency key with another command is rejected | Compare canonical request hash before replaying the safe stored outcome |

Use `btree_gist` for temporal exclusion constraints after enabling the extension in a reviewed migration.

## 9. Row Level Security and tenant context

### 9.1 Authorization layers

1. Better Auth authenticates the identity.
2. `RequestContext` resolves membership, governance, scope, permissions, entitlements, and access path.
3. Application policy authorizes the command or query.
4. Repository methods require the relevant organization/Distributor scope.
5. RLS provides defense in depth for high-risk tenant tables.

RLS does not replace application authorization and should not reproduce the full permission engine in every policy.

### 9.2 Better Auth context instead of `auth.uid()`

Because the application does not use Supabase Auth, policies must not assume `auth.uid()` represents the Better Auth user. A protected database operation runs in a transaction and sets local context, for example:

```text
app.user_id
app.selected_organization_id
app.access_path
app.inherited_agency_organization_id
app.request_id
```

Use transaction-local `set_config(..., true)` before tenant queries. Transaction-local context is compatible with transaction pooling because it does not leak beyond the transaction.

This context is not an authentication boundary against compromised server code: the runtime role can set its own transaction-local values. It protects against missing tenant predicates and repository mistakes after trusted application policy has established the context. The non-owner role, narrow grants, module repositories, policy checks, audit, and secrets isolation remain independent controls; a full application permission engine is deliberately not encoded in each RLS policy.

### 9.3 RLS helper design

- Put helper functions in `internal` with a fixed safe `search_path`.
- Helpers read current settings safely and return null/false when context is absent.
- Simple policies compare an owner organization or Distributor against the selected/authorized context.
- Agency portfolio reads may use a helper that checks active membership, scope, and governance.
- Cardholder policies check the Better Auth user → person → enrollment relationship.
- Worker transactions set an explicit job/organization context and use the `app_worker` role.
- Public form routes execute through application services; they do not receive broad anonymous table policies.
- Use `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` where appropriate, and ensure runtime does not own the table.

### 9.4 Initial RLS coverage

Apply RLS first to:

- Organization memberships, scopes, and invitations.
- Distributor configurations and site drafts/assets.
- People, contact points, enrollments, consents, and card instances.
- Contacts, imports, audiences, deliveries, transaction facts/current projections, balance operations, and exports.
- Support cases/elevations and organization-scoped analytics projections.

Keep Better Auth tables server-only through schema grants rather than user-context RLS because Better Auth performs its own session/account operations. Keep internal queue and webhook tables inaccessible to ordinary runtime paths except through narrow repositories.

Views exposed to non-owner roles must use security-invoker behavior or reside in an unexposed schema with explicit grants.

## 10. Indexing and query strategy

### 10.1 General rules

- Every foreign key used in joins or deletes receives an index unless a composite index already starts with it.
- Tenant-leading indexes start with owner organization or Distributor ID, followed by status/time/filter columns.
- Partial indexes cover active/pending/current states instead of indexing archived history equally.
- High-volume append-only tables use time-aware indexes and may be partitioned only after measured need.
- JSONB GIN indexes require a named query use case; do not index every document.
- Use keyset pagination for transaction facts/current projections, audit, deliveries, applications, and jobs.

### 10.2 Required initial indexes

- Route claims by namespace/normalized value, target organization/site, kind, and validity.
- Organizations by type/status.
- Governance by child/type/valid range and parent/type/valid range.
- Memberships by user/status and organization/status.
- Invitations by organization/status/expiry and pending normalized email.
- Applications by Agency/status/submitted time.
- Configuration roots and sites by Distributor and status.
- Cardholders by Distributor/status and privacy-safe lookup hash.
- Campaigns by Distributor/status/schedule.
- Deliveries by campaign/status/scheduled time and provider ID.
- Transaction facts by Distributor/occurred time, attributed Agency/occurred time, card/enrollment/time, and connection/provider transaction/version identity; current projection by Distributor/status/time.
- Audit by organization/time, target/time, actor/time, and request ID.
- Outbox by status/available time/priority and lease expiry.
- Webhooks by provider/event ID and processing status/received time.
- Domains by normalized hostname and site/status.

### 10.3 Search

- Start with PostgreSQL text/trigram search for organization, applicant, cardholder, campaign, and help-admin lookup when scale permits.
- Searchable PII must use authorized bounded queries; do not place sensitive values into a broad shared search index.
- Move to an external search provider only with a documented indexing, deletion, tenant-filtering, and reconciliation model.

## 11. Drizzle schema organization

```text
platform/db/
  client.ts                         # runtime Postgres.js + Drizzle client
  transaction.ts                    # RequestContext and SET LOCAL helper
  schema.ts                         # schema barrel imported by Drizzle
  roles.ts                          # existing/provisioned DB role declarations if managed

modules/*/infrastructure/db/
  schema.ts                         # tables owned by the module
  relations.ts                      # Drizzle query relations
  repository.ts                     # tenant-scoped persistence
  mappers.ts

integrations/*/infrastructure/db/
  schema.ts                         # mappings/webhook/provider state when owned there

db/
  migrations/                       # one ordered migration history
  seeds/                            # deterministic development/test scenarios
  scripts/                          # reviewed backfill/verification commands
```

The schema barrel exports all module schemas for Drizzle relational queries and Drizzle Kit snapshots. Code ownership remains with the module file, not the barrel.

### 11.1 Drizzle conventions

- Use `pgSchema('identity')`, `pgSchema('app')`, `pgSchema('internal')`, and `pgSchema('analytics')`.
- Use explicit database column names in snake case and TypeScript fields in camel case.
- Name foreign keys, checks, unique constraints, and important indexes deterministically.
- Export `$inferSelect` and `$inferInsert` types at infrastructure boundaries; do not expose raw row types as domain objects.
- Use Zod contracts for application/API input and JSONB documents.
- Declare ordinary constraints/indexes in Drizzle. Use custom SQL migrations for extensions, complex temporal exclusion constraints, RLS helper functions/policies, security grants, immutable triggers, and materialized views when Drizzle representation is insufficient or less clear.

### 11.2 Configuration baseline

Recommended `drizzle.config.ts` behavior:

- Schema paths cover module and platform schema files.
- Migration output moves to `db/migrations`.
- `dbCredentials.url` uses `MIGRATION_DATABASE_URL`, never the pooled runtime URL by default.
- Enable strict and verbose generation in CI/review.
- Use Supabase/timestamp migration prefixes if the team also uses Supabase tooling that expects that convention.
- Treat Supabase-managed roles as existing rather than asking Drizzle to recreate them.

## 12. Migration workflow

Drizzle is the single production migration authority.

```text
edit module schema
  → drizzle-kit generate
  → add/review custom SQL where required
  → inspect generated SQL and snapshot
  → apply to isolated test database
  → run migration, invariant, RLS, and rollback/forward tests
  → apply with migration connection during release
  → verify schema and backfill results
```

### 12.1 Rules

- Never use `db:push` against staging or production. Reserve it for disposable local databases if retained at all.
- Never let both Better Auth CLI migration and Drizzle migration independently apply production DDL.
- Use Better Auth generation to identify required schema changes, then incorporate those definitions into Drizzle and generate one reviewed migration chain.
- Use expand → backfill → verify → switch reads/writes → contract for breaking changes.
- Large backfills are resumable scripts with checkpoints, metrics, dry-run mode, and invariant reports.
- Destructive operations require explicit retention approval, backup confirmation, and rollback/restore procedure.
- Migration code must not depend on current application code that may change later.

### 12.2 Environments

- Local/test databases apply the complete migration history from empty.
- Preview environments use isolated databases or schemas and no production provider effects.
- Staging applies the same artifacts and order as production.
- Production migrations use a single controlled migrator and advisory lock.

## 13. Supabase Storage model

Initial buckets:

| Bucket | Access | Contents |
|---|---|---|
| `site-drafts` | Private | Unpublished images/documents and preview assets |
| `site-public` | Public or controlled CDN | Validated assets referenced by published site versions |
| `imports` | Private, short retention | Contact CSV and import artifacts |
| `exports` | Private, expiring | Generated reports and exports |
| `support` | Private, restricted | Approved support attachments if needed |

Application asset/import/export rows store bucket, object key, checksum, content type, size, uploader, scan state, ownership, lifecycle state, and deletion status. Storage metadata alone is not the product system of record.

Publication copies/promotes an approved asset or marks a stable immutable object public according to the chosen storage workflow. A published version must continue to reference renderable immutable content after the working draft changes.

## 14. Retention, archival, and deletion

Finalize legal durations before implementation. The model supports these default classes:

| Class | Default behavior |
|---|---|
| Identities and memberships | Retain while active; archive membership history; fulfill identity deletion subject to audit/legal exceptions |
| Organizations and Distributor-owned configuration | Archive, do not cascade; preserve stable identity and published history |
| Audit and security events | Append-only, long retention, PII-minimized |
| Transaction facts and balance operations | Retain according to financial/integration obligations; immutable attribution and provider-correction lineage |
| Raw webhooks/provider payloads | Short operational retention after normalization and reconciliation |
| Verification challenges and sessions | Short expiry and cleanup |
| Imports and row raw data | Short retention; retain normalized result/provenance longer where justified |
| Message deliveries | Retain operational status; redact unnecessary content/destination data over time |
| Exports and signed files | Short expiry and automatic object deletion |
| Published site/config/help versions | Retain through supported renderer/schema window and rollback policy |
| Disabled domains | Retain a tombstone/cooldown before reuse |

Anonymization or deletion jobs must preserve referential and aggregate correctness without retaining current contact PII unnecessarily.

## 15. Analytics and reporting model

- Operational PostgreSQL remains the initial source for reporting.
- Append-only facts feed incremental daily projections using watermarks.
- Agency metrics group by immutable attributed Agency, not the Distributor's current Agency.
- Current portfolio dashboards filter by current governance, then join appropriate current/historical aggregates according to visibility policy.
- Metric definitions specify grain, dimensions, source event, time basis, currency treatment, late-event policy, freshness, and owner.
- Materialized views or aggregate tables live in `analytics`; refresh state lives alongside them.
- A separate warehouse is deferred until volume, retention, or analytical workload justifies it.

## 16. Seed and test data

- Seeds create explicit Agencies, Distributors, governance periods, memberships, direct/inherited access, entitlement grants, applications, published configurations, enrollments, transaction facts/corrections, consent events, route claims, and transfer scenarios.
- Test fixtures never use production credentials or customer PII.
- Deterministic clock and ID helpers make state and history assertions stable.
- Tenant-isolation tests cover unrelated Agencies, direct Distributor membership, inherited access, selected scope, expired membership, ended governance, source historical access, and cardholder self-access.
- Property/invariant tests cover temporal overlap, idempotency, immutable versions, and unique active resources.

## 17. Migration from the current repository

The current database stores only Better Auth foundations and mixes domain role and mCards identifiers/tokens into `users`. Migration proceeds in this order:

1. Introduce schemas, roles, migration URL, and Drizzle schema barrel.
2. Move or recreate Better Auth tables in `identity` through a tested migration; keep Better Auth functional throughout.
3. Create organizations, governance, memberships, roles, permissions, invitations, audit, idempotency, and outbox foundations.
4. Convert current administrative users into verified memberships; stop authorizing from `users.role`.
5. Move mCards resource IDs into `internal.external_mappings` and remove shared/provider tokens from user rows after verification.
6. Implement the application approval → Distributor → owner invitation slice.
7. Add module schemas in implementation-plan order and migrate each prototype capability to one production source of truth.
8. Remove domain tables from `public`, disable unused Data API exposure, and revoke legacy grants.
9. Delete compatibility columns and prototype fallbacks only after reconciliation and cohort rollout.

Do not automatically import arbitrary browser localStorage data into shared production tenants. Convert valuable demo scenarios into reviewed seeds.

## 18. Decisions still requiring confirmation

| Decision | Recommendation |
|---|---|
| Data API | Disable initially; expose a dedicated `api` schema only for an approved future use case |
| Supabase Auth | Do not introduce; retain Better Auth as the only product identity/session system |
| RLS scope | Apply to high-risk tenant tables first, then expand based on policy clarity and test coverage |
| Runtime connection | Supabase transaction pooler for serverless; direct/session for persistent runtime when appropriate |
| Migration connection | Direct connection or session pooler, never transaction pooler |
| Database role provisioning | Dedicated migrator/runtime/worker/read-only roles; secrets provisioned out of band |
| Contact encryption | Application/envelope encryption for sensitive values plus normalized lookup hashes |
| Site/config version granularity | Use the shared typed root/draft/version store for program configurations; keep the site aggregate specific because its document, usages, routing, moderation, and renderer lifecycle differ materially |
| Analytics | PostgreSQL projections initially; warehouse deferred |
| Storage publication | Private draft bucket plus validated public bucket or immutable promoted objects |
| Retention periods | Define with legal/security/product owners before production data ingestion |

## 19. Implementation increments

1. Connection and migration split; non-public schemas; runtime/migrator roles.
2. Identity migration and generated Better Auth schema verification.
3. Organizations, governance, memberships, roles, permissions, request context, and RLS test harness.
4. Audit, idempotency, outbox, jobs, external mappings, and webhooks.
5. Application/onboarding first vertical slice.
6. Configuration/versioning and site publishing.
7. Enrollment/mCards facts, engagement, analytics, support, and help tables.
8. Retention jobs, partitioning only where measured, and final legacy cleanup.

Every increment includes constraints, indexes, grants/RLS, seeds, migrations, rollback/verification, repository tests, cross-tenant tests, and operational metrics.

## 20. Official implementation references

- [Supabase: Drizzle integration](https://supabase.com/docs/guides/database/drizzle)
- [Supabase: choosing direct and pooled database connections](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Supabase: securing data and disabling the Data API](https://supabase.com/docs/guides/database/secure-data)
- [Supabase: securing or disabling exposed API schemas](https://supabase.com/docs/guides/api/securing-your-api)
- [Supabase: PostgreSQL Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control)
- [Drizzle ORM: Row Level Security](https://orm.drizzle.team/docs/rls)
- [Drizzle Kit: generated and custom migrations](https://orm.drizzle.team/docs/drizzle-kit-generate)
- [Drizzle ORM: indexes and constraints](https://orm.drizzle.team/docs/indexes-constraints)
- [Better Auth: database schema and generation](https://better-auth.com/docs/concepts/database)
