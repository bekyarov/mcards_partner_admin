# Implementation Progress

## Baseline

- Branch: `feature/partner-admin-implementation`
- Base commit: `0f780c9`
- Program started: July 23, 2026
- Verification at base: 56 tests, type-check, lint, and production build passed
- Scope document: [Implementation Phases](../architecture-aligned-mcards-implementation-phases-2026-07-23.md)

## Status meanings

| Status | Meaning |
|---|---|
| In progress | Active implementation work |
| Audit required | Relevant baseline code exists but the phase exit gate is unproven |
| Not started | No phase implementation record yet |
| Externally gated | Independent work is complete and only an optional external gate remains |
| Complete | All non-gated deliverables and exit evidence pass |

## Phase ledger

| Phase | Release | Status | Dependencies | Evidence / next action |
|---|---|---|---|---|
| P00 | Control | Complete | — | Eight hash-verified contracts; 159 operations; D01–D20; 24 flags; baseline, traceability, validation, and runbooks |
| A01 | Amber | Complete | P00 | Typed startup validation, executable migrations, shared API/idempotency/outbox primitives, and liveness/readiness endpoints verified |
| A02 | Amber | Complete | A01 | Better Auth identity schema, active-identity request context, audience separation, workspace selection, and session invalidation verified |
| A03 | Amber | Complete | A02 | Durable organization/access lifecycle, generated permission matrix, database tenant matrix, assignment ceilings, and forced-RLS proof verified |
| A04 | Amber | Complete | A03 | Invitation, access-review, append-only audit, and bounded support-elevation workflows verified |
| A05 | Amber | Complete | A03–A04 | Atomic governance transfer, entitlement treatments, reconciliation, and recovery verified |
| A06 | Amber | Complete | A01–A05 | Environment-safe connections, relationship-validated mappings, recoverable jobs, manual provider work, and launch readiness verified |
| A07 | Amber | Complete | A01–A06 | Production shells, prototype containment, operations dashboards, backfill, and Amber release audit verified |
| L01 | Lyra | Complete | A07 | Seven typed API-family ports, pinned operation registry, connection resolution, safe transport, normalization, and contract fixtures verified |
| L02 | Lyra | Complete | L01 | Mapped Distributor/program/card hierarchy, source facts, cardholder/issued-card APIs, PII masking, and safe lineage verified |
| L03 | Lyra | Complete | L02 | All Cards v1 and Payment v2 reads, namespaced lineage, bounded APIs, and explicit linked-bank privacy verified |
| L04 | Lyra | Complete | L02 | All 33 approved Distributor/Currency reads, bounded mapped services/APIs, operational UI, and degraded-state handling verified |
| L05 | Lyra | Complete | L01, A05 | All 19 Admin/Marketer/Webhooks diagnostics, explicit Agency mapping, topology consoles, and secret stripping verified |
| L06 | Lyra | Complete | L03–L05 | Append-only facts, bounded sync, reconciliation, declared metrics, masked expiring exports, and transfer attribution verified |
| L07 | Lyra | Complete | L02–L06 | Production Distributor/Agency/platform experiences, 94-operation audit, legacy proxy retirement, and cumulative Lyra release gate verified |
| M01 | Mensa | Complete | L07 | Typed configuration, entitlement, moderation, publication |
| M02 | Mensa | Complete | M01 | Guarded styling, private assets, and feature-bundle reconciliation |
| M03 | Mensa | Externally gated | M01, L05 | Existing-feature administration is verified; D11 keeps distribution/assignment-mode writes disabled |
| M04 | Mensa | Externally gated | M03 | Validated local Marketer assignment-chain intent is complete; D04/D05/D11 prohibit dispatch |
| M05 | Mensa | Externally gated | L03–L04 | Platform/support profile and card-status controls are verified; D13 keeps restriction publication disabled |
| M06 | Mensa | Externally gated | M01–M05 | Webhook CRUD and cumulative Mensa audit are verified; D10/D14 keep delivery and round-up writes disabled |
| N01 | Norma | Not started | A07, M01 | Applications, review, provisioning, manual provider work |
| N02 | Norma | Complete | M01 | Norma Sites delivers the durable Agency/Distributor aggregate, full v1 registry/presets, shared-revision builder, content/governance/assets/bindings, validation, and exact-revision preview |
| N03 | Norma | In progress | N02 | Immutable compilation, direct/moderated publication, private asset delivery, history/rollback, platform claims, cache jobs, and bounded Vercel-domain reconciliation are implemented; NS09 production closure remains |
| N04 | Norma | Not started | N03 | Contacts, imports, forms, consent, suppressions |
| N05 | Norma | Not started | N04, L02 | Enrollment, verification, identity, mappings |
| N06 | Norma | Not started | N04, M01, L04 | Campaigns, audiences, offers, mCards publication |
| N07 | Norma | Not started | N04, N06 | Communication delivery and journeys |
| N08 | Norma | Not started | N05, L03–L06 | Cardholder app and guarded self-service |
| N09 | Norma | Not started | N05–N06, N08 | Manual and conditional acquisition/payment/round-up lanes |
| N10 | Norma | Not started | N01–N09 | Help, support, migration, prototype retirement, GA audit |

## Phase evidence template

For each completed phase, append:

- completion date and commit range;
- implemented files and migrations;
- enabled and disabled flags;
- tests and command results;
- tenant/security/privacy evidence;
- provider contract fixtures and observations;
- degraded/recovery exercise;
- runbooks;
- remaining external gates;
- known follow-up work that is genuinely outside the phase.

## Completed phase evidence

### P00 — implementation control and contract freeze

- Completion date: July 23, 2026.
- Pinned eight Swagger files under `docs/contracts/mcards/2026-07-23`.
- Verified the files against the eight SHA-256 fingerprints in the reviewed API reference.
- Generated a deterministic manifest for 8 contracts, 159 operations, and 124 component-schema declarations.
- Classified all 159 operations as Core, Guarded, Contract-gated, or Legacy exception with safety tier, target phase, default state, and rationale.
- Recorded baseline commit, package scripts, migrations, routes, modules, tests, and prototype authority.
- Recorded D01–D20, 24 server-side flag contracts, source/architecture traceability, and baseline degraded/ambiguity runbooks.
- Added deterministic generation and validation commands.
- Upgraded Next.js from `16.2.10` to `16.2.11` and safely overrode vulnerable transitive PostCSS, Sharp, and legacy esbuild versions; installation audit reported zero vulnerabilities.
- Validation evidence:
  - `npm run docs:contracts:generate` — passed;
  - `npm run docs:implementation:validate` — 31 phases, 20 decisions, 24 flags, 8 contracts, 159 operations;
  - `npm test` — 56 tests passed;
  - `npm run type-check` — passed;
  - `npm run lint` — passed;
  - `npm run build` — passed with Next.js `16.2.11` and the remediated dependency tree.
