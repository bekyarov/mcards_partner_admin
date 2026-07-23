# Architecture Documentation Map and Project Structure

## Status

- Status: Complete working-outline set; individual deep dives remain in progress
- Date: July 16, 2026
- Scope: Fully functional Partner Admin
- Delivery plan: [Fully Functional Product Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## 1. Purpose

This directory is the canonical working explanation of how the production system will work. The existing PRD and detailed specifications remain product and feature inputs; the documents listed here consolidate their architectural decisions into a coherent system-level reference.

All planned documents now exist as sourced working outlines. We will deepen them incrementally; this index keeps their boundaries explicit so that added detail does not duplicate or contradict another document.

The canonical data and site models have completed an initial [staff-plus design review](model-design-review-2026-07-16.md). Its P0/P1 dispositions are reflected in documents 04 and 08; its launch gates remain required implementation inputs.

The documentation should describe the target production architecture and clearly label temporary migration behavior. Prototype fixtures, browser storage, simulated identity flows, and global-role authorization are not target architecture.

## Source precedence and decision handling

Use the documents under `docs/specs/` as decision context, not merely as background reading:

1. The PRD defines product capabilities, actors, workflows, terminology, and the current implementation boundary.
2. A specific later-dated specification takes precedence over an earlier broad architecture statement for its subject.
3. The transfer and multi-organization specification supersedes the backend document's permanently nested Agency/Distributor assumptions and copied Agency ownership on Distributor records.
4. The site-builder and custom-domain specifications remain authoritative for publishing and routing, with their ownership columns reconciled to the later transfer-safe organization model.
5. The batch-invitation specification remains authoritative for preflight, row decisions, idempotency, uniqueness, delivery, and acceptance behavior.
6. The implementation plan controls delivery sequence and exit gates; it does not replace a capability's detailed architecture.
7. ADRs record the consolidated cross-document decision. If an ADR changes, affected numbered documents and source-spec conflicts must be identified explicitly.

Each architecture document therefore separates **established decisions** inherited from source specifications from **deep-dive work remaining**. New design choices should be labeled proposed until reviewed and, when cross-cutting, captured in an ADR.

## 2. Architecture document set

### Foundation documents

| # | Document | Owns | Does not own |
|---|---|---|---|
| 00 | [System context and overview](00-system-context-and-architecture-overview.md) | Product actors, system context, containers, major data flows, systems of record, architecture summary, glossary, and document navigation | Detailed module schemas or endpoint contracts |
| 01 | [Principles and module boundaries](01-architecture-principles-and-module-boundaries.md) | Modular-monolith rules, dependency direction, module public APIs, transaction boundaries, domain events, naming, and architecture enforcement | Product-specific workflows |
| 02 | [Organizations, tenancy, governance, and transfers](02-organizations-tenancy-governance-and-transfers.md) | Agency and Distributor organizations, governance relationships, tenant ownership, direct versus inherited scope, transfer workflow, history policy, and invariants | Login/session mechanics and general permission evaluation |
| 03 | [Identity, authentication, and authorization](03-identity-authentication-and-authorization.md) | Better Auth-only product identity, users, sessions, memberships, role templates, access scopes, invitations, request context, policies, organization switching, support elevation, and separation from mCards API credentials | Distributor business lifecycle or mCards operational resources |
| 04 | [Data architecture, persistence, and ownership](04-data-architecture-persistence-and-ownership.md) | PostgreSQL conventions, table ownership, IDs, constraints, indexes, versioning, JSONB rules, retention, archival, migrations, RLS, object storage, and data classification | Business workflow behavior beyond persistence concerns |
| 05 | [API, application services, and contracts](05-api-application-services-and-contracts.md) | HTTP conventions, route handlers, commands, queries, DTOs, validation, pagination, errors, concurrency, idempotency, API versioning, and compatibility | Provider-specific integration details |

### Business capability documents

| # | Document | Owns | Principal dependencies |
|---|---|---|---|
| 06 | [Applications, onboarding, and provisioning](06-applications-onboarding-and-provisioning.md) | Public applications, review pipeline, provisioning drafts, approval transaction, Distributor creation, owner handoff, launch checklist, activation, and suspension | 02–05, 13 |
| 07 | [Program configuration, entitlements, and moderation](07-program-configuration-entitlements-and-moderation.md) | Brand, card product, app configuration, feature catalog, entitlements, benefits, perks, custom currency settings, drafts, publication, moderation policy, and launch readiness | 02–05, 12–13 |
| 08 | [Site builder, sections, publishing, and domains](08-site-builder-publishing-and-domains.md) | Typed page/section documents, registry, presets, pinned content versions, field ownership, bindings, assets, autosave, preview, validation, immutable versions, rendering, and domains | 02–05, 07, 12–13 |
| 09 | [Cardholders, enrollment, cards, and app](09-cardholders-enrollment-cards-and-app.md) | Person identity, Distributor enrollment, verification, card issuance, card instances, cardholder authentication, self-service app, support lifecycle, and PII boundaries | 02–05, 07, 11, 13 |
| 10 | [Engagement, campaigns, journeys, and delivery](10-engagement-campaigns-journeys-and-delivery.md) | Contact imports, consent and suppression, campaigns, offers, audiences, messages, lifecycle journeys, schedules, delivery attempts, and provider events | 02–05, 09, 12–13 |
| 11 | [Ledger, currency, transactions, and analytics](11-ledger-currency-transactions-and-analytics.md) | Transaction mirror, balance operations, Currency API rules, append-only facts, attribution, reconciliation, aggregates, metrics, dashboards, freshness, and exports | 02–05, 09, 13 |
| 12 | [Governance, audit, and support operations](12-governance-audit-and-support-operations.md) | Moderation coordination, immutable audit, sensitive-operation review, organization user administration, batch invitations, access reviews, support diagnostics, and platform override | 02–05; consumes events from all business modules |
| 13 | [Integrations, webhooks, synchronization, and jobs](13-integrations-webhooks-synchronization-and-jobs.md) | mCards adapters, email/SMS/push, domain and storage providers, external mappings, webhook intake, outbox, workers, retries, dead letters, reconciliation, and degraded modes | 01, 04–05; provides ports used by business modules |

### Experience and operational documents

| # | Document | Owns | Principal dependencies |
|---|---|---|---|
| 14 | [Frontend routing, state, and design system](14-frontend-routing-state-and-design-system.md) | Next.js route groups, server/client boundaries, data loading, mutations, cache behavior, forms, optimistic UI, design-system usage, accessibility, responsive behavior, and vertical terminology | 05–13 |
| 15 | [Security, privacy, and abuse prevention](15-security-privacy-and-abuse-prevention.md) | Threat model, tenant isolation, secrets, CSRF, CORS, CSP, rate limits, input/file safety, PII, consent, exports, logging redaction, and security verification | Applies to all documents |
| 16 | [Observability, reliability, and disaster recovery](16-observability-reliability-and-disaster-recovery.md) | Logs, metrics, traces, correlation IDs, SLOs, alerts, health, job monitoring, backups, restore, incident response, provider outages, and capacity | 04–05, 13 |
| 17 | [Testing, quality, and release gates](17-testing-quality-and-release-gates.md) | Unit, integration, contract, end-to-end, visual, accessibility, performance, migration, tenancy, and failure testing; fixtures and CI quality gates | Applies to all modules |
| 18 | [Deployment, environments, and CI/CD](18-deployment-environments-and-ci-cd.md) | Local development, preview, staging, production, environment configuration, secrets, database migration execution, worker deployment, feature flags, and release/rollback pipelines | 13, 15–17 |
| 19 | [Education, help, and product guidance](19-education-help-and-product-guidance.md) | Guided onboarding, contextual help, knowledge-base content, search, article lifecycle, role/vertical targeting, feedback, and learning analytics | 06–14 |
| 20 | [Migration, rollout, and prototype retirement](20-migration-rollout-and-prototype-retirement.md) | Strangler migration, fixture replacement, data backfills, compatibility adapters, cohort rollout, reconciliation, rollback, and removal of prototype fallbacks | All target architecture documents |

### Architecture decision records

Short decisions that affect multiple documents should live under `docs/architecture/decisions/` rather than being buried in a feature document.

Initial ADRs should cover:

1. Modular monolith instead of microservices.
2. Unified organizations with time-bound governance relationships.
3. Organization memberships and role templates instead of global domain roles.
4. Distributor-owned records without copied current Agency ownership.
5. PostgreSQL versus mCards system-of-record boundaries.
6. Transactional outbox and idempotent background workers.
7. Immutable published versions for customer-facing content.
8. Root-level project structure instead of a disruptive move to `src/`.
9. Supabase Postgres and Storage through server-side Drizzle, without a second browser data-auth model.
10. Typed shared root/draft/version storage for program configurations.
11. Versioned site documents with pinned reusable-content references and relational usage projections.
12. A single public route-claim registry for primary values, aliases, reservations, and tombstones.

Use names such as `0001-modular-monolith.md`. An ADR records context, decision, alternatives, consequences, status, and superseding decision; it should not become a second feature specification.

## 3. Recommended deepening order

The working outlines should be expanded and reviewed in dependency order:

1. `00` system context and `01` module boundaries.
2. `02` organizations/tenancy and `03` identity/access.
3. `04` data architecture, `05` application/API contracts, and `13` integrations/jobs.
4. `06` onboarding as the first complete production slice.
5. `07` program configuration, followed by `08` sites and `09` cardholders.
6. `10` engagement, `11` ledger/analytics, and `12` governance/support.
7. `14` frontend architecture using the stable server/module contracts.
8. Cross-cutting `15`–`18`, which should be reviewed against every earlier document.
9. `19` education/help and `20` migration/rollout.

Security, testing, and observability requirements apply from the beginning even though their consolidated documents are finalized later.

## 4. Standard template for each architecture document

Each deep-dive document should use the same structure where relevant:

1. Status, owners, reviewers, and source documents.
2. Purpose, scope, non-goals, and definitions.
3. Responsibilities and explicit boundaries.
4. Actors, use cases, and critical invariants.
5. Domain model and state machines.
6. Commands, queries, application services, and transaction boundaries.
7. Persistence model, constraints, indexes, ownership, and retention.
8. API or event contracts and compatibility rules.
9. Authorization and tenant-isolation rules.
10. External dependencies, jobs, idempotency, and failure recovery.
11. Security, privacy, audit, and abuse controls.
12. Observability, SLOs, diagnostics, and support needs.
13. Test strategy and acceptance criteria.
14. Migration, rollout, known risks, and open decisions.

Diagrams should clarify dependencies, states, ownership, or data flow. They should not repeat prose merely for decoration.

## 5. Recommended project structure

Keep the existing root-level Next.js layout rather than moving everything under `src/`. A `src/` move would create broad path churn without improving module boundaries. The important change is to replace the current broad `lib/` and feature-mixed `components/` organization with explicit business modules, platform services, and provider integrations.

```text
mcards-network-builder/
├── app/                              # Next.js composition and route adapters only
│   ├── (auth)/                       # Route group; does not affect public URLs
│   │   ├── reset-password/
│   │   └── invitations/[token]/
│   ├── (public)/
│   │   └── networks/
│   │       ├── sign-up/
│   │       └── [distributor]/
│   │           └── sign-up/
│   ├── (portals)/
│   │   └── networks/
│   │       ├── admin/                # Partner Admin portal
│   │       └── [distributor]/admin/  # Distributor Admin portal
│   ├── (cardholder)/
│   │   └── networks/[distributor]/app/
│   ├── api/
│   │   ├── auth/[...all]/
│   │   └── v1/                       # Thin HTTP adapters to module services
│   │       ├── organizations/
│   │       ├── applications/
│   │       ├── distributors/
│   │       ├── sites/
│   │       ├── cardholders/
│   │       ├── campaigns/
│   │       ├── transactions/
│   │       └── webhooks/
│   ├── layout.tsx
│   └── globals.css
│
├── modules/                          # Business capabilities; the modular monolith
│   ├── organizations/
│   ├── identity-access/
│   ├── applications-onboarding/
│   ├── program-config/
│   ├── sites-publishing/
│   ├── cardholders-enrollment/
│   ├── engagement/
│   ├── ledger-analytics/
│   ├── governance-audit/
│   └── education-support/
│
├── integrations/                     # External-system adapters; no business authorization
│   ├── mcards/
│   │   ├── management/
│   │   ├── currency/
│   │   ├── sso/
│   │   └── contracts/
│   ├── communications/
│   │   ├── email/
│   │   ├── sms/
│   │   └── push/
│   ├── domains/
│   ├── object-storage/
│   └── search/
│
├── platform/                         # Shared technical capabilities
│   ├── auth/                         # Better Auth setup/session plumbing
│   ├── db/                           # Drizzle client, transactions, schema barrel
│   ├── http/                         # Responses, errors, validation, pagination
│   ├── jobs/                         # Outbox runtime, queues, retry/dead-letter primitives
│   ├── observability/                # Logging, metrics, tracing, request IDs
│   ├── security/                     # CSRF, rate limits, encryption, redaction
│   ├── cache/
│   ├── clock/                        # Injectable time for deterministic workflows
│   ├── ids/                          # UUID/idempotency helpers
│   └── config/                       # Validated server/client environment config
│
├── components/
│   └── ui/                           # Reusable visual primitives only
│
├── db/
│   ├── migrations/                   # Ordered production migrations
│   ├── seeds/                        # Explicit local/test seed scenarios
│   └── scripts/                      # Backfill and verification entrypoints
│
├── workers/                          # Deployable worker entrypoints and schedules
│   ├── outbox-worker.ts
│   ├── webhook-worker.ts
│   ├── reconciliation-worker.ts
│   └── scheduled-jobs.ts
│
├── tests/
│   ├── integration/
│   ├── contracts/
│   ├── e2e/
│   ├── visual/
│   ├── performance/
│   ├── fixtures/
│   └── helpers/
│
├── docs/
│   ├── architecture/
│   │   └── decisions/
│   ├── specs/
│   ├── runbooks/
│   └── help-content/
│
├── public/
├── scripts/                          # Developer and CI orchestration only
├── drizzle.config.ts
├── next.config.ts
├── package.json
└── tsconfig.json
```

Route groups are optional during migration. Existing external URLs should remain stable even if their filesystem location changes.

## 6. Standard internal module structure

Every business module should use the same internal shape, but only create a folder when the module actually needs it.

```text
modules/applications-onboarding/
├── domain/
│   ├── application.ts               # Entity/aggregate behavior
│   ├── application-status.ts        # State transitions and invariants
│   ├── events.ts                    # Domain event definitions
│   └── policies.ts                  # Pure business policies
├── application/
│   ├── commands/                    # Submit, review, approve, reject
│   ├── queries/                     # Pipeline and detail reads
│   ├── ports/                       # Repository and integration interfaces
│   ├── dto/                         # Service input/output contracts
│   └── services/                    # Workflow and transaction orchestration
├── infrastructure/
│   ├── db/
│   │   ├── schema.ts
│   │   ├── repository.ts
│   │   └── mappers.ts
│   └── jobs/                        # Module-owned job handlers
├── ui/
│   ├── components/
│   ├── forms/
│   ├── hooks/
│   └── view-models/
├── contracts/                       # Zod/API/event schemas safe to share
├── tests/                           # Primarily fast unit tests
└── index.ts                         # Deliberate public module API
```

Not every database row needs a rich entity class. Use domain objects for behavior and invariants; use typed query projections for read-heavy tables, dashboards, and reports.

## 7. Dependency rules

```text
app routes / workers
        │
        ▼
module public APIs and UI
        │
        ▼
application services
        │
        ▼
domain rules + ports
        ▲
        │ implemented by
infrastructure repositories + integrations
        │
        ▼
platform primitives / PostgreSQL / external providers
```

Enforce these rules:

1. `app/` composes pages and adapts HTTP. It does not contain business rules, persistence, or raw provider calls.
2. A module's `domain/` imports no React, Next.js, Drizzle, provider SDK, or environment configuration.
3. `application/` may depend on its domain and declared ports, not concrete providers.
4. `infrastructure/` implements ports and may depend on Drizzle or provider adapters.
5. Domain-specific UI lives with its module. `components/ui/` contains only reusable visual primitives.
6. Cross-module code imports another module through its `index.ts` or published contracts, never through private deep paths.
7. Modules coordinate synchronously through explicit application APIs or asynchronously through versioned events. They do not update each other's tables.
8. The application service that owns a business state transition owns its database transaction.
9. Repositories require tenant or organization context for protected data; an unscoped domain query should be difficult to express.
10. `platform/` provides technical mechanisms and must not contain Agency, Distributor, campaign, cardholder, or publishing policy.
11. `integrations/` translates external contracts and handles transport concerns. Authorization remains in the calling application service.
12. Avoid a replacement `shared/` or `utils/` junk drawer. Promote code only when it is genuinely stable and used by multiple modules.

These rules should eventually be checked with ESLint import boundaries in addition to code review.

## 8. Module ownership and permitted dependencies

| Module | Owns its writes | May synchronously depend on |
|---|---|---|
| `organizations` | Organizations, profiles, governance relationships, transfers | Platform only; publishes organization/governance events |
| `identity-access` | Memberships, roles, scopes, invitations, authorization context | Organizations and platform auth |
| `applications-onboarding` | Applications, reviews, provisioning and launch workflow | Organizations, identity-access, program-config public commands |
| `program-config` | Entitlement grants/projections, feature selections, and typed card/app/benefit/currency configuration | Organizations, identity-access |
| `sites-publishing` | Sites, drafts, versions, assets, reviews, route claims, and domain mappings | Organizations, identity-access, published program-config projections |
| `cardholders-enrollment` | People/enrollments, verification workflow, card mappings, support state | Organizations, identity-access, published program-config projections |
| `engagement` | Contacts, imports, audiences, campaigns, journeys, messages, deliveries | Cardholders-enrollment and published program-config projections |
| `ledger-analytics` | Mirrored facts, balance-operation intent, aggregates, exports | Organizations, identity-access, cardholder references |
| `governance-audit` | Audit events, review coordination, access reviews, support cases | Exposes an append-only audit API usable inside caller transactions; consumes events for secondary projections; does not mutate another module's state directly |
| `education-support` | Guides, contextual-help mappings, article metadata, feedback | Read-only stable capability and route identifiers |

If two modules repeatedly require each other's internal state, the boundary is wrong or a read projection/event is missing. Do not solve the cycle with deep imports.

## 9. Database schema organization

Keep schema ownership with the module while exposing one Drizzle schema barrel:

```text
modules/*/infrastructure/db/schema.ts
                         │
                         └── exported by platform/db/schema.ts
                                              │
                                              └── used by drizzle.config.ts

db/migrations/                               # remains centralized and ordered
```

This gives every table an obvious owner while retaining atomic cross-module migrations when a release requires them. Cross-module foreign keys may enforce stable identity references, but business modules must not rely on another module's private repository or mutate its records.

## 10. Mapping from the current repository

| Current area | Target home |
|---|---|
| `lib/network-builder/types.ts`, fixtures, service, and permissions | Split across business modules; fixtures become explicit test/demo seeds; permissions move to `identity-access` |
| `components/admin`, `components/distributor`, `components/cardholder`, and `components/public` | Move each component to the owning module's `ui/` directory |
| `components/ui` | Keep as the shared design-system primitive layer |
| `components/prototype` and prototype state hooks | Retire incrementally through document `20`; never import into production-backed routes |
| `lib/auth*` | Better Auth plumbing to `platform/auth`; membership, invitations, request context, and policies to `modules/identity-access` |
| `lib/db` | Client and transaction primitives to `platform/db`; schemas/repositories to their owning modules; migrations to `db/migrations` |
| `lib/mcards` | `integrations/mcards`; expose typed ports to business application services |
| `app/api/mcards/*` | Replace generic proxies with scoped `/api/v1` capability routes; webhook endpoints remain explicit adapters |
| `lib/api/handler.ts` | `platform/http` |
| `lib/ai` | Keep only if a defined product capability needs it; otherwise exclude it from the production architecture |
| `lib/supabase` | Fold storage/database-specific usage into `platform/db`, `integrations/object-storage`, or remove redundant abstractions |

Migration should be incremental. A feature moves when its production persistence and authorization are implemented; avoid a repository-wide folder move that changes paths without changing architecture.

## 11. Naming conventions

- Use **Partner Admin** only for the product and administration application; it is not an organization type or role.
- Use **Agency** and **Distributor** in domain code. Use “network” only in product copy or stable legacy URLs.
- Use **Agency Admin** for the Agency-scoped administrative role.
- Name modules for business capabilities, not screens: `applications-onboarding`, not `pipeline-page`.
- Commands use verbs: `ApproveApplication`, `PublishSiteDraft`, `IssueCard`.
- Queries state their result: `ListGovernedDistributors`, `GetCardholderActivity`.
- Domain events use past tense: `ApplicationApproved`, `DistributorTransferred`, `SitePublished`.
- Provider records use explicit external naming: `mCardsCardId`, `providerMessageId`.
- IDs are immutable UUIDs. Slugs, domains, labels, and external references are attributes, not identities.
- Store time in UTC and name business effective times explicitly, such as `validFrom`, `validUntil`, and `occurredAt`.

## 12. First documents to deepen next

The next deep dives should be:

1. `00-system-context-and-architecture-overview.md` to establish the shared mental model and diagrams.
2. `01-architecture-principles-and-module-boundaries.md` to make the project-structure rules enforceable.
3. `02-organizations-tenancy-governance-and-transfers.md` because its decisions shape every production table and authorization check.
4. `03-identity-authentication-and-authorization.md` because it is the first implementation dependency.

After these four are approved, the data, API, integration, and first vertical-slice documents can be written without reopening foundational ownership decisions.
