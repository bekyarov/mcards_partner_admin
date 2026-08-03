# Implementation Traceability

## Product scope mapping

| Source requirement | Implementation phases |
|---|---|
| Scope decision and cumulative releases | P00; A01–N10 |
| Permanent identity, governance, and permission disclaimer | A02–A05; common authorization gates in every provider phase |
| Systems of record | A01, A06, L06, M01–M06, N01–N09 |
| Architecture-to-scope coverage | P00 and architecture mapping below |
| Distributors API utilization | A06, L02, L04, M02, M05–M06, N06, N08–N09 |
| Cards API utilization | L03, L06, N08 |
| Currency API utilization | L04, M05; financial mutations remain gated |
| Payment API utilization | L03, N08–N09 |
| Webhooks API utilization | L05, M06, N07 |
| Admin API utilization | L05, M03 |
| Marketer API utilization | L05, M04 |
| Card Distribution treatment | D19 and separate exception only |
| Amber product scope and exit gate | A01–A07 |
| Lyra product scope and exit gate | L01–L07 |
| Mensa product scope and exit gate | M01–M06 |
| Norma product scope and exit gate | N01–N10 |
| Experience and navigation map | A07, L07, M02–M06, N01–N10 |
| Provider command safety tiers | Generated operation registry; M02–M06, N06, N09 |
| Signed realtime events pack | D10; L05, M06, N07 |
| Payment onboarding pack | D16; N09 |
| Direct issuance/fulfillment pack | D18; N09 |
| Balance mutation/conversion pack | D18; separate post-Mensa release |
| Round-up configuration/accounting pack | D14; M06, N09 |
| Legacy billing/distribution pack | D19; separate exception |
| Explicit non-capabilities | Decisions, flags, contextual help, N10 |
| Data, privacy, reliability, and transfer rules | Common definition of done; A05, L01–L07, M01–M06, N01–N10 |
| Delivery order and cumulative definitions of done | Progress ledger and release-closing phases A07, L07, M06, N10 |
| Approval decisions | D01–D20 |

## Architecture mapping

| Architecture document | Primary implementation phases |
|---|---|
| 00 System context and overview | P00, A01, A06, release closures |
| 01 Principles and module boundaries | A01, L01, every new domain module |
| 02 Organizations, tenancy, governance, transfers | A03, A05 |
| 03 Identity, authentication, authorization | A02–A04, N05, N08 |
| 04 Data architecture, persistence, ownership | A01 and every persistence phase |
| 05 API, application services, contracts | A01, L01 and every local API phase |
| 06 Applications, onboarding, provisioning | N01 |
| 07 Program configuration, entitlements, moderation | A05, M01–M06 |
| 08 Site builder, publishing, domains | N02–N03 |
| 09 Cardholders, enrollment, cards, app | L02–L03, N04–N05, N08–N09 |
| 10 Engagement, campaigns, journeys, delivery | N04, N06–N07 |
| 11 Ledger, currency, transactions, analytics | L04, L06–L07, M05–M06 |
| 12 Governance, audit, support operations | A04–A07, all command phases, N10 |
| 13 Integrations, webhooks, synchronization, jobs | A06, L01, L05–L06, M06, N07 |
| 14 Frontend, routing, state, design system | A07, L07, M02–M06, N01–N10 |
| 15 Security, privacy, abuse prevention | Every phase |
| 16 Observability, reliability, disaster recovery | A01, A06, L06, every command phase, N10 |
| 17 Testing, quality, release gates | Common definition of done and every phase |
| 18 Deployment environments and CI/CD | P00, A01, A06, release closures |
| 19 Education, help, product guidance | Every product phase; N10 closure |
| 20 Migration, rollout, prototype retirement | Every vertical slice; A07, L07, M06, N10 |

## Evidence expansion

As phases complete, add code and test evidence using:

