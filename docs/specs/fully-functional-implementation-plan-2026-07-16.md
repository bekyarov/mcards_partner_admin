# Fully Functional Product Implementation Plan

## Document status

- Status: Proposed delivery baseline
- Date: July 16, 2026
- Product: Partner Admin
- Version 1 delivery scope: [Distributor Admin — Version 1 API-Feasible Product Scope](distributor-admin-api-feasible-scope-2026-07-22.md)
- Primary product source: [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md)
- Primary architecture source: [Backend Architecture](backend-architecture-2026-07-15_11-13-12_EEST.md)
- Related specifications:
  - [Distributor Transfers and Multi-Organization Membership](distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)
  - [Site Builder Architecture and Publishing](site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md)
  - [Custom Domains for Public Sites](custom-domains-public-sites-2026-07-15_12-32-39_EEST.md)
  - [Batch Organization User Invitations](batch-organization-user-invitations-2026-07-15.md)

## 1. Outcome and scope

The target is a secure, durable, multi-user production product in which an Agency can acquire, launch, govern, and transfer Distributors; a Distributor can configure and operate its program; and a cardholder can enroll and use the supported digital experience.

For this plan, **fully functional** means:

- No critical product workflow depends on TypeScript fixtures, React-only state, prototype role switchers, or browser `localStorage`.
- Every protected read and write is authenticated, organization-scoped, authorized on the server, validated, and tenant-filtered at the repository boundary.
- Business writes are durable, concurrency-safe, idempotent where retries are possible, and auditable.
- External effects run through explicit adapters and an outbox or job system rather than inside database transactions.
- Public sites render immutable published versions; drafts and previews remain private.
- mCards-backed cards, balances, and settled activity use explicit system-of-record and synchronization rules.
- Invitations, verification, communication delivery, imports, exports, publishing, domains, analytics, help, and support flows work for real users rather than as demonstrations.
- Production readiness includes automated tests, observability, accessibility, privacy controls, backup and recovery, support procedures, and staged rollout.

The following remain outside this product completion scope unless separately approved and specified:

- KYC or regulated identity verification.
- Bank-account opening or connection.
- Physical-card ordering, fulfillment, activation, or replacement.
- Apple Wallet or Google Wallet token provisioning.
- Transaction settlement, disputes, fraud, or chargebacks.
- An unrestricted website-design canvas or arbitrary customer code.

These are adjacent platform or regulated-financial capabilities, not unfinished versions of the current Partner Admin workflows.

## 2. PRD and architecture comparison

The backend architecture correctly recommends a tenant-aware modular monolith around Next.js, PostgreSQL, Drizzle, Better Auth, server-side policies, application services, repositories, adapters, and an outbox. Its security priorities and its proposed first vertical slice remain valid.

The PRD and later specifications add requirements that change or extend parts of that design.

