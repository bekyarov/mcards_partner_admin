# Architecture-Aligned mCards Implementation Phases

## Document status

- Status: Proposed implementation sequence
- Date: July 23, 2026
- Product: Partner Admin
- Source scope: [Architecture-Aligned Maximum mCards Capability Scope](architecture-aligned-mcards-capability-scope-2026-07-23.md)
- API contract reference: [mCards API Contract Reference](../mcards-api-reference-2026-07-23.md)
- Architecture map: [Architecture Documentation Map and Project Structure](../architecture/README.md)
- Baseline commit: `0f780c9` on `partner-admin-base`
- Intended implementation branch: `feature/partner-admin-implementation`

This document converts the Amber, Lyra, Mensa, and Norma product scope into dependency-ordered implementation phases. A phase is a completion boundary, not a time estimate. Each phase is intended to be small enough for one persistent agent goal while still producing a testable vertical or platform slice.

The source scope remains authoritative for product boundaries. This document is authoritative for implementation order, phase contents, and phase exit evidence once approved.

## 1. How to use this plan

### 1.1 Execution rules

1. Execute phases in dependency order. A phase may start early only when every dependency it actually consumes is complete.
2. Begin each phase with a current-state audit. Reuse correct implementation already present on the branch.
3. Do not mark a phase complete because code exists. Mark it complete only when its exit gate and common definition of done pass.
4. Keep identity, governance, permissions, support elevation, and entitlements locally authoritative.
5. Keep contract-gated mCards behavior disabled until its named gate is approved. A disabled conditional pack does not block completion of unrelated core work.
6. Replace fixtures, prototype role switches, and browser-local persistence capability by capability. Never remove a fallback before its production replacement is verified.
7. Update the implementation progress and traceability records after every phase.
8. Do not silently broaden a phase into a financial, compliance, infrastructure, or provider-contract project.

### 1.2 Required implementation records

Before implementation progresses beyond Phase P00, create and maintain:

- `docs/specs/implementation/progress.md`: phase status, evidence, blockers, and follow-up work;
- `docs/specs/implementation/decisions.md`: resolved, defaulted, contract-gated, and externally blocked decisions;
- `docs/specs/implementation/traceability.md`: source requirement → phase → code → test evidence;
- `docs/specs/implementation/mcards-operation-registry.md`: local use case → exact upstream operation and safety treatment;
- `docs/specs/implementation/feature-flags.md`: flag owner, default, cohorts, dependencies, stop condition, and removal condition;
- `docs/specs/implementation/runbooks/`: operational recovery procedures introduced by completed phases.

### 1.3 Phase statuses

| Status | Meaning |
|---|---|
| Not started | No implementation audit has been recorded. |
| Audit required | Relevant code exists, but the phase exit gate has not been proven. |
| In progress | The phase has an active implementation record and incomplete work. |
| Externally gated | All independent work is complete, but an approved external dependency is still required for an optional capability. |
| Complete | Every non-gated deliverable and exit criterion has objective evidence. |

## 2. Permanent implementation boundaries

These rules apply to every phase and cannot be overridden by convenience:

- Better Auth identifies all Partner Admin and cardholder users.
- PostgreSQL owns organizations, governance relationships, transfers, memberships, roles, permissions, scopes, invitations, entitlements, moderation, support elevation, and audit.
- mCards roles, returned resources, resource nesting, Marketer relationships, and credential capabilities never grant local access.
- Every provider request starts with a server-created local `RequestContext`, a local authorization decision, and an active connection-scoped mapping.
- Browsers never receive provider credentials or select arbitrary provider UUIDs.
- mCards owns issued-card operational state, balances, balance mutations, and settled provider activity.
- Local drafts and approved intent may precede provider publication, but one system must own the current mutable state after publication.
- Commands without safe retry semantics are never blindly retried.
- Direct issuance, physical fulfillment, balance mutation, and payment-event financial behavior remain disabled until their conditional packs are separately approved.
- Card Distribution and Billing Entity operations remain exception-only.

## 3. Baseline assessment at `0f780c9`

This is a routing assessment, not completion evidence. Every phase still begins with a focused audit.

| Area | Provisional state | Existing evidence | Principal remaining work |
|---|---|---|---|
| Better Auth and protected sessions | Partial production implementation | `lib/auth.ts`, `lib/auth/get-session.ts`, auth routes, reset flow, security tests | Full route matrix, cardholder identity separation, end-to-end session/recovery tests |
| Organizations and profiles | Substantial Amber implementation | `modules/organizations`, migrations `0000`–`0012`, organization APIs/UI | Repository/API tenant matrix, archive lifecycle, complete production projections |
| Memberships, roles, permissions, scopes | Substantial Amber implementation | `modules/identity-access`, authorization seed, request context, RLS migrations | Full assignment-ceiling tests, access-review workflow, removal of global-role dependencies |
| Invitations and batch invitations | Substantial Amber implementation | invitation services/routes, Resend adapter, outbox, claim flow | Delivery/retry operational tests, expiry cleanup, production diagnostics |
| Governance and transfers | Substantial domain implementation | transfer schema/services/routes/tests | Full execution worker, entitlement/mapping preflight, end-to-end effective-time tests |
| Audit, idempotency, and outbox | Foundation present | `modules/governance-audit`, `platform/idempotency`, `platform/jobs` | Coverage for every privileged mutation, leasing/recovery metrics, dead-letter UI/runbook |
| Support elevation | Foundation present | support schemas/services/routes/UI | Access review, production support console, expiry/revocation and audit verification |
| mCards connections and mappings | Initial Amber control plane present | `modules/integrations-mcards`, platform routes/UI, migration `0011` | Complete health/reconciliation, capability registry, all API-family adapters |
| Launch readiness | Initial implementation present | launch-readiness service and platform routes | Local configuration dependencies, operator recovery, non-platform projections |
| mCards operational reads | Legacy/prototype and incomplete | older `/api/mcards/*`, `lib/mcards/*`, mapping probes | Purpose-built mapped adapters and Lyra product DTOs for all approved reads |
| Program configuration | Mostly prototype | card/app/feature editors and local state | Typed persistence, versions, entitlement decisions, moderation, publication |
| Sites and domains | Prototype/specification only | page builder, local preview, architecture docs | Durable site model, secure assets/preview/publication, domain provider |
| Applications and provisioning | Prototype | application form/pipeline/wizard | Durable workflow, idempotent approval, manual mCards work queue |
| Contacts, engagement, and journeys | Prototype | promotion and campaign components | Consent, audiences, delivery providers, schedules, durable results |
| Enrollment and cardholder app | Prototype | signup and phone-preview components | People/enrollment model, verification, identity binding, mapped self-service |
| Ledger and analytics | Prototype/incomplete provider reads | transaction components and currency client | Normalized facts, polling, attribution, metrics, exports, freshness |
| Tests | Unit/domain baseline | 13 files and 56 tests at baseline | Database integration, route, browser E2E, accessibility, contract, failure, migration, and release suites |