- External gates remain D04, D06, D08, D10–D16, and D18; their operations remain disabled and do not block core implementation.

### A01 — runtime, environment, database, and shared API foundation

- Completion date: July 23, 2026.
- Added typed runtime, migration, worker, authentication-secret, and provider-host configuration with startup-time production validation and redacted health summaries.
- Production rejects owner-like runtime roles, shared runtime/migration connections, authentication bypass, missing or weak critical secrets, and malformed provider host allowlists.
- Added canonical keyset cursor, clock/UUID, structured API error/correlation, constant-time secret comparison, idempotency retention, and outbox lease/retry/dead-letter primitives.
- Added application liveness plus database, migration-ledger, configuration, and worker-heartbeat readiness checks.
- Reserved the `identity` and `analytics` schemas. Better Auth's `users`, `accounts`, `sessions`, and `verification` tables temporarily remain in `public`; migration to `identity` is deferred to A02 so session compatibility is changed and tested as one identity slice.
- Added migrations `0013_glorious_omega_flight.sql` and `0014_heavy_kronos.sql` for health state and complete job-attempt outcomes.
- Added isolated PGlite migration integration tests that apply the full ledger to an empty database and upgrade the committed `0012` baseline through current.
- Replaced build-time Google Fonts retrieval with locally packaged Geist assets.
- Validation evidence:
  - `npm test` — 22 files and 89 tests passed, including clean-install and upgrade migrations;
  - `npm run type-check` — passed;
  - `npm run lint` — passed;
  - `npm run build` — passed with 33 static pages and all dynamic routes;
  - `npm run docs:implementation:validate` — 31 phases, 20 decisions, 24 flags, 8 contracts, 159 operations.
- No provider capability was enabled and no shared database was modified.

### A02 — Better Auth identity, session, recovery, and request context

- Completion date: July 23, 2026.
- Migrated Better Auth `users`, `accounts`, `sessions`, and `verification` tables from `public` to the canonical server-only `identity` schema while preserving representative user, account, and session data in executable upgrade tests.
- Removed `identity.users.role` and closed the legacy-role seed path; runtime authorization remains exclusively membership, permission, scope, governance, platform, and support-elevation based.
- Added normalized-email, provider-account, session, and verification indexes/uniqueness needed by authentication, account linking, recovery, revocation, and expiry paths.
- Request-context resolution now rechecks active local identity inside the authorization transaction. Disabled or archived identities fail closed even after session issuance.
- Suspended or ended memberships revoke the affected user's sessions; every later request also recomputes current membership validity and access paths.
- Explicit inaccessible workspace selections return no selection rather than falling back to another tenant. Selection cookies remain HTTP-only, same-site, secure in production, and are accepted only after current database access resolution.
- Added strict same-origin callback handling and an explicit Partner Admin versus cardholder audience policy. Until N05 creates a verified person binding, an admin session cannot enter the cardholder application.
- Added a static protected-surface matrix proving every `/api/v1` route obtains the locally validated session, both admin shells resolve a full workspace, and runtime code has no `users.role` dependency.
- Authentication/recovery UI covers login, logout, invitation-only signup, password-reset request/completion, expired or invalid reset messaging, workspace choice, and denied navigation; Better Auth never consumes an mCards UUID, token, email match, or provider role.
- Added migrations `0015_dear_stone_men.sql`, `0016_certain_blur.sql`, and `0017_smart_phil_sheldon.sql`.
- Validation evidence:
  - `npm test` — 24 files and 95 tests passed;
  - executable clean-install and populated `0012` upgrade tests passed with identity data preserved;
  - `npm run type-check` — passed;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed.
- Browser-level release smoke coverage remains cumulative A07 evidence; the security-critical route and audience matrix is automated here.

### A03 — organizations, memberships, roles, scopes, and tenant enforcement

- Completion date: July 23, 2026.
- Audited the existing Agency and Distributor create, read, update, suspend/reactivate, archive, profile, slug, membership, role, scope, validity, ownership, and revocation application services and production projections.
- Organization type is immutable, archived state is terminal, slugs are normalized and uniquely constrained, and route-level Zod validation covers currencies, IANA zones, emails, URLs, phone bounds, and brand colors.
- Added a real PostgreSQL-compatible tenant integration matrix using isolated PGlite: two Agencies, three Distributors, inherited access, selected-Distributor scope, direct access, platform access, unrelated tenant, expired membership, and disabled identity.
- Repository tests prove an authorized Agency can load its governed Distributor but cannot load another Agency's Distributor.
- Assignment integration tests deny owner-role escalation, out-of-governance selected scope, and excessive validity windows.
- Added a non-owner/no-`BYPASSRLS` runtime database role test proving forced RLS returns no membership data without request-local context.
- Added a generated authorization matrix covering every system role, permission, risk, assignment rank, support-elevation addition, scope rule, and the future cardholder boundary.
- Production organization and team pages use database-backed workspace, settings, Distributor, membership, invitation, and access-review projections. Prototype fallback is unreachable in production because A01 rejects authentication bypass.
- Validation evidence:
  - `npm test` — 25 files and 102 tests passed;
  - `npm run type-check` — passed;
  - `npm run lint` — passed;
  - `npm run docs:implementation:validate` — passed with 21 checked local links.
- No mCards resource or relationship contributes to organization identity or access.

### A04 — invitations, access reviews, audit, and support elevation

- Completion date: July 23, 2026.
- Verified single-invitation issue, normalization, existing-user binding, secure
  token hashing/materialization, resend rotation, obsolete-token rejection,
  one-time acceptance/replay, revocation, and immutable accepted role/scope.
- Verified batch preflight and submission with ready, invalid, duplicate,
  existing-member, and pending-invitation rows; partial decisions, replacement
  supersession, per-row results, delivery diagnostics, CSV-backed history, and
  idempotent submission replay are durable.
- Added bounded invitation maintenance that expires eligible invitations and
  cancels pending, processing, or dead-letter delivery work without loading or
  exposing claim-token material.
- Added durable periodic access-review cycles, immutable membership grant
  snapshots, due dates, escalation state, scoped retain/revoke/change decisions,
  automatic completion summaries, APIs, and production management projection.
  Change and revoke decisions intentionally request a follow-up through the
  normal membership command rather than silently mutating a reviewed grant.
- Hardened support elevation to accept only predefined profiles and verified
  requester/approver separation, bounded permissions and duration,
  organization-local access, expiry, self-revocation, and authorization
  reevaluation without session replacement.
- Expanded request correlation IDs to a bounded opaque string and verified
  privileged invitation, review, and elevation commands append audit evidence.
  The database rejects update and delete of audit events.
- Added migration `0018_perfect_human_torch.sql` for access-review persistence,
  RLS, and correlation-ID compatibility.