| Capability | PRD target | Architecture coverage | Required resolution |
|---|---|---|---|
| Tenant model | Agencies and Distributors are stable organizations connected by time-bound governance | Original hierarchy treats a Distributor as permanently nested under an Agency | Use unified organizations plus governance relationships; do not encode permanent ownership in identity or routes |
| Membership and roles | One user can hold multiple organization memberships and roles; Distributor access may be direct or inherited | Scoped roles are recommended, but separate agency/distributor membership tables and a global hierarchy are assumed | Use organization memberships, role templates, membership roles, access scopes, and an access-path-aware request context |
| Distributor transfers | Approval, preflight, scheduled execution, entitlement reconciliation, historical policy, and audit | Not present in the original core model or implementation order | Add governance history, transfer workflow, immutable attribution, and idempotent execution from the start of schema design |
| Record ownership | Distributor-owned records follow the stable Distributor; historical events retain attributed Agency | Architecture says to copy `agency_id` onto all Distributor-owned records | Store `distributor_id` on Distributor-owned state; add immutable `attributed_agency_id` only where historical attribution is required |
| Applications and launch | Public application, review, provisioning, invitation, checklist, and lifecycle | State machines and a first vertical slice are described | Implement as the first end-to-end production slice after IAM |
| Program configuration | Brand, card, app, features, benefits, currency, and vertical-aware settings | Core tables and module boundaries are identified | Add versioning, optimistic concurrency, entitlement provenance, validation, moderation policy, and publication semantics |
| Site builder and domains | Agency and Distributor sites, preview, publishing, moderation, rollback, and branded domains | Architecture lists sites and versions but not the complete workflow | Implement the dedicated builder and domain specifications on top of the shared IAM, audit, job, and publishing foundations |
| Cardholder onboarding | Real contact verification, enrollment, digital-card record, and app handoff | Cardholder tables and mCards boundary are outlined | Define identity versus enrollment, verification provider, issuance orchestration, recovery, consent, and failure handling |
| Engagement | Imports, one-time campaigns, automated journeys, perks, messages, and real delivery | Campaign, perk, message, and delivery tables are proposed | Add consent/suppression, provider adapters, scheduling, audience snapshots, delivery events, and retry rules |
| Ledger and analytics | Distributor and portfolio reporting, transaction search, audit history, and exports | Transaction mirror and aggregates are recommended | Define synchronization freshness, immutable attribution, PII masking, export jobs, and historical transfer visibility |
| Education and help | Guided onboarding, contextual help, role-aware learning, and a searchable knowledge base | Not included in backend delivery order | Treat content, search, contextual links, progress, and support diagnostics as a product workstream with release criteria |
| Operational quality | Production-safe behavior across all flows | Security priorities are strong, but test/observability/DR gates are not phased | Make these exit criteria for every phase and a dedicated launch-hardening phase |

## 3. Canonical architecture decisions

The following decisions reconcile the documents and should be recorded as architecture decision records before domain implementation begins.

### 3.1 Organization and authorization model

Use a unified organization model:

```text
organizations (agency | distributor)
  ├── organization_profiles
  ├── organization_memberships
  │     ├── membership_roles
  │     └── membership_access_scopes
  └── organization_relationships (governs, valid_from, valid_until)
```

- A Distributor's ID and public route do not change when governance changes.
- A Distributor has at most one active governing Agency.
- Direct Distributor membership survives a transfer.
- Inherited Distributor access requires both an active Agency membership and an active governance relationship.
- Authorization returns the access path used, and audit events preserve it.
- The Better Auth session identifies the user; it is not the source of truth for current memberships or permissions.
- The existing global `users.role` may support a short migration bridge, but it must not authorize production domain operations.

### 3.2 Ownership and historical attribution

- Agency-owned records store `agency_organization_id`.
- Distributor-owned mutable records store `distributor_organization_id`, not a copied current Agency ID.
- Historical facts that feed Agency reporting store an immutable `attributed_agency_organization_id` and `occurred_at`.
- Tenant checks resolve current or historical access according to the operation and transfer history policy.
- Organization deletion is archival; it must not cascade through operational history.

### 3.3 Systems of record

PostgreSQL is authoritative for organizations, governance, memberships, invitations, applications, configuration drafts and versions, entitlements, publishing, moderation, imports, message intent, external mappings, synchronization state, audit, and jobs.

mCards is authoritative for issued-card operational state, balances and balance mutations, and settled transaction or activity facts. Each ambiguous resource must have one written lifecycle rule. Recommended campaign ownership is local draft and approval, followed by an immutable external mapping after publication to mCards when that campaign type is supported there.

### 3.4 Application boundaries

Keep a modular monolith with the following domain modules:

```text
identity-access       organizations          applications-onboarding
program-config        sites-publishing       cardholders-enrollment
engagement            ledger-analytics       moderation-governance
integrations          audit-jobs             education-support
```

Route handlers and server components call application services. Services own transactions and state transitions. Repositories enforce tenant filters. Adapters isolate mCards, email, SMS, push, storage, domain-provider, and search-provider contracts.

Better Auth and PostgreSQL own all Partner Admin users, sessions, organizations, memberships, roles, and authorization. There is no shared end-user authentication layer with mCards. Server-side adapters use explicit connection credentials and connection-scoped mappings from local resources to mCards UUIDs only after local authorization succeeds.