Prototype dependencies are still present in `lib/network-builder/fixtures.ts`, `lib/network-builder/prototype-created-distributors.ts`, `components/prototype`, `use-prototype-distributor-state`, and multiple site, card, app, campaign, cardholder, analytics, and public routes. Their removal is assigned to the phase that supplies each replacement.

## 4. Common definition of done for every phase

A phase is complete only when all applicable items below have evidence.

### 4.1 Domain and persistence

- Domain invariants and state transitions are explicit and unit-tested.
- New tables use the canonical schemas, ownership rules, time conventions, and deletion policy.
- Database constraints enforce critical uniqueness and lifecycle invariants.
- Required indexes are justified by named query paths.
- Migrations apply from the previous production schema and from an empty test database.
- Backfill, compatibility, rollback, and destructive-change handling are documented.
- Transfer behavior is declared for every Distributor-owned or historically attributed record.

### 4.2 APIs and services

- Route handlers are thin and call application services.
- Every protected operation creates a `RequestContext` and performs a local policy check.
- Repositories repeat mandatory tenant/resource scoping.
- Inputs and provider responses are validated with Zod.
- Responses use purpose-built DTOs and do not expose raw provider payloads.
- Errors include a safe stable code, correlation ID, and appropriate HTTP status.
- High-volume lists use stable cursor pagination.
- Retriable commands use defined idempotency and replay behavior.

### 4.3 Provider behavior

- The mCards operation registry names the exact API, method, path, parent mapping, input schema, output schema, and PII class.
- Connection environment and allowed request host are verified.
- Timeouts, retry class, rate-limit treatment, and request correlation are defined.
- A write has preflight, confirmation, audit, read-back, reconciliation, ambiguity handling, a feature flag, and a support runbook.
- Provider downtime produces an explicit degraded state instead of a false empty result.
- Contract tests use pinned fixtures derived from the reviewed Swagger contract.

### 4.4 Security and privacy

- Direct, inherited, platform, support-elevated, and unrelated-tenant cases are tested.
- Sensitive fields have an explicit classification, masking rule, retention rule, and audit policy.
- Secrets remain server-side and logs are redacted.
- Public endpoints have abuse controls appropriate to their risk.
- Uploads validate type, size, ownership, and scanning state.
- High-risk commands use confirmation or step-up where specified.

### 4.5 Product experience

- Loading, empty, validation, conflict, locked, stale, degraded, success, and recovery states are implemented.
- UI permissions are explanatory but server authorization remains decisive.
- Accessibility covers keyboard use, labels, focus, errors, and required contrast.
- Contextual help accurately identifies core, guarded, gated, unsupported, and provider-degraded behavior.
- The production replacement is verified before its fixture or localStorage fallback is removed.

### 4.6 Operations and verification

- Required logs, metrics, traces, freshness markers, and alerts exist.
- Support diagnostics expose safe identifiers, attempts, state, and recovery actions.
- Unit, integration, tenant-isolation, route/contract, failure, and applicable E2E tests pass.
- `npm test`, `npm run type-check`, `npm run lint`, and `npm run build` pass.
- The progress record and traceability matrix link requirements to code and tests.
- Flags have rollout cohorts, stop conditions, and a removal plan.

## 5. Dependency map

```text
P00 implementation control and contract freeze
  │
  ├── Amber
  │   A01 runtime/data foundation
  │     → A02 identity/request context
  │     → A03 organizations/access
  │     → A04 invitations/audit/support
  │     → A05 governance/transfers
  │     → A06 mCards connections/mappings/jobs
  │     → A07 Amber production closure
  │
  ├── Lyra
  │   L01 provider adapter framework
  │     → L02 Distributor/program/card reads
  │     → L03 cardholder/account hierarchy reads
  │     → L04 activity/campaign/currency reads
  │     → L05 Admin/Marketer/Webhook diagnostics
  │     → L06 facts/sync/reconciliation/exports
  │     → L07 operational experiences and Lyra closure
  │
  ├── Mensa
  │   M01 configuration/entitlements/moderation
  │     → M02 Distributor styling/feature bundles
  │     → M03 Admin features/assets/distribution
  │     → M04 Marketer syndication/assignment chain
  │     → M05 card/profile/restriction controls
  │     → M06 webhook/round-up controls and Mensa closure
  │
  └── Norma
      N01 applications/provisioning
        → N02 site model/builder
        → N03 publishing/assets/domains
        → N04 contacts/signup/consent
        → N05 enrollment/verification/identity
        → N06 campaigns/provider publication
        → N07 journeys/communication delivery
        → N08 cardholder app/self-service
        → N09 acquisition/payment/round-up conditional lanes
        → N10 help/migration/GA closure
```

Some UI work may proceed in parallel using stable DTO contracts, but production enablement follows the dependency chain.

## 6. Decision and contract gates

| Gate | Earliest consuming phase | Default while unresolved |
|---|---|---|
| Local role catalog and assignment ceilings | A03 | Use the committed authorization catalog; no new role may exceed its assigning actor |
| Agency ↔ mCards Marketer relationship and allowed Agency writes | L05/M04 | Explicit mapping may be viewed; Agency provider writes disabled |
| Credential formats, scopes, limits, timeouts, request IDs, deprecation | A06/L01 | UAT-only connection validation; unsupported capabilities remain locked |
| Dashboard formulas, currencies, windows, freshness | L07 | Display source facts and declared freshness; do not label undeclared calculations as KPIs |
| Bounded transaction mirror completeness | L06 | Export only the locally observed bounded scope with visible coverage |
| Signed webhook delivery contract | L05/M06 | Subscription diagnostics/desired state only; delivery processing disabled |
| Feature distribution/assignment vocabularies | M03/M04 | Reads and local draft intent only |
| Cardholder profile and card-status self-service policy | M05/N08 | Platform/support guarded controls only; cardholder mutation disabled |
| Currency restriction precedence | M05 | No restriction publication |
| Round-up accounting and lifecycle | M06/N09 | Reads only |
| Campaign items and `send_card` semantics | N06/N09 | Campaign local workflow may complete; recipient publication and send-card disabled |
| Payment account onboarding and closure | N09 | Read-only projections |
| Direct issuance/compliance/fulfillment | N09 | Manual provisioning baseline |
| Balance mutation/conversion | Separate post-Mensa financial release | Disabled and absent from normal UI |
| Legacy Card Distribution/Billing Entity need | Separate exception | No adapter or product claim |

## 7. Phase P00 — implementation control and contract freeze

**Outcome:** Establish durable implementation control so later agent goals can complete without losing requirements or inventing provider behavior.

**Starting state:** The source scope and API reference exist, but there is no persistent phase ledger, operation registry, pinned Swagger directory, or requirement-to-test traceability file.

**Deliverables:**