- Added the identity-access operations runbook for safe diagnostics, delivery
  recovery, overdue reviews, support revocation, and closure evidence.
- Validation evidence:
  - `npm test` — 30 files and 112 tests passed;
  - clean-install and populated-baseline migration paths passed;
  - `npm run type-check` — passed;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed with 33 static pages and all dynamic routes;
  - `npm run docs:implementation:validate` — passed with 22 checked local links.
- Identity, governance, permissions, invitation grants, access review, support
  elevation, and audit remain locally authoritative and independent of mCards.

### A05 — governance, transfers, entitlements, and effective-time access

- Completion date: July 23, 2026.
- Completed request, ordered source/target review, approve, reject, cancel,
  schedule, execute, failure, platform retry/override, completion, history, and
  reconciliation-evidence workflows.
- Target approval freezes an append-only, hash-addressed execution snapshot.
  Execution reacquires the Distributor lock and reruns current-governance,
  target-status, enabled-entitlement, and snapshot-drift checks immediately
  before the local transition.
- The source governance period ends at the exact instant the target period
  begins. The database exclusion constraint and application advisory lock
  preserve one active Agency, while stable Distributor ID and direct membership
  IDs remain unchanged. Inherited access changes on the same half-open boundary.
- Added provenance-preserving feature catalog, entitlement grants/events,
  effective entitlement/source projections, and Distributor feature selections.
  Issued grant terms and events are database-immutable.
- Implemented `retain`, `revoke`, `inherit_from_target`, and
  `requires_review` transfer treatments. Enabled features requiring review
  block approval; non-enabled review items become pending and fail provider
  writes closed until independently resolved.
- Added explicit reconciliation for entitlements, mappings, Marketer
  relationships, webhooks, provider credentials, published configuration,
  provider jobs, and launch state. Active mappings degrade and live/ready launch
  state returns to `mapping_required` for read-back and revalidation.
- Added a reusable provider-write guard. A completed transfer with unresolved
  blocking reconciliation cannot perform a provider write.
- Added read/recovery experiences for source and target Agencies, the stable
  Distributor, platform administrators, and read-only platform support.
  Recovery evidence requires a reason and external evidence reference and does
  not itself perform a provider mutation.
- Added migration `0019_colossal_mole_man.sql`, including RLS, immutable
  transfer/entitlement evidence, and controlled reconciliation updates after a
  transfer's core facts become final.
- Added the Distributor governance-transfer runbook.
- Validation evidence:
  - `npm test` — 31 files and 115 tests passed;
  - concurrency/open-transfer, exact-boundary access, stable membership,
    all entitlement treatments, mapping/launch reevaluation, blocked provider
    writes, scheduled failure/retry, duplicate execution, and blocking
    preflight scenarios pass against migrated PostgreSQL-compatible databases;
  - clean-install and populated-baseline migrations passed;
  - `npm run type-check` — passed;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed with 33 static pages and all dynamic routes;
  - `npm run docs:implementation:validate` — passed with 23 checked links.
- No provider resource or provider credential defines local governance,
  entitlement, identity, or permission.

### A06 — mCards connections, mappings, jobs, health, and launch readiness

- Completion date: July 23, 2026.
- Connection creation now validates normalized HTTPS origins against the exact
  UAT or production host allowlist before persistence. Credential fields accept
  only `env:MCARDS_*` references, and only the server adapter resolves their
  values.
- Completed draft/health/activation/disable/rotation/retirement lifecycle.
  Activation requires a configured credential and successful health check.
  Rotation increments a credential version, disables the connection, degrades
  active mappings, and blocks/suspends affected launches until explicit
  health-check, revalidation, and go-live.
- Expanded connection-scoped mappings to Distributor, Marketer,
  distributor-card, currency, currency-provider, and payment-gateway resources.
  Cardinality and primary-card invariants are enforced in the domain and
  database.
- Replaced existence-only validation with purpose-built reference probes for
  Marketer → Distributor, Distributor → card, currency → card, and gateway →
  syndicated-card ancestry. Currency-provider validation intentionally asserts
  only identity because the pinned contract exposes no stronger parent link.
- Validation now preserves a run, last attempt, last success, safe error code
  and category, operator guidance, provider correlation ID, and per-resource
  evidence. Host confusion, missing credentials, provider errors, malformed
  responses, timeouts, and relationship mismatch fail closed.
- Added durable manual provider work items for Distributor, distributor-card,
  and currency creation. Their request facts and transition graph are
  database-guarded; completion requires a provider UUID and non-secret evidence
  reference and never creates access or a mapping automatically.
- Completed outbox failure classification, immediate dead-letter for
  non-retryable work, bounded retry exhaustion, single-owner leases, duplicate
  enqueue/claim protection, expired-lease recovery, audited manual retry with
  preserved attempts, and safe diagnostics.
- Launch readiness now requires local organization/governance/owner state,
  confirmed and fresh valid mappings, an active healthy connection, required
  mapped resources, cleared transfer reconciliation, cleared entitlement
  review, and completed manual provider work. A degraded or stale mapping
  cannot go live.
- Legacy `/api/mcards/*` routes remain uniformly disabled with a generic
  no-store `404`; they expose no provider details and accept no identifier.
- Added migrations `0020_light_albert_cleary.sql` and
  `0021_slippery_lockheed.sql` for connection rotation/health, validation
  evidence, expanded mapping types, manual provider work, job recovery
  metadata, and opaque correlation IDs.
- Added the mCards connection, mapping, and job recovery runbook.
- Validation evidence:
  - `npm test` — 33 files and 121 tests passed;
  - focused tests cover environment/host confusion, missing secret,
    relationship mismatch, timeout, malformed response, provider error,
    disabled connection, authorization independence, open provider work,
    stale launch mapping, duplicate dispatch, retryable/non-retryable failure,
    dead letter, manual retry, and stuck-lease recovery;
  - clean-install and populated-baseline migrations passed;
  - `npm run type-check` — passed;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed with 36 generated static pages and all dynamic
    routes.
- No provider result, mapping, credential, or job outcome grants local
  identity, governance, entitlement, or permission.

### A07 — production shells, prototype containment, and Amber closure

- Completion date: July 23, 2026.
- Agency and Distributor administration layouts now always require an active
  server session and an explicitly selected accessible workspace. They no
  longer honor the prototype auth bypass or silently render fixture fallbacks.
- Removed prototype role-switcher behavior from the production Admin shell.
  Navigation is derived from server-loaded permission keys, and inaccessible
  explicit workspace IDs never fall back to another tenant.
- Removed fixture-derived labels from production navigation and replaced every
  direct later-phase Agency/Distributor administration route with a locked,
  phase-labelled, accessible state. Locked routes do not import or serialize
  fixture services, prototype hooks, or browser-local state.