### 3.5 Shared production primitives

Build these once and reuse them across phases:

- Request IDs, structured errors, Zod validation, pagination, and API versioning.
- Deny-by-default authorization and tenant-scoped repositories.
- Idempotency keys, outbox jobs, retries with backoff, dead-letter handling, and reconciliation.
- Immutable audit events with actor, organization, access path, resource, before/after metadata, and request ID.
- Optimistic concurrency for editable drafts.
- Object storage with tenant ownership, malware/type checks, and signed access.
- Feature flags, environment separation, seeded development tenants, and reversible migrations.
- Metrics, traces, structured logs, alerts, health checks, and support correlation IDs.

## 4. Delivery sequence

```text
Phase 0  Contract, security containment, and delivery foundation
   ↓
Phase 1  Organizations, IAM, authorization, audit, and jobs
   ↓
Phase 2  Application → approval → Distributor → invitation vertical slice
   ↓
Phase 3  Program configuration, entitlements, launch, and moderation
   ├───────────────┐
   ↓               ↓
Phase 4            Phase 5
Sites/publishing   Cardholder/mCards operations
   └───────┬───────┘
           ↓
Phase 6  Engagement, promotion, and operational reporting
           ↓
Phase 7  Portfolio governance, transfers, analytics, and access at scale
           ↓
Phase 8  Education, help center, and support operations
           ↓
Phase 9  Migration, hardening, staged rollout, and GA
```

Phases 4 and 5 can run in parallel after Phase 3 when separate teams are available. Education content production can begin earlier, but Phase 8 integration and validation must use stable production workflows.

## 5. Phase plan

### Phase 0 — Contract, security containment, and delivery foundation

**Goal:** Make it safe to connect later phases to production data and remove unresolved architectural ambiguity.

**Deliverables:**

- Record the canonical architecture decisions in Section 3.
- Confirm the decisions listed in Section 9, especially mCards ownership, publishing policy, providers, domains, and transfer history.
- Disable or protect `/api/mcards/auth`; never return the shared service token to a caller.
- Protect all mCards proxy routes with a validated server session, scoped permission, local external mapping, input validation, rate limits, and safe error mapping.
- Retire the prototype mCards WebView SSO/JWT path from the target architecture; Partner Admin users authenticate only through Better Auth.
- Replace older `/api/management/*` assumptions with contract-tested adapters for the reviewed mCards Distributors v1, Cards v1, and Currency v2 endpoints documented in [mCards API and Data Requirements](mcards-api-and-data-requirements-2026-07-22.md).
- Make production authentication impossible to bypass through development configuration.
- Establish test tooling and scripts for unit, integration, API contract, and browser end-to-end tests. The repository currently has no test command or test suite.
- Add CI gates for type-check, lint, tests, migrations, dependency/security scanning, and production build.
- Define migration conventions, local seeds, preview/staging environments, feature flags, observability conventions, and secret ownership.
- Replace stale absolute repository paths in older documentation with repository-relative references when those documents are next revised.

**Exit gate:** No upstream credential is exposed; existing integration routes are authenticated and scoped; CI blocks regressions; production bypass is disabled; architecture decisions are approved.

### Phase 1 — Organizations, IAM, authorization, audit, and jobs

**Goal:** Establish the tenant and security substrate required by every business feature.

**Deliverables:**

- Add organizations, Agency and Distributor profiles, governance relationships, memberships, role templates, membership roles, membership access scopes, and membership validity windows.
- Add invitations with hashed single-use tokens, expiry, revocation, acceptance, and resend behavior.
- Add entitlement catalog and entitlement assignments with source and transfer behavior.
- Add audit events, outbox jobs, idempotency records, webhook events, external connections, and external mappings.
- Implement `RequestContext` loading the authenticated identity, selected organization, active direct or inherited access, permissions, governance relationship, and entitlements from the database on every protected request.
- Implement policy checks in APIs/services and mandatory tenant filters in repositories; add database constraints and selected RLS policies where they materially reduce cross-tenant risk.
- Replace fixture-driven portal selection with a membership-driven organization switcher and remembered last selection.
- Support platform support/admin access through separate, audited membership or elevation rules.
- Create a compatibility migration from the current global role field without trusting it after migration.
- Add a tenant-isolation test matrix covering Agency, Distributor, direct access, inherited access, expired membership, ended governance, and unrelated organizations.