- Create the implementation records listed in Section 1.2.
- Record the baseline commit, branch, package scripts, migrations, routes, modules, tests, and known prototypes.
- Import the eight reviewed Swagger files into a versioned contract fixture directory with source URL, retrieval date, and SHA-256.
- Build a machine-checkable operation inventory containing API family, operation ID, method, declared path, classification, target phase, and current enablement.
- Record all twenty scope decisions with owner, status, recommended default, and blocking phase.
- Define stable feature-flag naming and the rule that a missing flag defaults high-risk capabilities off.
- Define phase evidence format: changed files, migrations, tests, commands, screenshots where useful, remaining gates, and runbooks.
- Add documentation link validation and API inventory consistency checks.

**Verification:**

- Every requirement in source Sections 4–17 maps to at least one phase.
- Every one of the eight mCards API families appears in the operation registry.
- Every provider write has a tier and is disabled unless its prerequisites are named.
- The current working tree is clean before implementation starts.

**Exit gate:** Another agent can select any phase ID, identify its dependencies and gates, and determine objective completion evidence without rereading the entire historical documentation set.

## 8. Amber implementation phases

### A01 — runtime, environment, database, and shared API foundation

**Outcome:** Provide the safe runtime and persistence primitives used by all later phases.

**Starting state:** Drizzle migrations, timestamp helpers, an API handler, auth configuration, and PostgreSQL foundations exist but need a production audit.

**Deliverables:**

- Validate runtime, migration, and worker database roles and URLs; fail startup when production configuration is unsafe.
- Confirm canonical schema placement and document the temporary location of Better Auth tables if migration from `public` to `identity` is deferred.
- Verify migrations `0000`–`0012` from empty and from the previous committed snapshot.
- Standardize database UTC timestamps, injected clocks, UUID creation, archival semantics, and transaction helpers.
- Finalize the local API error envelope, correlation ID propagation, Zod validation, and cursor conventions.
- Finalize outbox enqueue-after-commit and idempotency storage/replay interfaces.
- Introduce a typed server configuration loader with secret redaction and environment validation.
- Add health endpoints for application, database, worker reachability, migration state, and safe configuration status.

**Verification:**

- Migration tests prove clean install and upgrade.
- Production refuses auth bypass, unsafe database roles, missing critical secrets, and malformed provider host allowlists.
- API handler tests cover validation, authorization, conflict, not-found, rate-limit, and unexpected failures.
- Logs never contain database URLs, service-role keys, invitation secrets, or provider credentials.

**Exit gate:** Application and worker processes start only with valid safe configuration; migrations and shared API primitives are repeatable and tested.

### A02 — Better Auth identity, session, recovery, and request context

**Outcome:** Every protected request is tied to one active local identity and an explicit selected access context.

**Starting state:** Better Auth, identity status, session helpers, portal routing, password reset, and organization selection are partially implemented.

**Deliverables:**

- Audit signup, login, logout, session refresh, password reset, account linking, disabled identity, and archived identity behavior.
- Make identity status enforcement common to route handlers, server components, and workers acting for users.
- Finalize selected-organization cookies and reject selection not reachable by an active access path.
- Load direct membership, inherited governance access, platform membership, support elevation, permissions, scopes, and entitlements into `RequestContext`.
- Define separate Partner Admin and future cardholder portal/audience rules without creating an mCards identity bridge.
- Remove remaining production authorization dependency on global `users.role`.
- Add safe session invalidation when identity or membership is disabled.
- Preserve correlation and access-path information for audit.

**Verification:**

- Test active, disabled, archived, expired-session, malformed-cookie, and organization-switch cases.
- Test that an mCards UUID, email match, provider token, or provider role cannot authenticate a user.
- Browser tests cover login, recovery, workspace selection, logout, and denied navigation.

**Exit gate:** Every protected surface derives identity and selected organization from Better Auth plus PostgreSQL, and invalid access fails closed.

### A03 — organizations, memberships, roles, scopes, and tenant enforcement

**Outcome:** Agencies and Distributors have durable local identity and deny-by-default access across all repository and API paths.

**Starting state:** Unified organizations, profiles, memberships, role templates, permissions, access scopes, platform memberships, RLS, and management UI exist in substantial form.

**Deliverables:**

- Complete Agency and Distributor create, read, update, archive, and profile validation workflows.
- Enforce unique stable slugs and immutable organization type.
- Finalize membership lifecycle, validity windows, role assignments, scope assignments, assignment ceilings, and revocation.
- Finalize direct, inherited, and platform access-path calculation with no implicit parent-child grants.
- Ensure every organization repository requires an explicit scope object.
- Complete selected RLS policies and prove runtime roles cannot bypass them.
- Produce a permission matrix for platform, Agency, Distributor, support, and future cardholder actors.
- Replace organization/team screens that still read fixtures with purpose-built API projections.

**Verification:**

- Tenant matrix covers two Agencies, multiple Distributors, unrelated users, direct Distributor access, inherited Agency access, expired access, platform access, and no access.
- Repository and route tests both reject cross-tenant identifiers.
- Assignment tests prove an actor cannot grant a role, permission, scope, or validity they do not control.

**Exit gate:** Organization and access decisions are durable, server-enforced, tenant-tested, and independent of mCards.

### A04 — invitations, access reviews, audit, and support elevation

**Outcome:** Administrators can grant and review access through secure workflows, and support can assist only through time-limited audited elevation.

**Starting state:** Single/batch invitations, secure claim tokens, delivery jobs, Resend, audit storage, and support elevation foundations exist.

**Deliverables:**

- Complete single invitation issue, resend, revoke, expiry, supersession, acceptance, and existing-user behavior.
- Complete batch preflight, per-row decisions, duplicate handling, partial submission, retry, history, and CSV results.
- Add expiry and failed-delivery maintenance jobs.
- Add periodic access reviews with reviewer scope, due dates, decisions, escalation, and completion evidence.
- Ensure invitation acceptance cannot widen the approved role or Distributor scope.
- Complete support elevation request, approval, limited permission set, expiry, revocation, and active-session reevaluation.
- Ensure every privileged command produces one append-only audit event with actor, selected organization, access path, target, outcome, and correlation ID.
- Add operator diagnostics for delivery attempts without exposing claim tokens.

**Verification:**

- Token hashing, one-time use, expiry, replay, revoke, and supersession tests pass.
- Batch tests cover mixed valid/invalid rows and idempotent retry.
- Support tests cover self-approval denial, excessive requested permission, expiry, revocation, and cross-tenant denial.
- Email adapter tests never perform real delivery in unit suites.

**Exit gate:** Access grant, review, recovery, and support workflows are secure, observable, and auditable without manual database changes.

### A05 — governance, transfers, entitlements, and effective-time access

**Outcome:** A Distributor can change governing Agency without changing its identity, direct team, owned records, or provider mappings.

**Starting state:** Transfer tables, domain rules, APIs, and unit tests exist; end-to-end execution and downstream reevaluation remain incomplete.

**Deliverables:**

- Complete request, review, approve/reject, cancel, schedule, execute, fail, retry, and completion transitions.
- Enforce at most one active governing Agency with half-open effective periods.
- Freeze transfer inputs at approval and re-run blocking preflight immediately before execution.
- Preserve Distributor-owned state and immutable historical Agency attribution.
- Recompute inherited access exactly at the effective instant.
- Define and implement entitlement transfer treatments: retain, revoke, inherit-from-target, and requires-review.
- Reevaluate active mappings, Marketer relationships, webhooks, provider credentials, published configuration, jobs, and launch state.
- Fail provider writes closed while transfer reconciliation is unresolved.
- Add transfer history and recovery UI for platform, source Agency, target Agency, Distributor, and support audiences.