- Added accessible missing-permission, later-phase-gated, provider-degraded,
  no-session/no-workspace, and support-elevated states. Support elevation is
  visibly marked as time-limited and re-evaluated on every request.
- Added a shared permission-filtered platform shell and production Operations
  dashboard for connection health, mapping state, launch state, jobs, access
  reviews, invitations, transfers, and recent safe audit facts.
- Added a background-job console for attempts, dead letters, audited retry, and
  expired-lease recovery. Job payloads and credential values are omitted.
- Added tenant-authorized Agency and Distributor audit-history projections with
  bounded keyset pagination and minimum safe event fields.
- Added migration `0022_amber_backfill.sql`. It idempotently creates missing
  organization profile shells, least-privileged `organization_only` membership
  scopes, and `mapping_required` Distributor launch rows. It refuses closure if
  a global identity role or unscoped membership remains and never infers a role,
  governance relationship, mapping, or provider ID.
- Added static release enforcement proving every Amber administration file is
  free from `AUTH_ENABLED`, fixture services, local/session storage,
  role-switcher hooks, and prototype components.
- The cumulative isolated-actor integration journeys cover platform setup,
  direct Agency and Distributor membership, inherited access, invitation
  acceptance, explicit workspace selection, governance transfer, mapping
  validation, and support elevation. Route/session matrices and the production
  build verify that those boundaries are present on the rendered entry points.
- Added the Amber production-operations runbook.
- Validation evidence:
  - `npm test` — 34 files and 125 tests passed;
  - clean install, populated `0012` upgrade, and explicit Amber legacy-backfill
    migrations passed;
  - credential redaction, legacy proxy containment, tenant isolation, forced
    RLS, support limits, transfer recovery, mapping failures, launch blocking,
    job recovery, audit scoping, and prototype-containment tests passed;
  - `npm run type-check` — passed;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed with 39 generated static pages and all dynamic
    routes;
  - `npm run docs:implementation:validate` — passed with 25 checked links.
- Amber is closed. Lyra can rely on stable local identity, authorization,
  governance, mappings, jobs, launch state, audit evidence, and production
  shells.

### L01 — modern mCards adapter and contract-test framework

- Completion date: July 23, 2026.
- Added separate Distributors v1, Cards v1, Currency v2, Payment v2, Webhooks
  v2, Admin v1, and Marketer v1 application ports. Card Distribution is absent
  from the supported family and default operation registries.
- Added a closed operation registry. It accepts only registered GET templates,
  rejects origins/query fragments in templates, validates the exact parameter
  set, and percent-encodes safe path values.
- Added active mapping/connection resolution with required-resource checks and
  an explicit cross-connection assertion. Provider connection and mapping
  failures are typed and fail closed.
- Added a shared transport with exact environment host enforcement,
  environment-backed credential injection, static base-path composition,
  correlation propagation, no-store/no-redirect requests, bounded timeout and
  read retries, rate-limit parsing, request evidence, and safe error
  translation.
- Added narrow baseline schemas and reusable normalization for UUIDs, dates,
  coordinates, nullable fields, statuses, bounded pagination, exact decimal
  strings, and arbitrary-size minor units.
- Added synthetic pinned-boundary fixtures for success, empty collection,
  pagination, and malformed results; tests also exercise provider errors,
  timeouts, throttling, unsafe hosts/paths, missing capabilities, and
  cross-connection mappings.
- Added the mCards read-adapter recovery runbook.
- Validation evidence:
  - focused adapter suite — 9 tests passed;
  - `npm run type-check` — passed;
  - `npm run lint` — passed without warnings.
- Every registered L01 operation has a contract test. Later phases extend the
  same registry with an operation-specific schema before product use.

### L02 — mapped Distributor, program, cardholder, and issued-card reads

- Completion date: July 23, 2026.
- Added narrow pinned-contract schemas and registered reads for mapped
  Distributor, Marketer reference, Distributor-card list/show, Distributor
  dashboard facts, and cardholder list/show.
- Added tenant-authorized query services for Distributor summary, program/card
  summary, cardholder search/detail, and issued-card detail. All browser IDs are
  validated UUIDs and children are resolved through their mapped parent.
- Every result declares `mCards` as its source, mapped-Distributor scope,
  operation/request evidence, and distinct last-attempt/last-success freshness.
  Provider errors remain typed degraded responses rather than empty activity.
- Direct Distributor access receives permitted cardholder fields. Inherited
  Agency and ordinary platform paths receive masked email/phone values; an
  active local support elevation is required for support PII.
- Added stable no-store APIs below
  `/api/v1/distributors/{distributorId}/operations` for summaries, cardholder
  search/detail, and issued-card detail.
- Database-backed isolated-actor tests cover direct and inherited access,
  masking, outsider denial before provider HTTP, safe evidence, and
  cross-program substitution.
- Validation evidence:
  - `npm test` — 37 files and 141 tests passed;
  - `npm run type-check` and `npm run lint` — passed;
  - production build — passed with all four new dynamic APIs and 39 static
  pages;
  - implementation documentation validation — passed with 26 links.
- The L07 operation audit subsequently registered the remaining approved L02
  dashboard, cardholder-statistic, program-statistic, feature/catalog, and
  library-overview reads. They are exposed through the mapped
  `/operations/provider-insights` diagnostic as source-labelled facts and are
  intentionally not substituted for declared local metric contracts.

### L03 — Cards, Payment, account hierarchy, and linked-bank reads

- Completion date: July 23, 2026.
- Registered and contract-validated all ten Cards v1 and four Payment v2 GET
  operations. Each is used by a mapped product or diagnostic projection.
- Added migration `0023_kind_cable.sql` and durable connection-scoped provider
  resource links. Cards programs, issued cards, accounts and transactions,
  linked-bank transactions, Payment gateways, and Payment accounts use
  non-interchangeable namespaces with parent lineage and observation times.
- Added program/issued-card overview, issued-card financials, transaction
  detail, payment-account detail, Payment discovery, and linked-bank query
  services plus stable no-store APIs.
- Every browser-supplied issued-card, account, transaction, and gateway ID is
  validated through the active mapped program and provider parent path.
  Cross-program and cross-namespace substitution fail closed.
- Added bounded pagination, source/freshness/coverage explanations, exact
  decimal-string monetary projections, and safe provider request evidence.
- Added critical `distributor.linked_bank.read`. Owners may receive it, while
  broad Agency/Distributor admin, operator, and analyst roles do not receive it
  by default.
- Added the Cards and Payment read-operations runbook.
- Validation evidence:
  - `npm test` — 39 files and 146 tests passed;
  - clean, populated-upgrade, static-manifest, namespace, ancestry,
    cross-program, and linked-bank permission checks passed;
  - `npm run type-check` and `npm run lint` — passed;
  - production build — passed with all L03 dynamic APIs and 39 static pages;
  - implementation documentation validation — passed with 26 links before the
    L03 runbook was added.