**Exit gate:** A user can belong to multiple organizations and switch among them; direct and inherited access are evaluated correctly; cross-tenant reads and writes fail in API and repository tests; every privileged mutation creates an audit event.

### Phase 2 — First production vertical slice

**Goal:** Deliver the first complete production lifecycle and prove the architecture end to end.

**Deliverables:**

- Persist public Distributor applications with validation, abuse protection, duplicate handling, consent metadata, and application status history.
- Implement review, approve, reject, and request-more-information transitions.
- Make approval one idempotent transaction that creates the stable Distributor organization, initial governance relationship, baseline entitlements, launch record, owner invitation, audit events, and outbox work.
- Implement the five-stage provisioning workflow as a durable resumable draft.
- Deliver real invitation email, secure claim, existing-identity handling, account creation/authentication, acceptance, and organization routing.
- Replace pipeline, application detail, Distributor list, and launch-dashboard fixtures for this slice with API-backed queries.
- Calculate the launch checklist from persisted readiness rules rather than UI flags.
- Add administrative retry and diagnostics for failed invitation or provisioning jobs.

**Exit gate:** A new applicant can submit; an Agency operator can review and approve; the Distributor owner can securely accept access; both parties see the same durable Distributor and correct organization-scoped dashboard from separate browsers.

**Release milestone:** Internal production alpha.

### Phase 3 — Program configuration, entitlements, launch, and moderation

**Goal:** Let a Distributor configure and launch its core program without engineering or browser-local state.

**Deliverables:**

- Persist brand, card product, app configuration, feature selection, benefits, merchant eligibility, custom currency, and operational settings.
- Use explicit draft/published versions for customer-facing configuration and optimistic concurrency for mutable drafts.
- Enforce Agency and platform entitlements; a Distributor may enable only entitled features.
- Add entitlement provenance and `retain`, `revoke`, `inherit_from_target`, or `requires_review` behavior.
- Implement server-side validation, preview projections, publish commands, rollback where appropriate, and consistent cross-surface reads.
- Implement configurable moderation policies and submissions for card, app, campaign, profile, import, and governed content changes.
- Add complete launch-readiness checks, pre-launch locks, activation, suspension, and reactivation state transitions.
- Replace local card, app, feature, benefits, currency, moderation, settings, and history state.

**Exit gate:** Two administrators editing the same Distributor cannot silently overwrite each other; preview and published surfaces are consistent; unauthorized or unentitled configuration is rejected server-side; launch and suspension are audited and reproducible.

### Phase 4 — Site builder, publishing, and domains

**Goal:** Deliver safe, durable Agency and Distributor public acquisition sites.

**Deliverables:**

- Implement the shared site document schema, capability profiles, preset and section registries, field ownership, data bindings, and schema migrations from the site-builder specification.
- Persist one optimistic-concurrency working draft, assets, immutable published versions, version history, and rollback-by-republication.
- Implement autosave, conflict UX, validation, secure preview grants, direct or moderated publishing, audit, and cache invalidation.
- Render public routes only from the published snapshot; remove production fallback to fixture or locally created Distributors.
- Implement Agency and Distributor page profiles, required legal content, navigation, SEO, social metadata, accessible forms, and responsive/visual regression coverage.
- Add slug reservation, aliases, default platform URLs, canonical URLs, redirects, and not-found behavior.
- Add exact-host custom-domain resolution, provider adapter, provider-supplied DNS instructions, verification/TLS polling, activation, primary selection, removal, reconciliation, and takeover protection.

**Exit gate:** An authorized user can build, preview, publish, and roll back a site; the public site never exposes a draft; unknown tenants and domains fail closed; a verified custom hostname serves only its assigned published site.

**Release milestone:** Agency and Distributor launch beta.

### Phase 5 — Cardholder enrollment and mCards operations