**Verification:**

- Concurrency tests prevent overlapping governance intervals and double execution.
- Time-bound tests prove access immediately before and after effective time.
- Tests prove direct Distributor memberships and stable IDs survive transfer.
- Failed downstream work is retryable without duplicating the governance transition.

**Exit gate:** Transfer execution is atomic locally, downstream effects are recoverable, and no provider resource defines governance.

### A06 — mCards connections, mappings, jobs, health, and launch readiness

**Outcome:** Platform operators can safely connect pre-existing local Distributors to pre-existing mCards resources and diagnose readiness.

**Starting state:** Connection, mapping set, mapping validation, launch, readiness, and platform administration foundations exist.

**Deliverables:**

- Finalize connection lifecycle for UAT and production, credential references, host allowlists, enable/disable, health, and rotation.
- Never persist credential values; resolve approved `env:MCARDS_*` references only inside server adapters.
- Finalize connection-scoped mappings for Distributor, Marketer, distributor card, currency, currency provider, gateway, and later resources.
- Validate parent-child relationships through purpose-built reference probes.
- Store validation runs, safe error categories, last attempt, last success, and operator guidance.
- Complete outbox leasing, attempts, retry policy, dead-letter state, manual retry, and stuck-job recovery.
- Calculate launch readiness from local identity/access/configuration requirements plus active validated mappings.
- Keep Distributor/card/currency creation as an observable manual provider work item.
- Contain or retire legacy `/api/mcards/*` paths so they cannot expose credentials or accept arbitrary provider identifiers.

**Verification:**

- Host-confusion, disabled-connection, missing-secret, wrong-environment, mapping-mismatch, timeout, and provider-error tests pass.
- Mapping validation cannot grant local permission.
- Job tests cover lease expiry, retryable/non-retryable errors, dead letter, manual retry, and duplicate dispatch.
- Launch cannot go live with stale or invalid blocking mappings.

**Exit gate:** Mapped provider access is explicit, environment-safe, locally authorized, observable, and recoverable.

### A07 — production shells, prototype containment, and Amber closure

**Outcome:** Platform, Agency, and Distributor administrators use production identity, organization, access, mapping, audit, and support surfaces.

**Starting state:** Production and prototype experiences coexist; navigation already hides some prototype-only areas for database-backed workspaces.

**Deliverables:**

- Finalize platform, Agency, and Distributor shells from server-loaded workspace context.
- Replace role switchers with real permission-driven navigation outside explicit demo routes.
- Implement accessible locked, gated, degraded, no-access, and support-elevated states.
- Remove fixture/localStorage fallbacks for all Amber-owned identity, team, organization, invitation, transfer, mapping, launch, audit, and support pages.
- Add capability-accurate contextual help.
- Add Amber dashboards for mapping health, jobs, access reviews, invitations, transfers, audit, and launch readiness.
- Execute migration/backfill for any legacy organizations, roles, memberships, or external IDs.
- Run the complete Amber security, migration, failure, and browser journey suite.

**Verification:**

- Separate-browser E2E tests cover platform setup, Agency membership, direct Distributor membership, invitation acceptance, workspace switching, transfer, mapping validation, and support elevation.
- Credential-exposure and cross-tenant suites pass.
- No Amber-critical workflow imports fixtures or stores authoritative state in localStorage.

**Exit gate:** The complete Amber definition of done in the source scope is met and evidenced; Lyra can depend on stable local authorization and mappings.

## 9. Lyra implementation phases

### L01 — modern mCards adapter and contract-test framework

**Outcome:** All modern provider reads share one typed, observable, connection-aware adapter foundation.

**Prerequisite:** A07.

**Deliverables:**

- Create separate adapter ports for Distributors v1, Cards v1, Currency v2, Payment v2, Webhooks v2, Admin v1, and Marketer v1.
- Keep Card Distribution outside the default registry.
- Implement connection resolution, credential injection, base-path composition, allowed-host enforcement, timeout, safe retry for reads, request correlation, rate-limit parsing, and safe error translation.
- Generate or hand-author narrow DTO schemas from pinned contracts; do not expose generated provider types across domain boundaries.
- Normalize UUIDs, dates, coordinates, status values, pagination, decimal strings, minor units, and nullable fields per operation.
- Add recorded/synthetic contract fixtures for success, empty, pagination, malformed response, provider error, timeout, and rate limit.
- Add a capability registry that can explain unavailable operations by connection/environment.

**Verification:**

- Contract tests cover every adapter operation before a product page uses it.
- Attempts to compose a host from user input or use a mapping from another connection fail.
- Read retries are bounded and never turn a provider error into an empty list.

**Exit gate:** Later Lyra phases can add an operation by registering a validated adapter method rather than creating ad hoc HTTP calls.

### L02 — Distributor, Marketer reference, program, cardholder, and card reads

**Outcome:** Authorized users can navigate from one mapped local Distributor to its provider operational hierarchy.

**Prerequisite:** L01.

**Deliverables:**

- Implement mapped Distributor show and related Marketer/distributor-card reference reads.
- Implement dashboard/statistic reads as source-labeled facts until KPI formulas are approved.
- Implement cardholder list/show and issued-card list/show projections with role-aware PII masking.
- Validate every nested provider child against the mapped parent; never trust a browser-supplied UUID.
- Add stable local query APIs for Distributor summary, program/card summary, cardholder search, and issued-card detail.
- Record freshness, request scope, source operation, last attempt, and last success.
- Add support diagnostics that expose safe resource lineage and correlation IDs.

**Verification:**

- Cross-Distributor and cross-connection UUID substitution fails.
- PII masking tests cover platform, Agency, Distributor, support, and unauthorized actors.
- Empty, stale, partial, timeout, and malformed-provider states are visible and distinguishable.

**Exit gate:** The core mapped hierarchy is usable without generic proxies or fixture data.

### L03 — Cards hierarchy, payment-account hierarchy, and linked-bank reads

**Outcome:** All safely scoped Cards v1 hierarchy reads and Payment read projections are available to appropriately authorized actors.

**Prerequisite:** L02.

**Deliverables:**

- Implement Cards v1 distributor-card, cardholder-card, transaction, payment-account, payment-account transaction, and linked-bank transaction reads.
- Implement Payment v2 gateway and account discovery reads.
- Store Cards, Payment, and Distributor identifiers in distinct mapping namespaces.
- Define cardholder-sensitive and linked-bank-specific permissions; linked-bank detail defaults off for broad administrative roles.
- Add bounded cursor/query controls and provider pagination guards.
- Expose purpose-built administrator, support, and later cardholder DTOs with the minimum required fields.
- Add freshness and privacy explanations to account and transaction surfaces.

**Verification:**