### L04 — transactions, merchant references, campaigns, currency, and round-ups

- Completion date: July 23, 2026.
- Registered and contract-validated all 23 L04 Distributor GET operations and
  all ten Currency v2 GET operations. Contract coverage tests compare the
  runtime registry directly with the pinned 159-operation classification.
- Added mapped query services and stable APIs for transactions/detail,
  source-labelled transaction summaries, locations, terminals, merchant
  categories, campaign/detail/items/restrictions, currencies/providers,
  associations, balances, restrictions, currency transactions, and round-up
  settings/configurations/events.
- Transaction and location reads are filtered independently by each mapped
  program. Selected location, campaign, currency, card, configuration, and
  transaction children require proof through the mapped parent path.
- Added maximum 100-record pages and 93-day activity windows. Every result
  declares bounded/incomplete coverage where the provider offers no
  program-wide incremental stream.
- Monetary outputs preserve explicit decimal strings; round-up `_cents` fields
  remain minor units. Unknown currency and malformed numeric data fail schema
  validation rather than receiving invented values.
- Replaced Distributor cardholder, card/account, activity, campaign, and
  currency/round-up locked pages with permission-aware production consoles.
  Empty and provider-degraded states are visibly distinct and no fixture or
  browser-local authority is used. Later write capabilities remain locked.
- Added the activity, Currency, and round-up read runbook.
- Validation evidence:
  - `npm test` — 41 files and 151 tests passed;
  - contract registry, bounded-window, schema, mapped-parent, cross-program,
    tenant, and production-surface checks passed;
  - `npm run type-check` and `npm run lint` — passed;
  - production build — passed with five new L04 APIs and 39 static pages.

### L05 — Admin, Marketer, and Webhooks diagnostics

- Completion date: July 23, 2026.
- Registered and contract-audited all seven Admin, nine Marketer, and three
  Webhooks GET operations assigned to L05.
- Added migration `0024_nappy_texas_twister.sql` and explicit versioned,
  connection-scoped Agency ↔ Marketer mappings. Creation requires local
  platform integration-management permission, a local Agency, an active
  connection, independent association confirmation, and review evidence.
  Retirement preserves history and audit evidence.
- Added locally authorized Agency distribution-chain diagnostics. Provider
  Marketer, Distributor, card, feature, syndication, and assignment data is
  reduced to the Agency's current governed Distributors and their active
  connection-matched mappings; provider credentials never expand access.
- Added platform Admin feature/reference topology and Webhooks list/show/event
  discovery. Webhook authentication usernames and secret fields are stripped
  by the response schema. The UI explicitly reports desired state only and
  `signedDeliveryVerified=false`.
- Added stable no-store APIs, the Agency Provider page, the platform topology
  and reviewed mapping console, and degraded/mismatch states that never mutate
  provider resources or masquerade as empty topology.
- Added the provider distribution/Webhooks recovery runbook.
- Verification covers exact 19-operation equality, secret stripping, mapping
  requirement, platform-versus-Agency permission boundaries, locally governed
  chain filtering, outsider denial before HTTP, cross-chain mismatch,
  executable migrations, type-check, lint, and production build.

### L06 — normalized facts, bounded synchronization, reconciliation, metrics, and exports

- Completion date: July 23, 2026.
- Added migrations `0025_careful_rogue.sql` and
  `0026_flashy_arachne.sql` for connection- and tenant-scoped sync scopes,
  cursors/watermarks, immutable completed runs, append-only provider facts,
  replaceable current projections, reconciliation findings, metric contracts
  and refreshes, and asynchronous operational exports.
- Cards transactions synchronize per mapped issued card with
  `updated_since`, a one-hour overlap, a maximum 31-day window, 100-row pages,
  and a configurable page-count ceiling. Failed runs do not advance the
  watermark; partial pagination remains visibly incomplete.
- Deduplication includes connection, operation, provider namespace/resource,
  event, and provider version. Replay is a no-op; corrections, status changes,
  reversals, and late observations append facts. Older versions cannot replace
  a newer current projection.
- Every fact preserves immutable Distributor, occurrence-time Agency and
  governance attribution, connection, provider identity/version, and occurrence
  time. Safe payload projection removes PII/secret-shaped fields, and the
  database rejects fact update/delete.
- Reconciliation records missing, extra, divergent, and malformed outcomes.
  Transaction count and amount contracts declare occurrence field, local IANA
  time-zone policy, exact currency grouping, dimensions, late-event policy,
  freshness target, and bounded completeness.
- Added permission-checked asynchronous Distributor and Agency CSV exports.
  Agency scope is revalidated against current local governance; outputs cap at
  10,000 rows, mask provider event IDs, omit raw payload/PII, report
  truncation/coverage, carry a SHA-256, expire within 24 hours, and are audited.
- Added sync/export outbox handlers, maintenance expiry, stable analytics,
  export, scheduling, and platform diagnostic APIs, and the sync/reconciliation
  runbook.
- Verification covers replay without duplicates, correction/current behavior,
  negative/exact amounts, pre/post-transfer attribution, all reconciliation
  kinds, tenant-denied export access, masking, truncation, expiry, bounded
  `updated_since` requests, executable migrations, type-check, lint, and
  production build.

### L07 — operational consoles, Agency portfolio, and Lyra closure

- Completion date: July 23, 2026.
- Replaced remaining Distributor analytics and Agency transaction/analytics
  locked pages with production projections. Previously completed cardholder,
  Cards/Payment, transaction, merchant, campaign, currency, balance,
  restriction, and round-up consoles are now visible in permission-filtered
  operational navigation.
- Added Distributor declared-metric, sync-lag, reconciliation, and bounded
  export experiences. Stale, partial, failed, unmapped, and empty states remain
  distinct.
- Added an Agency portfolio using current local projections and immutable
  occurrence-time Agency attribution. Current access follows active governance;
  source-retained and target-full-history behavior follows the explicit
  transfer history policy without rewriting old facts.
- Added platform feature/Webhook topology, reviewed Agency mapping,
  connection-health, synchronization, lag, run coverage, reconciliation, and
  job diagnostics.
- Expanded L02 to register all 28 approved Distributor hierarchy/statistic GETs
  and added a mapped provider-insights diagnostic. Provider-computed statistics
  remain source facts, not undeclared KPIs.
- The executable operation audit proves every one of the 94 GET operations
  approved for L02–L05 is registered and assigned to a product or diagnostic
  surface with a rationale.
- Removed the five legacy `/api/mcards/*` proxies and their shared handler after
  replacement APIs, migrations, tenant tests, and proxy-absence evidence
  passed. Generic provider proxying remains prohibited.
- Added production-surface containment tests and the Lyra production operations
  runbook.