**Goal:** Turn public acquisition into a real supported digital-card experience.

**Deliverables:**

- Separate person identity, Distributor enrollment, and card instance records.
- Implement signup consent, duplicate/re-entry handling, email verification, expiry, resend, rate limiting, and recovery.
- Orchestrate card issuance through an mCards adapter with external mappings, observable failure states, reconciliation, and safe operator retry only after the selected mCards command has a documented idempotency strategy. The reviewed direct-issuance endpoint performs identity verification and remains disabled while KYC is outside scope.
- Render the cardholder app from the published Distributor configuration and the authenticated user's enrollment.
- Synchronize card status, balance, and settled activity through scoped reads, webhooks where available, periodic reconciliation, and freshness indicators.
- Implement supported Currency API operations with permission, validation, ledger/audit entries, idempotency, and separation of duties for sensitive adjustments.
- Implement Distributor cardholder search/support, invite, suspend/reactivate, PII masking, and export authorization.
- Define degraded behavior when mCards or a verification provider is unavailable.

**Exit gate:** A user can enroll, verify, receive one idempotently issued digital card, authenticate, and see only their own card/balance/activity; an authorized Distributor operator can support that enrollment without accessing another Distributor.

**Release milestone:** Cardholder operational beta.

### Phase 6 — Engagement, promotion, and operational reporting

**Goal:** Make acquisition, activation, retention, and routine Distributor operations production-capable.

**Deliverables:**

- Implement contact imports with file validation, row-level results, deduplication, consent/source tracking, suppression, and asynchronous processing.
- Persist campaigns, perks, offers, audience definitions or snapshots, messages, journeys, schedules, and delivery attempts.
- Integrate email first, then SMS and push according to approved providers and consent policy.
- Implement draft, approval, schedule, send, cancel, retry, and delivery-event state machines with idempotency.
- Add reusable lifecycle journey templates without silently changing a Distributor's customized copy or schedule.
- Implement activity search, operational transaction views, cardholder conversion funnel, delivery reporting, and asynchronous exports.
- Add retention, deletion, and PII redaction rules for contacts, imports, messages, deliveries, and exports.

**Exit gate:** A Distributor can import a real audience, resolve row issues, send an authorized communication to a consented audience, observe durable delivery results, and trace the operation through audit and support diagnostics.

### Phase 7 — Portfolio governance, transfers, analytics, and access at scale

**Goal:** Complete Agency-level governance and advanced multi-organization operation.

**Deliverables:**

- Replace Agency and Distributor dashboard, ledger, analytics, status mix, funnel, top-Distributor, and program-health fixtures with aggregates derived from authoritative data.
- Define metric contracts, time zones, currency handling, freshness targets, late-event correction, and immutable historical Agency attribution.
- Implement scheduled/materialized aggregates, scoped drill-down, PII-safe historical access, and audited exports.
- Implement Distributor transfer request, approvals, preflight, scheduling, cancellation, execution, failure recovery, notifications, and platform override.
- Reconcile entitlements, pending moderation, jobs, integrations, public configuration, and history policy during transfer.
- Implement batch invitations: paste and preflight first, then CSV, row overrides, durable results, and failure retries.
- Add role/access administration, ownership transfer, membership expiry, revocation, invitation batch history, and access-review reports.

**Exit gate:** Portfolio metrics reconcile with source data; historical results remain correctly attributed after transfer; a transfer changes governance without changing the Distributor identity or direct memberships; inherited access changes exactly at the effective time.

**Release milestone:** Feature-complete operational beta.

### Phase 8 — Education, help center, and support operations

**Goal:** Make the feature-complete product learnable and supportable without relying on the engineering team.

**Deliverables:**