- Payment or issued-card children cannot be read without validating their mapped ownership path.
- Linked-bank data remains unavailable without its explicit permission.
- Account/status vocabulary is normalized without inventing lifecycle transitions.

**Exit gate:** Every approved Cards and Payment read has a safe product or diagnostic projection.

### L04 — transactions, locations, terminals, campaigns, currency, and round-up reads

**Outcome:** Distributor operational teams can inspect activity and reference data across the remaining primary read surfaces.

**Prerequisite:** L02.

**Deliverables:**

- Implement Distributor transaction search/detail with documented filters and bounded pagination.
- Implement locations, terminals, merchant categories, campaign, campaign restriction/item, delivery result, and activation result reads.
- Implement Currency currency/provider/association/balance/restriction/card/transaction reads.
- Implement round-up settings, configuration, event, and related transaction reads without enabling configuration writes.
- Normalize monetary values through operation-specific decimal policies and explicit units.
- Add safe local APIs and UI surfaces for transaction activity, merchant references, campaigns, currency, balances, restrictions, and round-ups.
- Record coverage limitations where no program-wide incremental stream exists.

**Verification:**

- Monetary conversion tests cover signs, precision, unknown currencies, and malformed values.
- Transaction searches enforce maximum windows and page limits.
- Campaign and currency child resources validate their mapped ancestry.

**Exit gate:** The remaining safely scoped Distributor and Currency operational reads are available with accurate limits and freshness.

### L05 — Admin, Marketer, and Webhooks diagnostics reads

**Outcome:** Platform and explicitly mapped Agency operations can inspect the provider distribution chain and webhook capabilities without gaining provider-derived authority.

**Prerequisite:** L01 and A05.

**Deliverables:**

- Implement Admin feature, distribution, syndication, Marketer, Distributor, and card reference reads.
- Implement Marketer show, features, syndications, assignments, Distributors, distributor cards, and assignment-card reads.
- Implement Webhooks list/show and supported-event discovery.
- Represent local Agency ↔ Marketer mapping as explicit, reviewable, connection-scoped state.
- Add distribution-chain diagnostics from Admin feature through syndication, assignment, and Distributor card bundle.
- Add webhook desired-state/read-only diagnostics without claiming signed delivery support.
- Ensure Admin or Marketer visibility never expands local organization access.

**Verification:**

- Agency users without an approved Marketer mapping cannot view Marketer-scoped resources.
- Platform access is controlled by local platform permissions, not Admin API credentials.
- Diagnostic chains surface missing or inconsistent mappings without mutating provider state.

**Exit gate:** Provider feature/distribution and webhook topology is observable and locally governed.

### L06 — normalized facts, bounded synchronization, reconciliation, metrics, and exports

**Outcome:** Provider activity can be queried and reported from durable, attributable, freshness-aware local projections.

**Prerequisite:** L03–L05.

**Deliverables:**

- Add transaction streams, sync scopes, cursors/watermarks, sync runs, reconciliation findings, append-only facts, and replaceable current projections.
- Define deduplication and version keys per provider operation.
- Use per-card `updated_since` polling where supported and bounded reconciliation reads elsewhere.
- Preserve immutable Distributor, attributed Agency, occurrence time, source connection, and provider identity.
- Handle corrections, reversals, status changes, late events, and replay without overwriting facts.
- Define metric contracts, time zones, currencies, dimensions, late-event policy, and refresh state.
- Add asynchronous bounded exports with permission, scope, coverage statement, expiry, and audit.
- Add sync health, lag, last success, failure, reconciliation, and export job diagnostics.

**Verification:**

- Replay fixtures do not duplicate facts.
- Transfer tests preserve historical attribution while current access follows governance policy.
- Export tests prove tenant scope, PII masking, expiry, and declared completeness.
- Reconciliation detects missing, extra, divergent, and malformed records.

**Exit gate:** Operational facts and metrics are explainable, attributable, reproducible, and honest about bounded completeness.

### L07 — operational consoles, Agency portfolio, and Lyra closure

**Outcome:** Platform, Agency, and Distributor users can use the complete approved read surface through coherent production experiences.

**Prerequisite:** L02–L06.

**Deliverables:**

- Replace transaction, cardholder, card, campaign, currency, analytics, and portfolio fixtures with production query projections.
- Build Distributor operational navigation and detail experiences around source, freshness, scope, masking, and degraded state.
- Build Agency portfolio summaries from declared local metrics, preserving transfer attribution rules.
- Add platform provider health, capability, synchronization, and reconciliation consoles.
- Add bounded exports and support diagnostics to the relevant audiences.
- Remove legacy read proxies after replacement routes and migration evidence pass.
- Run all modern read operations through the operation-registry coverage audit.

**Verification:**

- Every approved modern GET operation is either used by a product/diagnostic surface or explicitly justified as intentionally unused.
- Browser tests cover cross-role projections, stale/degraded states, pagination, export, and transfer visibility.
- No Lyra operational page treats provider failure as zero activity.

**Exit gate:** The complete Lyra definition of done is met, and every safely scoped modern read is secure, useful, and operable.

## 10. Mensa implementation phases

### M01 — typed configuration, entitlement resolution, moderation, and publication

**Outcome:** Customer-facing and provider-published configuration begins as durable, versioned, locally governed intent.

**Prerequisite:** L07.

**Deliverables:**

- Implement closed configuration roots for brand, card product, app composition, benefit program, currency display, and operational settings.
- Add mutable drafts with revisions and immutable versions with schema version, content hash, provenance, and publication status.
- Implement entitlement grants, provenance, effective projection, deny/limit precedence, validity, and transfer treatment.
- Implement moderation policy inheritance, immutable submissions, comparisons, decisions, resubmission, and status history.
- Define publish ordering and consistent projections for admin, public, signup, and cardholder consumers.
- Add optimistic concurrency, preview projections, validation, rollback-by-republication, and audit.
- Keep provider publication behind per-resource adapters and flags.

**Verification:**

- Concurrent editors cannot silently overwrite each other.
- Submitted revisions cannot mutate during review.
- Unentitled configuration is rejected server-side.
- Transfer tests exercise every entitlement treatment.

**Exit gate:** Configuration intent, entitlement decisions, moderation, and publication history are durable and consistent.

### M02 — Distributor styling and feature-bundle control

**Outcome:** Authorized Distributors can publish supported card/app presentation and manage entitled card features.

**Prerequisite:** M01.

**Deliverables:**

- Map local card/app styling drafts to the exact Distributors styling operations.
- Add image upload preparation, file validation, private staging, scanning, publication, and provider read-back.
- Implement feature catalog availability from Lyra reads.
- Implement guarded bundle add, enable/disable, order, and remove commands.
- Validate entitlement, mapped card, current state, and moderation before dispatch.
- Persist immutable command intent, safe provider references, read-back result, and reconciliation state.
- Replace prototype card designer, app configuration, and feature editor persistence for supported fields.

**Verification:**

- Unsupported or unentitled features cannot be published.
- Duplicate/reordered feature commands reconcile to the provider result.
- Upload failures leave no published local state and have operator recovery.