- Cumulative release verification includes the full test suite, clean and
  populated-upgrade migrations, type-check, warning-free lint, production
  build, implementation-document validation, route/prototype containment,
  operation equality, PII/secret boundaries, transfer visibility, replay,
  degraded states, pagination, export, and recovery evidence.
- Final cumulative command evidence:
  - `npm test` — 46 files and 164 tests passed;
  - `npm run type-check` — passed;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed with 36 static pages and all Amber/Lyra dynamic
    APIs;
  - `npm run docs:implementation:validate` — 31 phases, 20 decisions, 24
    flags, 8 contracts, 159 operations, and 38 local links;
  - `git diff --check` — passed.
- D04, D06, D08, D10–D16, and D18 remain external contract gates. Their
  capabilities remain disabled and do not weaken or block Amber/Lyra reads.

### M01 — typed configuration, entitlement resolution, moderation, and publication

- Completion date: July 28, 2026.
- Added a closed, schema-versioned registry for brand, card product, app
  composition, benefit program, currency display, and operational settings.
  Root-specific strict validation rejects unknown fields and unsafe URLs,
  colors, assets, module order, currency precision, locale, time-zone, email,
  and statement-descriptor data.
- Added migration `0027_mensa-configuration-foundation.sql` for one durable root
  and optimistic mutable draft per Distributor/kind, immutable submitted
  versions with content hashes and provenance, inherited append-only
  moderation policies, immutable submissions and status events, append-only
  publications, and a replaceable current published projection.
- Database triggers prevent mutation of version content, publication history,
  policy history, root identity, and moderation events. Forced-RLS policies
  scope every new table through the locally authorized Distributor context.
- Extended entitlement grants with immutable allow/deny effect and priority.
  Effective projection uses deterministic highest-priority precedence, deny on
  ties, strictest numeric limits, allowed-value intersection, validity
  boundaries, contributing-source provenance, and rebuildable constraints.
  Distributors cannot self-grant entitlements.
- Implemented draft save/preview, moderation-policy revision, immutable submit,
  superseding resubmission, compare, approve/reject, entitlement grant,
  publication, audience projection, and rollback-by-republication services and
  stable no-store APIs. Same-content saves, submissions, repeated decisions,
  and current-version publication replay safely.
- Added a production Distributor configuration lifecycle editor and Agency
  moderation console. The editor exposes schema/revision/publication and
  entitlement state; the moderation console compares current published and
  submitted immutable documents with reasoned decisions.
- Every local publication records provider state as `not_requested`. M02–M06
  provider publication remains separated behind the registered per-command
  flags, adapter, preflight, read-back, and recovery requirements.
- Added the configuration, moderation, and publication recovery runbook.
- Validation evidence:
  - `npm test` — 48 files and 171 tests passed;
  - clean-install and populated-baseline migration paths passed;
  - optimistic conflict, replay, immutable content, policy inheritance,
    resubmission, decision, unentitled denial, deny/limit precedence,
    publication, audience ordering, rollback, transfer treatments, and
    protected-surface tests passed;
  - `npm run type-check` — passed after the production build;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed with 36 static pages and all M01 dynamic APIs;
  - `npm run docs:implementation:validate` — 31 phases, 20 decisions, 24
    flags, 8 contracts, 159 operations, and 39 local links;
  - `git diff --check` — passed.

### M02 — Distributor styling, private assets, and feature-bundle control

- Completion date: July 29, 2026.
- Added exact, typed Distributors write registrations for card styling, mCash
  icon and splash uploads, bulk feature add, bundle toggle, atomic order, and
  remove. The server adapter validates exact method/path/body/status, dispatches
  once, and never retries a provider mutation after transport ambiguity.
- Added migrations `0028_mensa-provider-command-control.sql` and
  `0029_mensa-feature-bundle-control.sql` for private asset metadata,
  immutable one-attempt command intent/evidence, explicit connection-scoped
  local/provider feature links, and replaceable mapped-card bundle
  projections. Forced RLS, immutable identities, no-delete history, safe
  response hashes, and reconciliation state are database-enforced.
- Styling derives the mCash title and gradient patch only from approved
  published card/currency configuration. It rechecks effective entitlements,
  current governance-write safety, active mapping, and provider state before
  dispatch, then records authoritative styling read-back.
- App-feature commands accept only local feature keys. The server resolves
  platform-approved provider/catalog and card-specific bundle identities,
  requires the published moderated `app_composition`, rechecks each
  entitlement, rejects unmanaged/duplicate order, and reconciles add,
  assigned/bundled state, order, and removal. Already-applied effects become
  durable zero-dispatch reconciled commands.
- Added strict image decode/type/hash/size validation (5 MB icon, 15 MB splash,
  exact 1500×3248 splash), private Supabase bucket verification, staged object
  integrity, fail-closed external scanning with evidence, and recovery for a
  pending scan. Only a clean asset referenced by the approved published
  configuration can reach one-attempt multipart publication.
- Provider upload/read-back divergence leaves the asset locally failed with no
  published URL. Authorized platform operators can record evidence-backed
  manual reconciliation; matched assets require the verified HTTPS provider
  URL and every decision is audited.
- Replaced gated Card, App, and App Marketplace pages with production
  configuration lifecycle, asset, styling, feature availability, desired-state
  reconciliation, and mapped Cards-read surfaces. No localStorage or fixture
  authority is used.
- Added same-origin, session-authenticated, no-store APIs for styling, feature
  catalog/commands, private asset stage/scan/publish, command history,
  platform feature links, and manual reconciliation. Both command flags remain
  missing/off by default and fail closed.
- Added the Distributor styling, feature-bundle, and asset recovery runbook.
- Verification covers exact request method/path/body/correlation, no write
  retry after timeout, feature-flag fail-closed behavior, unsupported and
  unentitled denial before provider I/O, styling replay, matched/divergent
  read-back, add/no-op/order/toggle/remove, private clean/rejected/invalid
  assets, no published local state on upload divergence, and evidence-backed
  operator recovery.
- Final cumulative command evidence:
  - `npm test` — 51 files and 185 tests passed;
  - clean-install and populated-baseline migration paths passed through
    migration `0029`;
  - `npm run type-check` — passed;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed with 36 static pages and all M02 dynamic APIs;
  - `npm run docs:implementation:validate` — 31 phases, 20 decisions, 24
    flags, 8 contracts, 159 operations, and 40 local links;
  - `git diff --check` — passed.

### M03 — Admin feature lifecycle, assets, distribution, and syndication

- Independent completion date: July 29, 2026. Formal status is externally
  gated because D11 has not supplied the distribution and assignment-mode
  vocabularies or selected-card behavior required to enable those mutations.
- Added migration `0030_mensa-admin-feature-control.sql` for optimistic
  platform feature drafts, immutable approved versions, private feature assets,
  authoritative projections, replaceable publication pointers, and generalized
  platform-owned provider command intent. Forced RLS, immutable identity and
  history triggers, one-dispatch constraints, authority shape, and safe
  reconciliation state are database-enforced.