- Implement role-aware onboarding checklists and guided walkthroughs for the five PRD training modules.
- Add contextual help links, empty-state guidance, validation recovery, locked-state explanations, and status definitions tied to the production workflows.
- Publish the six knowledge-base clusters from the PRD with versioned ownership and a release process.
- Add searchable help, article feedback, no-result reporting, related content, deep links from product screens, and vertical-aware terminology where needed.
- Create support diagnostics for request IDs, membership/access path, invitation state, job failures, integration mappings, domain state, publish versions, and sync freshness without exposing secrets or unnecessary PII.
- Write runbooks for access recovery, invitations, failed provisioning, publishing, domains, imports, delivery, mCards synchronization, transfers, and incident escalation.
- Measure onboarding completion, time to first published site, time to first cardholder, help search success, ticket deflection, and support resolution time.

**Exit gate:** New Agency and Distributor administrators can complete the core launch journeys using product guidance and published help; support can diagnose common failures using audited tools and runbooks rather than database access.

### Phase 9 — Migration, hardening, staged rollout, and GA

**Goal:** Prove the entire system under production conditions and retire prototype behavior.

**Deliverables:**

- Build repeatable fixture/prototype-to-production import tools where retained demo data has business value; otherwise create clean production tenants explicitly.
- Run migrations with dry-run reports, invariants, reconciliation, backups, rollback procedures, and post-migration verification.
- Remove prototype role switchers, browser persistence, fixture fallbacks, simulated verification, and any production paths that can synthesize unknown tenants.
- Complete threat modeling, penetration testing, dependency review, secret rotation, rate-limit validation, privacy review, data retention, and incident-response exercises.
- Complete performance/load testing, accessibility audit, cross-browser/mobile coverage, disaster-recovery restore, job recovery, and external-provider failure exercises.
- Define SLOs and alerts for authentication, APIs, jobs, publishing, public sites, domains, enrollment, issuance, integrations, and message delivery.
- Run staff-only, pilot-customer, limited-availability, and general-availability cohorts behind feature flags with explicit rollback criteria.
- Reconcile documentation, sales material, demos, and support claims to the actual production boundary.

**Exit gate:** All critical journeys pass end-to-end in production-like infrastructure; no critical data comes from prototype state; security and recovery findings are closed or explicitly accepted; launch SLOs, on-call ownership, support readiness, and rollback plans are approved.

**Release milestone:** General availability.

## 6. PRD coverage by phase

| PRD capability group | Owning phase |
|---|---|
| Authentication containment, scoped roles, multi-organization selection | 0–1 |
| Applications, pipeline, provisioning, owner invitation, launch overview | 2 |
| Card, app, features, benefits, currency, settings, moderation, audit history | 3 |
| Agency/Distributor site builder, public sites, publishing, rollback, domains | 4 |
| Signup, verification, issuance, cardholder app, balances, activity, support | 5 |
| Contacts, promotion hub, campaigns, journeys, perks, delivery, exports | 6 |
| Portfolio dashboards, analytics, ledgers, transfers, batch access management | 7 |
| Guided onboarding, contextual education, knowledge base, support tooling | 8 |
| Production migration, security, reliability, accessibility, rollout | 9 |

## 7. Definition of done for every production capability

A phase is not complete when only the UI works. Each capability must include:

1. Approved product state machine, ownership, permissions, validation, error, and recovery behavior.
2. Forward and rollback database migrations with constraints and tenant-aware indexes.
3. Server application service, repository filters, API contract, and idempotency where applicable.
4. Audit events and operational telemetry with no secrets or unnecessary PII.
5. Unit tests for policies and state transitions; integration tests for transactions, tenancy, and external adapters; end-to-end tests for the user journey.
6. Accessibility, responsive behavior, loading, empty, error, stale, and degraded states.
7. Feature flag, migration/backfill plan, rollout metrics, rollback criteria, and owner.
8. Contextual guidance, help article or runbook, and support diagnostic path.

## 8. Delivery organization and planning range

Recommended parallel workstreams after Phase 1:

- **Platform/IAM:** identity, authorization, organizations, governance, audit, jobs, observability, and developer platform.
- **Launch/Experience:** applications, onboarding, configuration, site builder, publishing, domains, and contextual education.
- **Cardholder/Integrations:** enrollment, mCards, currency, transactions, engagement providers, synchronization, and reporting data.