**Exit gate:** Supported presentation and feature-bundle changes are versioned, authorized, observable, and recoverable.

### M03 — Admin feature lifecycle, assets, distribution, and syndication

**Outcome:** Platform operators can manage provider features and their upstream distribution through locally approved workflows.

**Prerequisite:** M01 and L05.

**Deliverables:**

- Implement local feature draft/mapping state for Admin-created or Admin-managed provider features.
- Implement guarded feature patch, display/secondary/campaign/banner asset publication, and read-back.
- Keep feature creation Tier C until uniqueness and lifecycle rules are confirmed; allow the rest of the phase to complete with creation disabled.
- Implement distribution configuration using confirmed mode vocabularies.
- Implement syndication update and, when approved, create workflows.
- Add preflight showing downstream Marketers, assignments, Distributor cards, and potential impact.
- Add command history, ambiguity state, reconciliation, flag stop condition, and runbook.

**Verification:**

- Only locally authorized platform actors can issue Admin commands.
- Asset and distribution changes reconcile through authoritative reads.
- Unconfirmed create semantics remain unavailable and accurately explained.

**Exit gate:** Existing provider features can be safely administered and distributed; optional creation is either proven or explicitly gated.

### M04 — Marketer assignment chain and end-to-end recovery

**Outcome:** Explicitly mapped Marketer relationships can carry an approved feature through syndication and assignment to selected Distributor cards.

**Prerequisite:** M03 and approved Agency/Marketer policy.

**Deliverables:**

- Implement local desired state for Marketer syndications, assignments, and selected cards.
- Define whether Agency actors may execute, request, or only moderate each command.
- Implement guarded assignment/syndication updates and approved creates.
- Validate that every selected card belongs to a locally governed Distributor and mapped Marketer chain.
- Reconcile Admin feature → syndication → Marketer assignment → selected cards → Distributor bundle.
- Add partial-failure handling, resume/recovery, and operator diagnostics.
- Reevaluate mappings and disable writes during Distributor transfer ambiguity.

**Verification:**

- A mapped Marketer does not grant access to unrelated local Agencies or Distributors.
- Partial chain failure can resume without duplicating completed provider effects.
- Transfer tests fail provider writes closed until the chain is valid.

**Exit gate:** The full feature-distribution chain is operable, locally authorized, and recoverable.

### M05 — cardholder profile, card status, and currency-restriction controls

**Outcome:** Support and approved program operators can perform reversible operational controls with strict local policy.

**Prerequisite:** L03, L04, and common command safety.

**Deliverables:**

- Implement guarded cardholder profile patch for contracted fields with PII classification and before/after audit.
- Implement guarded card enable/disable with current-state preflight, confirmation, reason, and read-back.
- Define and implement currency restriction draft, precedence, compatibility validation, publication, and removal.
- Separate support/operator permissions from future cardholder self-service permissions.
- Add command idempotency records even where provider idempotency is absent, preventing automatic duplicate dispatch.
- Add ambiguous-outcome state and manual reconciliation.
- Add UI history, confirmation, locked/gated states, and recovery guidance.

**Verification:**

- Cross-cardholder/card mapping substitution fails.
- Profile audit is useful without logging unnecessary PII.
- Card-status and restriction commands are never blindly retried.
- Restriction publication remains disabled if precedence is unresolved.

**Exit gate:** Every enabled profile, card-status, and restriction command has local authorization, read-back, reconciliation, and recovery.

### M06 — webhook desired state, round-up controls, and Mensa closure

**Outcome:** Webhook registration and any approved round-up configuration are managed as reconciled desired state, and the Mensa release is closed.

**Prerequisite:** M01–M05.

**Deliverables:**

- Implement local webhook desired state, endpoint reference, secret-manager reference, selected event types, status, and reconciliation history.
- Implement guarded Webhooks create/update/delete after supported-event validation.
- Do not enable event delivery processing until signature, envelope, retry, replay, and response contracts are approved.
- Keep round-up reads available from Lyra.
- Add local round-up settings/configuration intent and support diagnostics.
- Enable round-up writes only if accounting-position ownership, fees, precision, caps, failure/reversal, idempotency, and lookup rules are approved.
- Run a provider-write audit covering every Mensa command, flag, read-back, ambiguity state, and runbook.
- Replace remaining supported configuration prototypes and complete Mensa E2E journeys.

**Verification:**

- Desired state reconciles provider subscription drift.
- Secrets never appear in product DTOs, logs, or audit payloads.
- Disabled webhook delivery and round-up writes cannot be reached by hidden routes.
- Every enabled Mensa write has an ambiguity recovery exercise.

**Exit gate:** The complete Mensa definition of done is met; the feature chain and every enabled reversible provider command are operable and recoverable.

## 11. Norma implementation phases

The N02–N03 site-builder and public-site work is expanded into an independently deliverable slice in [Norma Sites — Site Builder and Compiled Public Sites](norma-sites-builder-and-compiled-public-sites-2026-07-29.md).

### N01 — Distributor applications, review, provisioning, and manual provider work

**Outcome:** A prospect can apply, an Agency can decide, and approval creates one durable local Distributor plus an observable provider-provisioning workflow.

**Prerequisite:** A07 and M01 for final configuration/readiness integration.

**Deliverables:**

- Persist public applications, normalized contact data, consent evidence, acquisition provenance, duplicate signals, and status history.
- Add rate limiting, bot/abuse controls, safe public errors, and PII retention.
- Implement review, request-more-information, reject, approve, and archive transitions.
- Make approval idempotently create the Distributor, governance relationship, baseline entitlements, launch record, owner invitation, audit, and outbox work.
- Persist resumable provisioning drafts and readiness checks.
- Create manual mCards work items for Distributor/card/currency provisioning; never call an invented provider create endpoint.
- Add Agency pipeline, application detail, review, provisioning, failure, retry, and launch UI.
- Remove application pipeline and Distributor wizard localStorage authority.

**Verification:**

- Duplicate submissions and repeated approval do not create duplicate Distributors or invitations.
- Public users cannot enumerate applications.
- Separate-browser E2E covers application through owner invitation and first workspace access.

**Exit gate:** The full local acquisition/provisioning path works while provider resource creation remains explicitly manual.

### N02 — site document model, section registry, drafts, and builder

**Outcome:** Agencies and Distributors can create durable typed sites without an unrestricted arbitrary-code canvas.

**Prerequisite:** M01.

**Deliverables:**

- Implement sites, pages, mutable drafts, immutable versions, schema migrations, and optimistic revisions.
- Implement the approved twenty-section registry, variants, semantic theme, navigation, SEO, footer, and required legal content.
- Implement Agency and Distributor capability profiles and field ownership.
- Implement reusable content and governed Agency packages with immutable pinned references.
- Implement public-safe bindings to published local projections of configuration, benefits, campaigns, offers, eligibility, forms, and approved metrics.
- Implement autosave, conflict recovery, validation, responsive preview, and accessibility checks.
- Replace page-builder localStorage authority for the supported document model.

**Verification:**