- Added a strict versioned desired-state schema for existing linked provider
  features. Only unambiguous scalar feature fields are patchable. Distribution
  and assignment-mode values may be retained as local intent but have no
  dispatcher while D11 is unresolved.
- Registered exact Admin write adapters for feature patch, display icon,
  secondary icon, campaign image, banner create/remove, distribution update,
  and existing-syndication update/remove. Runtime services expose only the
  approved Guarded paths; feature create, syndication create, distribution
  update, and assignment-mode update remain unreachable.
- Feature patch, asset publication/banner removal, and syndication
  status/removal commands require platform permission, an active reviewed
  local/provider feature link, an immutable approved version, the server flag,
  exact idempotency binding, provider preflight, bounded downstream impact, one
  dispatch maximum, authoritative read-back, durable reconciliation, and audit.
  Already-applied effects become durable zero-dispatch reconciled commands.
- Added bounded impact inspection across Admin syndications, Marketer
  assignments, selected Distributor cards, and feature bundles, with explicit
  truncation limits and no claim of complete coverage when bounds are reached.
- Added private 5 MB PNG/JPEG/WebP/single-frame-GIF staging, decoding, hashing,
  scanning, approval pinning, integrity recheck, multipart publication, banner
  provider-identity capture, and read-back. Divergence leaves no locally
  published URL.
- Added evidence-backed manual reconciliation for feature, asset, banner, and
  syndication commands. Matched feature recovery advances the exact approved
  publication pointer; matched assets require their verified HTTPS URL and
  banners require the provider UUID. Completed reconciliation cannot be
  replaced with a conflicting outcome.
- Added same-origin, session-authenticated, no-store platform APIs and the
  production Admin feature console for linking existing features, draft/approve,
  scalar publication, private assets, banner removal, syndication actions,
  downstream impact, locked contract gates, command history, and manual
  recovery. No browser storage or provider UUID supplied as standalone
  authority is used.
- Added the Admin feature, asset, distribution, and syndication operations
  runbook. The stop condition is removal of
  `mcards.commands.admin_feature_update`; reads, drafts, approvals, and history
  remain available.
- Verification covers platform ownership without synthetic Distributor
  authority, outsider denial before provider I/O, cross-feature identity
  substitution, exact request body and path, replay, zero-dispatch no-op,
  private clean asset publication, approved banner deletion, D11 fail-closed
  behavior, timeout ambiguity, authoritative read-back, and evidence-backed
  recovery without a second dispatch.
- Final cumulative command evidence:
  - `npm test` — 52 files and 192 tests passed;
  - clean-install and populated-baseline migration paths passed through
    migration `0030`;
  - `npm run type-check` — passed after the production build;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed with 36 static pages and all M03 dynamic APIs;
  - `npm run docs:implementation:validate` — 31 phases, 20 decisions, 24
    flags, 8 contracts, 159 operations, and 42 local links;
  - `git diff --check` — passed.
- Remaining external gates:
  - D11 keeps Admin distribution and syndication assignment-mode mutations
    disabled while local intent and diagnostics remain available;
  - Admin feature create remains Tier C behind D06 plus uniqueness,
    duplicate, lifecycle, and reconciliation evidence;
  - syndication create remains Tier C until duplicate, lifecycle,
    partial-failure, and reconciliation behavior is approved.

### M04 — Marketer assignment chain and end-to-end recovery

- Independent completion date: July 29, 2026. Formal status is externally
  gated because D04, D05, and D11 do not authorize a provider dispatcher.
- Added migration `0031_mensa-marketer-assignment-intents.sql` for immutable,
  connection- and Distributor-scoped gated desired state, content hashes,
  reviewed Agency/Marketer authority, safe preflight, request/review history,
  forced RLS, immutable authority, and no-delete history.
- Registered exact Marketer assignment create/update/remove and syndication
  settings operations so method/path/request/response contracts are typed and
  auditable. Registration does not expose a dispatcher.
- Local assignment intent validates the active reviewed Agency/Marketer
  mapping, active Distributor mapping, exact provider Distributor,
  syndication-owned Marketer, existing assignment ownership, every selected
  mapped card, bounded downstream coverage, and transfer-write safety.
- Agency actors may request or moderate; only Platform Integrations may review.
  Local approval retains `providerDispatchAvailable: false` and the explicit
  D04/D05/D11 gate.
- Added Agency and platform consoles/APIs for diagnostics, immutable intent,
  history, and review, plus the Marketer assignment-chain runbook.
- Verification proves unrelated Distributor/card/assignment substitution
  fails, content replay is stable, transfer ambiguity is recorded, platform
  review cannot dispatch, and every provider call in the M04 flow is GET.

### M05 — cardholder profile, card status, and currency restrictions

- Independent completion date: July 29, 2026. Profile/card-status controls are
  operable; formal status remains externally gated only by D13 restriction
  precedence and publication.
- Added migration `0032_mensa-cardholder-and-restriction-controls.sql` and
  extended immutable command authority for cardholder profile/status commands.
- Added `platform.cardholders.manage`, granted to Platform Admin and to
  Platform Support only through an active approved Distributor-scoped
  `user_support` elevation. Direct Agency/Distributor roles and cardholder
  self-service cannot execute M05 commands.
- Registered the exact contracted profile PATCH and card enable/disable PUT
  operations. Profile patches reject phone changes and partial postal-address
  blocks. Card status requires current-state preflight, explicit confirmation,
  and an operational reason.
- Both paths verify the authoritative cardholder UUID and every nested card
  against mapped Distributor cards, bind immutable idempotency, dispatch at
  most once, never blindly retry, read back the cardholder, and preserve
  ambiguous/divergent state for manual reconciliation.
- Profile command/audit metadata persists only changed field names and one-way
  before/requested/observed fingerprints. Raw names, email, address, phone, and
  provider response PII are not retained.
- Added strict D13 currency-restriction desired state using mapped currencies
  and contracted rule shapes. `precedenceState` remains `unresolved`; no
  Currency mutation is registered or dispatchable after local review.
- Added protected APIs and production platform/support controls, gated
  restriction/round-up history, locked-state guidance, and the cardholder and
  restriction recovery runbook.
- Verification covers direct-role denial before provider I/O, cross-card
  substitution, PII non-persistence, exact one-attempt replay, card read-back,
  restriction mapping, and no D12/D13 dispatch path.

### M06 — webhook desired state, round-up controls, and Mensa closure

- Independent completion date: July 29, 2026. Formal Mensa status remains
  externally gated by D10 signed delivery and D14 round-up accounting; both
  optional mutation families are absent rather than partially enabled.