With one cross-functional team, the dependency sequence should be treated as roughly 35–50 calendar weeks. With two product squads plus shared platform/integration capacity, Phases 4 and 5 and portions of Phases 6–8 can overlap, giving a rough planning range of 24–34 calendar weeks. These are scope-ordering ranges, not commitments; provider readiness, compliance review, staffing, and the decisions below must be resolved before dates are baselined.

Each phase should be decomposed into vertical stories no larger than one deployable workflow, and each milestone should be released behind organization-level flags to real internal or pilot-customer tenants before broader rollout.

## 9. Decisions required before schedule commitment

| Decision | Recommended default | Needed by |
|---|---|---|
| Canonical tenant schema | Unified organizations and time-bound `governs` relationships | Phase 0 |
| Role assignment | Role templates on memberships; no production authorization from `users.role` | Phase 0 |
| Agency inherited scope | Explicit Agency membership scope: agency-only, all governed, or selected Distributors | Phase 1 |
| Initial publishing policy | Direct publishing for trusted Distributor admins with configurable Agency moderation | Phase 3 |
| mCards resource ownership | Local drafts; mCards authoritative only after supported publication/issuance | Phase 0–3 |
| Verification and communication providers | Transactional email first; add SMS/push only after consent and suppression design | Phase 0–5 |
| Job runtime and dead-letter tooling | One durable PostgreSQL-backed or managed queue abstraction with idempotent workers | Phase 0 |
| Object storage and scanning | Private tenant-scoped storage with signed delivery and validation/scanning | Phase 0–4 |
| Public platform/wildcard domains | Platform paths first, then default wildcard domains, then customer domains | Phase 0–4 |
| Transfer history policy | Source retains scoped historical aggregates; target receives prior detail only by agreement | Phase 1 |
| Analytics freshness | Operational views near-real-time where webhooks permit; portfolio aggregates on a declared schedule | Phase 5–7 |
| Help implementation | Versioned searchable content with contextual deep links and owned release workflow | Phase 6–8 |
| Data retention and deletion | Per record class, with immutable financial/audit exceptions documented | Phase 0–6 |

## 10. Principal risks and controls

- **Tenant data leakage:** address through the Phase 1 request context, repository filters, constraints/RLS, and a mandatory cross-tenant test matrix before product persistence.
- **Schema rework caused by transfers:** use stable organizations and governance relationships before creating Distributor-owned domain tables.
- **mCards contract ambiguity:** run contract spikes in Phase 0, store external mappings, use adapters, and expose synchronization freshness and reconciliation.
- **Duplicate external effects:** use idempotency keys, outbox jobs, webhook deduplication, and operator-safe retry paths.
- **Prototype and production state divergence:** migrate one vertical slice at a time, make the production source explicit, and delete each fallback after verification.
- **Publishing leakage:** render only immutable published versions; use signed preview grants and separate preview caching.
- **PII and communication abuse:** apply consent, suppression, rate limits, redaction, least privilege, export controls, retention, and audit.
- **Transfer-time inconsistency:** preflight dependencies, lock the active relationship, execute atomically, pause or reassign jobs, and reconcile external systems asynchronously.
- **Unverifiable release quality:** establish tests and observability in Phase 0 and use measurable exit gates instead of screen-completion status.

## 11. Recommended first backlog

The first implementation increment should contain only work that unlocks the Phase 2 vertical slice:

1. Close the mCards credential and proxy-route security gaps.
2. Approve the organization, governance, membership, access-scope, and record-ownership decisions.
3. Add test/CI foundations and a migration harness.
4. Implement organizations, governance relationships, memberships, role templates, invitations, audit, outbox, and request context.
5. Prove tenant isolation and direct versus inherited access with integration tests.
6. Persist application submission and review.
7. Implement transactional approval into Distributor creation and owner invitation.
8. Deliver invitation claim and membership-driven organization routing.
9. Replace the pipeline and Distributor launch dashboard data for that slice.
10. Release to internal staff behind an organization feature flag and observe the full workflow before expanding configuration scope.

This slice validates the hardest shared boundaries—identity, tenancy, authorization, transactions, audit, asynchronous delivery, and migration—before the team commits the larger prototype surface to production data.