- Invalid/unknown sections and bindings cannot publish.
- Concurrent editors receive a recoverable conflict.
- Package updates cannot mutate already published pinned content.

**Exit gate:** A complete valid site can be authored and previewed from durable state.

### N03 — assets, moderation, publication, routes, and custom domains

**Outcome:** Only immutable approved site versions are publicly served on owned routes and verified hostnames.

**Prerequisite:** N02.

**Deliverables:**

- Implement private asset metadata, tenant ownership, signed upload, type/size checks, scan state, derivative processing, and retention.
- Implement secure expiring preview grants that never create a public route.
- Implement direct or moderated publication, immutable snapshot creation, cache invalidation, and rollback-by-republication.
- Implement route claims, slug reservation, aliases, canonical URLs, redirects, and exact-host resolution.
- Implement a domain-provider adapter for DNS instructions, ownership verification, TLS state, activation, primary selection, removal, and reconciliation.
- Prevent hostname takeover and fail unknown hosts closed.
- Ensure public rendering uses only published snapshots and safe local projections; never call mCards from the browser.
- Remove fixture/public-preview fallbacks after migration and reconciliation.

**Verification:**

- Drafts and private assets cannot be fetched publicly.
- Hostname normalization and takeover tests cover case, IDNA, ports, paths, stale claims, and reassignment.
- E2E proves publish, route serve, custom-domain activation, rollback, and unknown-host failure.

**Exit gate:** Public sites are immutable, correctly routed, secure, accessible, and recoverable.

### N04 — contacts, imports, signup/contact flows, consent, and suppressions

**Outcome:** Public acquisition and administrative contact workflows produce durable, consent-aware local records.

**Prerequisite:** N03.

**Deliverables:**

- Implement people/contacts separately from Distributor enrollment.
- Implement normalized contact points, provenance, duplicate/merge policy, and bounded PII retention.
- Implement immutable form/signup-flow versions pinned by published sites.
- Implement contact and signup submissions with schema validation, consent evidence, acquisition attribution, abuse controls, and safe recovery.
- Implement append-only consent events, effective consent, channel preferences, global/organization suppressions, and legal-basis metadata.
- Implement import jobs, file safety, row parsing, per-row decisions, duplicates, partial acceptance, retry, and results.
- Add contact list/detail, import, merge, consent, suppression, and provenance experiences.
- Remove local-list storage from the corresponding public and admin workflows.

**Verification:**

- Submitted forms continue validating against their pinned version after later edits.
- Consent and suppression state is deterministic and append-only.
- Import tests cover malformed files, oversized inputs, duplicates, partial errors, cancellation, and tenant isolation.

**Exit gate:** Contacts and public forms are durable, privacy-aware, versioned, and safe for engagement/enrollment consumers.

### N05 — enrollment, verification, cardholder identity, and mappings

**Outcome:** A person can enter one controlled enrollment per Distributor and later bind a Better Auth cardholder identity to verified local evidence.

**Prerequisite:** N04 and L02.

**Deliverables:**

- Implement enrollments, status history, pinned signup flow, consent references, and one-person-per-Distributor invariants.
- Select and implement a verification-provider adapter with challenge expiry, resend, attempt limits, abuse prevention, recovery, and audit.
- Implement controlled Better Auth cardholder account creation/linking.
- Never link by email or phone equality alone.
- Add cardholder/card external mappings only after verified enrollment and controlled operator/provider evidence.
- Implement support workflows for mismatch, duplicate person, failed verification, mapping conflict, and account recovery.
- Classify and mask enrollment, verification, contact, and provider PII.
- Add cardholder portal audience enforcement separate from administrator workspace selection.

**Verification:**

- Duplicate enrollment and identity-link races are concurrency-tested.
- Verification replay, brute force, expiry, resend, and recovery tests pass.
- Cardholder identity cannot access another person or Distributor enrollment.

**Exit gate:** Enrollment and identity binding are local, evidence-based, privacy-aware, and ready for mapped cardholder experiences.

### N06 — local campaigns, audiences, offers, and mCards publication

**Outcome:** Distributors can author approved campaigns locally and publish only supported campaign state to mCards.

**Prerequisite:** N04, M01, and L04.

**Deliverables:**

- Implement snapshot and dynamic audience definitions with reproducibility and scope.
- Implement versioned offers/perks as local value propositions.
- Implement campaign roots, immutable approved versions, pinned offers, messages, schedules, cancellation, and status history.
- Recheck consent, preference, and suppression when resolving recipients and immediately before external dispatch.
- Implement guarded mCards campaign create and publish/unpublish where uniqueness and recovery semantics are confirmed.
- Implement location restrictions and provider read-back.
- Keep campaign-item/recipient publication disabled until the bare-array schema, partial failure, duplicate, and reconciliation rules are confirmed.
- Reconcile local approved intent with provider campaign state and delivery/activation result reads.
- Replace campaign prototypes only for capabilities whose durable replacement is complete.

**Verification:**

- Audience snapshots are stable and tenant-scoped.
- A suppressed or non-consented recipient cannot dispatch.
- Provider campaign ambiguity produces a recoverable state, not automatic recreation.

**Exit gate:** Local campaign governance is complete and every enabled mCards campaign operation is consent-aware and reconcilable.

### N07 — communication delivery and automated journeys

**Outcome:** Transactional and marketing communications execute durably through selected providers with consent-aware orchestration.

**Prerequisite:** N04 and N06.

**Deliverables:**

- Add email, SMS, and push provider ports only for approved channels/providers.
- Implement message rendering, versioning, localization policy, sender identity, provider mapping, and safe previews.
- Implement delivery intents, attempts, provider events, retry classes, bounces, complaints, unsubscribes, and suppression updates.
- Implement journey definitions, immutable versions, eligibility, enrollments, scheduled steps, waits, exits, cancellation, and idempotent execution.
- Recheck current consent/suppression at every send step.
- Ingest contracted mCards claimed-offer events only after the signed event pack is approved; otherwise use reconciled polling/manual triggers.
- Add scheduler, worker, dead-letter, reconciliation, and support diagnostics.
- Implement campaign/journey analytics from durable facts rather than UI counters.

**Verification:**

- Job replay cannot duplicate a send or journey step.
- Consent withdrawal stops future marketing sends.
- Provider event replay is idempotent and updates delivery state correctly.
- Journey version changes do not mutate active pinned enrollments unexpectedly.

**Exit gate:** Communications and journeys are durable, consent-safe, idempotent, and supportable.

### N08 — cardholder app and guarded self-service

**Outcome:** Authenticated cardholders see only their own mapped programs, cards, balances, transactions, accounts, round-ups, profile, and support.

**Prerequisite:** N05 and L03–L06.

**Deliverables:**

- Implement `My Programs`, `My Card`, balances, transactions, payment accounts, round-up events, profile, and help projections.
- Resolve all resources from active local enrollment and mappings; reject arbitrary provider identifiers.
- Show freshness and visibly stale provider-backed state.
- Implement guarded profile update using the M05 command path.
- Enable cardholder card status self-service only if policy explicitly permits it; otherwise provide support handoff.
- Treat payment accounts and linked-bank activity as sensitive projections with explicit opt-in permissions.
- Add cardholder-safe support cases and correlation information.
- Replace phone-preview and signup localStorage authority for completed capabilities.