- Added migration `0033_mensa-webhooks-roundups-and-closure.sql` for mutable
  webhook reconciliation roots, immutable secret-reference-only desired-state
  versions, webhook-owned one-attempt commands, forced platform RLS, immutable
  identity/version triggers, optimistic revisions, and no-delete history.
- Registered exact Webhooks v2 create/update/delete operations. Commands
  validate an active connection, pinned and runtime-supported event type,
  public HTTPS callback, separate Basic Auth/HMAC references, platform
  permission, immutable idempotency, and current update/delete revision.
- Secret values resolve only immediately before dispatch through a server-side
  resolver. Desired state, command metadata, provider projections, audit, and
  APIs retain references only. Provider-returned secret fields are stripped.
- Create/update read back the exact provider webhook; delete requires the exact
  UUID to become authoritatively absent. Each mutation dispatches once, never
  retries blindly, and leaves manual-required/divergent/ambiguous state when
  read-back cannot prove the result.
- Manual reconciliation advances the webhook root without a provider request;
  an ambiguous create cannot be marked matched without the verified provider
  UUID.
- No inbound webhook delivery route exists. D10 remains explicit in the
  platform console and runbook.
- Added mapped program/card round-up desired state with
  `accountingPolicyState: unresolved`. No round-up mutation is registered or
  dispatchable under D14.
- Added a cumulative Mensa command inventory that equals every locally
  registered provider write and records phase, flag, read-back, ambiguity
  recovery, dispatcher state, and real runbook. The audit proves Currency
  restriction, round-up, and webhook-delivery writes remain unreachable.
- Added platform webhook CRUD/reconciliation UI, Distributor gated-program
  intent/history UI, M06 APIs, and the webhook/round-up/Mensa closure runbook.
- Final cumulative command evidence:
  - `npm test` — 54 files and 201 tests passed;
  - clean-install and populated-baseline migration paths passed through
    migration `0033`;
  - focused M04–M06 command/migration audit — 5 files and 17 tests passed;
  - `npm run type-check` — passed;
  - `npm run lint` — passed without warnings;
  - `npm run build` — passed with 38 static pages and all M01–M06 dynamic APIs;
  - every registered Mensa write has a flag, read-back, ambiguity recovery,
    dispatcher disposition, and runbook;
  - D04/D05/D10/D11/D13/D14 remain explicit external gates and no hidden route
    bypasses them.

### Norma focused sites slice — NS00–NS09 implementation evidence

- Active scope: [Norma Sites Builder and Compiled Public Sites](../norma-sites-builder-and-compiled-public-sites-2026-07-29.md).
- Added migrations `0034_norma-sites-foundation.sql` and
  `0035_norma-preview-snapshots.sql` for stable site identity, one mutable
  draft, immutable published versions, exact preview snapshots, content and
  governed-package references, moderation, route claims, custom domains,
  forced RLS, append-only history, and public-only resolution policies.
- Added versioned Agency and Distributor capability profiles and presets,
  twenty closed section contracts, semantic theme/navigation/SEO/footer
  schemas, reference extraction, publication readiness validation, and
  deterministic compiled bundle hashing.
- Agency and Distributor builders now use the durable API draft and optimistic
  revision rather than local storage. Implemented page/section ordering,
  bounded variants and appearance, semantic theme, navigation/footer, SEO and
  social metadata, autosave/conflict recovery, readiness validation, direct
  Agency publication, and Distributor review submission.
- Added immutable content-library versions with usage inspection and explicit
  pinned adoption, Agency governed-package drafts/versions with Distributor
  inheritance/lock/override enforcement, and tenant-scoped public binding
  selection for available published program projections.
- Added private signed asset upload, checksum/signature/decoder validation,
  malware scanning, metadata stripping, immutable WebP derivatives, published
  reference-gated delivery, exact-preview delivery, and protected deletion.
- Publication inserts an immutable bundle and advances the public pointer
  atomically. Exact idempotency replay, history, unsupported-renderer
  fail-closed behavior, and rollback-by-republication are verified.
- Distributor moderation stores an immutable submission snapshot. Agency
  approval revalidates and publishes that snapshot even after later draft
  edits; the later draft remains `changes_pending`.
- Platform routes use globally reserved `/networks/{slug}` claims. Published
  renames require confirmation, preserve the old claim as an alias, and retain
  released tombstones through cooldown.
- The former fixture-backed Distributor home and signup routes now load only
  active compiled bundles. The renderer covers every registered section,
  compiled metadata, navigation, legal footer, generic missing-page state,
  and no draft fallback.
- Custom domains use an exact-host Vercel adapter, provider-returned DNS
  instructions, verification/TLS gates, primary selection, isolation in
  `proxy.ts`, removal before routing release, platform-host rejection, and
  bounded outbox reconciliation with durable failure states.
- Exact private prior-version preview, side-by-side moderation review,
  moderation notification outbox events, sitemap/robots/FAQ structured data,
  Open Graph images, public cache invalidation, suspension/restoration, and the
  production recovery runbook are implemented.
- Current focused evidence:
  - `npm run type-check` passed;
  - focused ESLint passed without warnings;
  - `npm run build` passed with the compiled platform routes and guarded
    `/site-runtime/host/[hostname]/[[...sitePath]]` custom-host target;
  - site domain/lifecycle suites passed: 2 files and 23 tests;
  - repository suite passed after the explicit public-projection boundary was
    added to the protected-surface matrix: 57 files and 233 tests;
  - exact-snapshot moderation, route alias, public RLS resolution, exact
    preview, rollback, and custom-domain tests pass in PGlite.
- Remaining production-closure work is limited to NS09 browser visual,
  accessibility, and deployment-environment exercises plus executing the
  fail-closed rollout/canary configuration. No supported compiled-site route reads a draft, fixture,
  browser storage, or unverified hostname.

## FS01 — Feature syndication and App Marketplace

Status: Implemented, production rollout gated.

- Added migrations `0042`–`0047` for the purpose-specific catalog, Agency
  policy versions, provider desired projections, operation-specific gates, and
  durable all-card reconciliation.
- Replaced the prototype two-state marketplace with Agency-controlled
  entitlement ceilings and Distributor hidden/available/pre-installed intent.
- Added server-validated revocation impact confirmation, immutable history,
  transfer treatment, and the critical `partner.features.manage` permission.
- Completed paginated Admin/Marketer observations and independently flagged
  distribution, syndication, assignment, and settings commands with one-attempt
  read-back reconciliation.
- Added removal-only outbox compensation: local deny, complete mapped-card
  cleanup, then a Platform-reviewed Marketer removal. Shared Admin syndication
  remains retained unless separate Platform policy authorizes cleanup.
- Added coverage for multi-card replay, partial failure, ambiguity, projection
  ordering, stale removals, route boundaries, and accessible controls.
- Production flags remain off pending provider-mode/duplicate-contract approval
  and a selected UAT cohort.