| Requirement / phase | Code and migrations | Tests | Flags and runbooks | Result |
|---|---|---|---|---|
| P00 | `docs/contracts/mcards/2026-07-23`, `scripts/generate-mcards-contract-registry.mjs`, `scripts/validate-implementation-specs.mjs`, implementation control records | Contract generation and implementation-spec validation; 56 baseline tests | 159-operation registry, 24 flags, degraded and ambiguous-command runbooks | Complete |
| A01 | `platform/config`, `platform/api`, `platform/runtime`, `platform/health`, `platform/idempotency`, `platform/jobs`, `lib/api/handler.ts`, `instrumentation.ts`, migrations `0013`–`0014` | Environment, API envelope, cursor, idempotency, outbox, readiness, static manifest, and executable clean/upgrade migration suites; 89 tests cumulative | Provider host allowlists fail closed; no provider flag enabled; degraded worker/database state exposed safely | Complete |
| A02 | `lib/auth*`, `lib/db/schema/auth.ts`, `modules/identity-access/application/request-context.ts`, workspace and audience policies, migrations `0015`–`0017` | Populated identity-schema upgrade, protected-surface matrix, callback/workspace/audience boundaries; 95 tests cumulative | No mCards identity bridge; cardholder audience remains denied until verified N05 binding | Complete |
| A03 | Organization and identity-access application/repository modules, `permission-matrix.md`, authorization generator, PGlite test harness | Database-backed multi-Agency tenant matrix, repository isolation, assignment ceilings, runtime role/forced-RLS proof; 102 tests cumulative | Local permission matrix is authoritative; D03 default is implemented | Complete |
| A04 | Invitation services and routes, durable access reviews, support elevation, append-only audit, invitation maintenance, migration `0018` | Token rotation/acceptance/replay, mixed batches and supersession, maintenance, access-review completion, audit immutability, support separation/tenant/expiry/revocation; 112 tests cumulative | `identity-access-operations.md`; diagnostics exclude token material; local grants remain authoritative | Complete |
| A05 | Governance transfer/reconciliation services, program-config entitlement foundations, provider-write guard, migration `0019`, Agency/Distributor/platform history and recovery UI | Atomic effective-time transfer, stable direct access, entitlement treatments, mapping/launch reevaluation, preflight blocking, failed-job retry, duplicate execution; 115 tests cumulative | `distributor-governance-transfer.md`; unresolved reconciliation fails provider writes closed | Complete |
| A06 | mCards connection lifecycle, relationship-safe mapping probes, validation evidence, manual provider work, launch readiness, platform job operations, migrations `0020`–`0021` | Host/environment/secret/error/mismatch probes, authorization independence, readiness blockers, duplicate lease/dispatch, retry classification, dead letter, manual retry, stuck recovery; 121 tests cumulative | `mcards-connections-mappings-and-jobs.md`; exact host allowlists and disabled legacy proxies fail closed | Complete |
| A07 | Production platform/Agency/Distributor shells, permission navigation, locked later-phase routes, operations/job/audit consoles, migration `0022` | Protected-surface and prototype-authority scan, audit scope, operational summaries, credential redaction, legacy backfill, cumulative isolated-actor journeys; 125 tests | `amber-production-operations.md`; later-phase routes fail closed without fixtures or browser storage | Complete |
| L01 | Seven API-family ports, static operation/capability registry, connection-scoped resolver, safe HTTP transport, normalization | Contract fixtures plus typed error, retry, host/path, capability, connection, and precision tests | `mcards-read-adapters.md`; Card Distribution excluded from the default registry | Complete |
| L02 | Mapped Distributor/Marketer/program/cardholder/issued-card query services and stable APIs | Schema, lineage, PII projection, database actor-isolation, child substitution, full suite/build | `mcards-read-adapters.md`; every result includes source, scope, freshness, and safe request evidence | Complete |
| L03 | All Cards v1 and Payment v2 GET projections, migration `0023`, namespaced provider lineage, operational APIs | Contract coverage, migration, ancestry, cross-program, linked-bank permission, full suite/build | `cards-payment-reads.md`; broad roles exclude linked-bank detail by default | Complete |
| L04 | All 33 Distributor/Currency activity reads, bounded mapped services/APIs, production Distributor consoles | Registry equality, windows/pages, schemas, cross-program/tenant checks, full suite/build | `activity-currency-roundup-reads.md`; provider failure is never zero activity and all writes remain disabled | Complete |
| L05 | Versioned Agency↔Marketer mapping, all 19 Admin/Marketer/Webhooks reads, Agency chain and platform topology APIs/consoles | Exact operation equality, secret stripping, mapping/tenant boundary, outsider-before-HTTP, mismatch, migrations, full suite/build | `provider-distribution-and-webhook-diagnostics.md`; desired-state Webhooks only and signed delivery remains gated | Complete |
| L06 | Migrations `0025`–`0026`, `modules/operational-data`, sync/export outbox handlers, analytics/export/sync APIs | Replay/correction/immutability, updated_since bounds, all reconciliation kinds, metric precision, transfer attribution, export scope/masking/expiry, migrations, full suite/build | `provider-sync-reconciliation-and-exports.md`; facts are append-only and coverage is explicitly bounded | Complete |
| L07 | Production Distributor analytics, Agency portfolio/activity, platform topology/sync, 94-operation usage inventory, retired legacy proxies | Production-surface/proxy scans, exact operation audit, role/transfer/degraded/export journeys, cumulative gates | `lyra-production-operations.md`; Amber/Lyra complete while external write/realtime gates remain disabled | Complete |
| M01 | `modules/program-config`, migration `0027`, versioned configuration and moderation APIs, Distributor lifecycle manager, Agency moderation console | Closed-schema, precedence, optimistic-revision, immutable-version, moderation inheritance/resubmission, entitlement, publication, rollback, migration, tenant, and protected-surface tests | `configuration-moderation-and-publication.md`; provider publication remains `not_requested` behind later per-resource adapters and flags | Complete |
| M02 | Distributors write adapters, migrations `0028`–`0029`, private configuration assets, feature links/bundle projections, Distributor provider controls | Exact operation, flag, entitlement, moderation, mapping, replay/no-op, one-dispatch, private scan/integrity, divergence/manual recovery, full suite/build | `distributor-styling-features-and-assets.md`; both command flags default off and provider creation is outside M02 | Complete |
| M03 | Admin write adapters, migrations `0030` and `0044`, approved feature desired state, private assets, impact preflight, operation-specific distribution/syndication/create commands, platform Admin console/APIs | Platform authority, exact operation/path/body, replay/no-op, one dispatch, outsider/cross-feature denial, asset/banner/syndication read-back, timeout/manual recovery | `admin-feature-assets-distribution-and-syndication.md`; exact flags default off and Tier C creates remain contract-gated | Externally gated |
| M04 | Marketer mutation dispatcher, migrations `0031` and `0045`, immutable gated intents, mapped Agency→Marketer→syndication→assignment→Distributor-card diagnostics and review consoles | Tenant/chain substitution, selected-card mapping, transfer fail-closed, replay, one-attempt create/update/remove/settings, read-back, stale-removal rejection | `marketer-assignment-chain.md`; Platform approval and operation-specific flags remain mandatory | Externally gated |
| FS01 | Migrations `0042`–`0047`, Agency policy/history/provider projections, v2 marketplace, operation-specific Admin/Marketer dispatchers, durable all-card reconciliation, revocation outbox compensation | Provisioning/confirmation/history, multi-card replay, partial divergence, transport ambiguity, projection ordering, stale removal, route and accessibility contracts | Distributor/Admin/Marketer runbooks; exact operation flags default off; Platform review remains mandatory | Implemented, rollout gated |
| M05 | Exact cardholder profile/card-status write adapters, platform/elevated-support permission, one-attempt operational commands, D13 restriction intent, migration `0032`, Distributor controls/APIs | Direct-role denial, profile PII fingerprinting, cross-card substitution, confirmation/reason, replay, read-back, D13 no-dispatch, migration, full suite/build | `cardholder-and-restriction-controls.md`; D12 self-service and D13 restriction publication remain unreachable | Externally gated |
| M06 | Versioned webhook desired state, secret-reference resolver boundary, exact CRUD adapters, D14 round-up intent, migration `0033`, platform/Distributor consoles, cumulative command inventory | Supported-event validation, create/update/delete and 404 read-back, secret non-persistence, one dispatch/replay, RLS/immutability, registered-write equality, hidden-route absence, full suite/build | `webhook-roundup-and-mensa-closure.md`; D10 delivery and D14 round-up writes remain unreachable | Externally gated |
| NS00–NS01 | `modules/sites/domain`, migrations `0034`–`0035`, generated authorization matrix, focused scope and ND01–ND04 | Twenty-section/profile/preset fixtures, deterministic compiler, cross-tenant creation, one-draft and revision database guards | Focused Norma scope; public authority and URL/provider decisions committed | Complete |
| NS02–NS04 | Complete durable builder inventory, shared draft autosave/conflict recovery, content/governance/assets/bindings, publication diagnostics, exact snapshot and private-asset preview | Optimistic conflict/replay, immutable content/package adoption, asset scan/protected deletion, binding ownership, structural/readiness errors, preview identity/revocation, RLS/migration suites | Exact public/projection boundaries and runbook committed | Complete |
| NS05–NS06 | Compiler, immutable versions, atomic public pointer, private version preview, rollback-by-republication, moderation snapshots/diff/decisions/notifications, complete compiled renderer | Direct publish/replay, rollback hash/provenance, policy gate, later-edit moderation isolation, unsupported/public fail-closed resolution, cache invalidation jobs | Public metadata, sitemap, robots, FAQ JSON-LD, suspension/restoration included | Complete |
| NS07–NS08 | Global route claims/events, aliases/tombstones, public resolver, Vercel provider lifecycle, exact-host proxy, DNS/TLS/primary/removal, bounded reconciliation jobs | Published rename confirmation, query/path-preserving alias, reserved host/slug, DNS/TLS activation, pending/removed fail-closed, exact-host isolation, durable removal | Takeover protection and recovery procedure committed | Complete |
| NS09 | Prototype authority retirement on supported routes, public/private boundary scan, cumulative suites, production recovery runbook | Protected-surface matrix, full repository suite, compiler/public/migration security suites, type/lint/build gates | Deployment browser visual/accessibility/performance and canary exercises remain environment-specific | In progress |