**Verification:**

- A cardholder with multiple programs sees only their own active mappings.
- Administrative and cardholder audiences cannot cross portal boundaries.
- Provider outage preserves local help/profile shell and clearly marks stale operational data.

**Exit gate:** The cardholder experience is locally authenticated, mapping-scoped, privacy-aware, and useful even when optional mutations remain gated.

### N09 — payment onboarding, round-ups, and card-acquisition lanes

**Outcome:** Enable only those acquisition and financial-configuration paths whose external contracts are sufficiently complete.

**Prerequisite:** N05, N06, and N08.

**Core deliverable regardless of gates:**

- Maintain an observable manual provisioning lane from approved enrollment to mapped mCards resources.
- Present accurate locked-state explanations for every unavailable lane.
- Add durable command intent, operator assignment, evidence, status, reconciliation, and completion mapping.

**Conditional payment-account lane:**

- Require approved onboarding URL/callback, gateway eligibility, webhook types, state transitions, duplicates, privacy, and closure behavior.
- Implement guarded account create/update with no invented bank credential fields.
- Reconcile to Payment/Cards reads.

**Conditional round-up lane:**

- Require approved accounting positions, fees, precision, caps, failure/reversal, cancellation, idempotency, and lookup.
- Implement guarded program/cardholder configuration and reconciliation.

**Conditional send-card lane:**

- Require confirmed create/invite/update semantics, contact requirements, recipient matching, duplicate behavior, consent, idempotency/reference, and result lookup.
- Bind one command to one enrollment or approved campaign recipient.

**Conditional direct-issuance lane:**

- Require compliance, regulated verification, PII/consent/retention, duplicate matching, idempotency/reference, operation lookup, recovery, and lifecycle approval.
- Keep physical mailing as a separately approved extension and off by default.

**Verification:**

- Disabled lanes are unreachable through UI and API.
- Every enabled lane has duplicate, timeout, ambiguous-result, retry, reconciliation, and operator-recovery tests.
- No lane marks local enrollment complete solely because a request was sent.

**Exit gate:** Manual provisioning is fully operable and each optional enabled lane has its complete approved contract and recovery evidence.

### N10 — education, support readiness, prototype retirement, and GA closure

**Outcome:** Complete the product migration and prove that every committed capability is understandable, operable, recoverable, and production-ready.

**Prerequisite:** N01–N09.

**Deliverables:**

- Publish role-aware onboarding, contextual guidance, searchable help, gated-capability explanations, and support handoffs.
- Complete support consoles and runbooks for identity, access, invitations, transfers, mappings, jobs, sync, provider commands, sites/domains, applications, delivery, enrollment, and acquisition.
- Inventory every fixture, localStorage key, prototype component, legacy mCards proxy, stale environment variable, and compatibility branch.
- For each capability, prove replacement, migrate/reconcile data, switch the flag, observe, and then remove fallback code.
- Execute privacy review, accessibility audit, dependency/security scan, migration rehearsal, backup/restore exercise, and provider-degraded exercise.
- Define SLOs, alerts, ownership, escalation, rollback, cohort rollout, and stop conditions.
- Run the complete release test matrix in production-like infrastructure.
- Finalize documentation claims so core, guarded, gated, external-provider, manual, and unsupported behavior is accurate.

**Verification:**

- No critical journey depends on fixtures, prototype roles, or browser-local authoritative state.
- Restore and rollback rehearsals meet approved recovery objectives.
- All critical security, privacy, accessibility, and reliability findings are closed or explicitly accepted.
- Platform, Agency, Distributor, public prospect, cardholder, and support E2E journeys pass.

**Exit gate:** The complete Norma and cumulative program definitions of done are met, or any unavailable conditional capability is explicitly excluded without weakening the core product.

## 12. Phase-to-scope traceability

| Source scope area | Primary phases |
|---|---|
| Identity/governance/permission disclaimer | A02–A05 and every authorization test |
| Systems of record | A01, A06, L06, M01, N01–N09 |
| All architecture 00–20 | P00, common definition of done, A01–N10 |
| Distributors API | A06, L02, L04, M02, M05, M06, N06, N08, N09 |
| Cards API | L03, L06, N08 |
| Currency API | L04, M05; balance mutation remains separate |
| Payment API | L03, N08, N09 |
| Webhooks API | L05, M06, N07 |
| Admin API | L05, M03 |
| Marketer API | L05, M04 |
| Card Distribution API | No default phase; exception gate only |
| Amber source Sections 6 and 15–16 | A01–A07 |
| Lyra source Sections 7 and 15–16 | L01–L07 |
| Mensa source Sections 8 and 15–16 | M01–M06 |
| Norma source Sections 9 and 15–16 | N01–N10 |
| Provider command tiers | L01, M02–M06, N06, N09 |
| Conditional capability packs | L05, M06, N07, N09 |
| Data/privacy/reliability rules | Common definition of done and every phase |
| Explicit non-capabilities | P00 operation registry, flags, product help, N10 |

## 13. Release completion evidence

### Amber evidence

- Production-backed identity, organizations, governance, permissions, mappings, transfers, invitations, jobs, audit, and support.
- Tenant-isolation and credential-containment reports.
- Migration and recovery evidence.
- No Amber-critical prototype persistence.

### Lyra evidence

- Operation-registry report for every approved modern read.
- Contract-test coverage and safe DTO mapping.
- Sync/freshness/reconciliation and bounded-export evidence.
- Cross-role and cross-tenant operational E2E results.

### Mensa evidence

- Configuration/version/moderation consistency report.
- Entitlement and transfer behavior report.
- Admin → Marketer → Distributor distribution-chain recovery exercise.
- Command inventory showing read-back, ambiguity handling, runbook, and flag for every enabled write.

### Norma evidence

- Public application-to-provisioning journey.
- Site authoring, moderation, publishing, domain, and rollback journey.
- Consent/contact/enrollment/identity journey.
- Campaign/delivery/journey reconciliation evidence.
- Cardholder privacy and self-service evidence.
- Acquisition-lane decision and recovery evidence.
- Prototype-retirement inventory and GA release report.

## 14. Recommended goal boundaries

Use one persistent implementation goal per phase ID. Do not combine release closure with the final large feature phase; run the release-closing audit as a separate goal after its phases appear complete.

The implementation goal for a phase should:

1. name exactly one phase ID and this document;
2. require a starting audit and reuse of correct existing work;
3. require every deliverable, verification item, common definition-of-done item, and exit gate;
4. preserve unrelated worktree changes;
5. keep unresolved contract gates disabled;
6. run the full repository verification commands;
7. update progress and traceability evidence;
8. continue until no non-gated in-scope work remains.

P00 should be the first goal. It produces the detailed decision, operation, progress, flag, and traceability records consumed by all implementation goals that follow.
