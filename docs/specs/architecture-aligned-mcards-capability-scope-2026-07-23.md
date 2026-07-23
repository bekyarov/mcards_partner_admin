# Architecture-Aligned Maximum mCards Capability Scope

## Document status

- Status: Proposed cumulative product scope
- Date: July 23, 2026
- Product: Partner Admin
- Purpose: Maximize delivery of the documented architecture using the currently published mCards contracts wherever they are applicable
- API contract reference: [mCards API Contract Reference](../mcards-api-reference-2026-07-23.md)
- Implementation phase breakdown: [Architecture-Aligned mCards Implementation Phases](architecture-aligned-mcards-implementation-phases-2026-07-23.md)
- Previous roadmap: [Partner Admin Product Scope, Roadmap, and mCards API Requirements](mcards-api-and-data-requirements-2026-07-22.md)
- Previous limited scope: [V1 Limited Scope — Partner Admin with Distributor Admin and mCards Operations](v1-limited-scope.md)
- Previous API-feasible scope: [Distributor Admin — Version 1 API-Feasible Product Scope](distributor-admin-api-feasible-scope-2026-07-22.md)
- Architecture map: [Architecture Documentation Map and Project Structure](../architecture/README.md)

This document is a proposed successor to the July 22 API scope. It preserves the existing **Amber → Lyra → Mensa → Norma** release model while expanding it to use the newer Admin, Marketer, Payment, Webhooks, card-status, cardholder-profile, round-up, and other mCards contracts. It does not supersede the earlier scope until this proposal is approved.

## 1. Scope decision

Partner Admin should implement as much of the target architecture as is useful and supportable, using mCards as the operational provider where a current contract exists and using local modules where the capability belongs to Partner Admin.

The product promise is:

> Build a locally governed Partner Admin control plane, connect it to the widest safely usable mCards operational surface, add controlled program distribution and configuration, and then deliver public acquisition, engagement, and cardholder experiences without outsourcing identity, governance, or permission decisions to mCards.

### 1.1 Four cumulative releases

| Version | Product outcome | mCards emphasis | Principal architecture coverage |
|---|---|---|---|
| **V1 — Amber** | A production-safe local control plane for identity, organizations, governance, permissions, mappings, audit, jobs, and support. | Connections, capability discovery, mapping validation, and reference probes only. | Architecture 00–05, 12–18, 20 foundations |
| **V2 — Lyra** | A complete operational and reporting plane for every safely scoped mCards read, with normalized facts, freshness, reconciliation, and useful Agency/Distributor views. | Distributors, Cards, Currency, Payment, Admin, Marketer, and Webhooks reads; bounded synchronization. | Architecture 07, 09, 11, 13–17 read paths |
| **V3 — Mensa** | A governed program-control plane for feature distribution, card/app presentation, reversible configuration, restrictions, webhooks, and supported operational controls. | Admin → Marketer → Distributor feature chain; styling; card/profile state; restrictions; round-ups; webhook registration. | Architecture 07, 11–13 program-control paths |
| **V4 — Norma** | Public sites, applications, enrollment, engagement, campaign delivery, and cardholder self-service connected to approved mCards operations. | Campaign publication/items, send-card distribution, payment-account lifecycle, cardholder self-service, and conditionally direct issuance. | Architecture 06, 08–10, 19 plus cumulative hardening |

The versions are dependency boundaries, not estimates. Security, testing, observability, accessibility, education, migration, and support are delivered with every capability rather than deferred.

### 1.2 What “maximum” means

Maximum coverage does not mean exposing every provider mutation.

It means:

- use every safely scoped read that supports a real product or operational need;
- use local modules for identity, governance, permissions, workflows, content, consent, audit, and publication;
- use provider writes when their resource semantics and recovery behavior are strong enough for the intended risk;
- preserve a path for contract-gated writes without representing them as committed functionality;
- avoid obsolete or weakly specified endpoints when a stronger modern contract exists;
- build reconciliation and support paths so provider functionality remains operable in failure states.

### 1.3 Scope classifications

| Classification | Meaning |
|---|---|
| **Core** | Can be committed using local architecture and the present contract, subject to ordinary implementation validation. |
| **Guarded** | Endpoint exists and is usable only with preflight, permission, confirmation, audit, no blind retry, read-back, and a feature flag. |
| **Contract-gated** | Endpoint exists, but a missing schema, idempotency, webhook, financial, compliance, or lifecycle contract must be closed first. |
| **External-provider** | Architecture capability is in scope but depends on a non-mCards provider such as email/SMS, domains/TLS, storage, verification, or search. |
| **Unsupported** | No suitable current API exists; do not claim provider-backed functionality. |

### 1.4 Material changes from the July 22 scope

| Earlier treatment | Revised treatment based on the eight-contract reference |
|---|---|
| Primary scope used Distributors, Cards, and Currency | Scope now covers all eight supplied APIs |
| Webhooks were treated as absent | Registration CRUD and supported-event discovery exist; delivery remains contract-gated because signing, envelopes, and retry behavior are incomplete |
| Provider feature administration stopped at Distributor bundles | Admin and Marketer APIs now support the upstream feature → syndication → assignment → card-bundle chain |
| Payment accounts were Cards read details only | Payment v2 adds gateway/account discovery plus guarded account create/update paths |
| Cardholder support was read-only | Distributors v1 adds contracted profile patch and card enable/disable routes |
| Round-ups were not part of the roadmap | Settings, configurations, and event reads can be included, with financial/accounting writes contract-gated |
| Campaign writes were a narrow optional extension | Norma now owns the local consent/audience/delivery architecture required to use campaign commands responsibly |
| Card Distribution was not explicitly positioned | It is exception-only because modern APIs cover most of its surface with stronger schemas |
| Several local architecture areas remained “beyond Norma” | Transfers, access reviews, local facts/exports, sites, engagement, support, and help are assigned to cumulative releases even when they are not mCards-owned |

## 2. Permanent identity, governance, and permission disclaimer

Partner Admin is the sole authority for human identity, organization governance, and product permissions.

- Better Auth owns every Partner Admin and cardholder login, account, session, recovery flow, and identity binding.
- PostgreSQL owns Agencies, Distributors, governance relationships, transfers, memberships, roles, permissions, access scopes, invitations, entitlements, moderation policy, support elevation, and audit.
- mCards API roles, credential entitlements, resource visibility, Marketer relationships, or returned UUIDs never grant local access.
- A local Agency is not automatically an mCards Marketer. A Marketer mapping is permitted only when mCards confirms a stable resource relationship and an operator explicitly maps it.
- Admin API access does not make a local user a platform administrator. Marketer API access does not make a local user an Agency administrator.
- Every mCards call begins with local authentication and authorization against the selected organization and resource.
- Browsers never receive an mCards credential and never call mCards directly.
- External IDs are connection- and environment-scoped mappings, not principals or tenant keys.
- Names, email addresses, phone numbers, titles, and provider nesting are not cross-system identifiers.

The request boundary is:

```text
Better Auth identity
  + selected local organization
  + active direct or inherited membership
  + local role permissions and access scope
  + active governance relationship where inherited
  + local entitlement/resource policy
  + active connection-scoped mapping
  = permission to invoke one purpose-built server-side mCards adapter
```

Upstream mCards authorization is an additional provider boundary only.

## 3. Systems of record

| Domain | Partner Admin/PostgreSQL | mCards |
|---|---|---|
| Human identity and access | Authoritative | Not used as a Partner Admin identity source |
| Agencies, Distributors, governance, transfers | Authoritative | Provider resources may be mapped but do not define local governance |
| Roles, permissions, entitlements, moderation | Authoritative | Credential/library entitlement may additionally restrict an operation |
| Applications and provisioning workflow | Authoritative | Distributor/card/currency provisioning remains manual because no suitable create APIs are contracted |
| Configuration drafts and versions | Authoritative for intent, approval, and publication history | Authoritative for the current published provider state after a successful write |
| Sites, domains, routes, assets, public content | Authoritative | No applicable mCards site/domain API |
| People, enrollments, consent, verification | Authoritative | Cardholder and issued-card operational resources are mapped |
| Issued-card state | Local mapping/history/projection | Authoritative operational state |
| Balances and balance mutations | Local observations, command intent, and audit | Authoritative |
| Settled transactions and provider activity | Append-only normalized mirror/projections | Authoritative external facts |
| Campaign drafts, audiences, consent, messages | Authoritative local intent | Authoritative for a campaign after publication to mCards when that publication mode is selected |
| Feature definitions and distribution | Local policy, entitlements, drafts, and mappings | Authoritative published feature, syndication, assignment, and bundle state |
| Payment gateways and payment accounts | Local permissions, mappings, safe projections, and command audit | Authoritative operational resource |
| Webhook subscriptions | Local desired state, secret reference, mapping, and delivery history | Authoritative registered subscription |
| Audit, support, jobs, idempotency, reconciliation | Authoritative | Safe request/result references only |

No mutable resource may be independently authoritative in both systems. A local draft may exist for an mCards-published resource, but once submitted, the workflow must reconcile to one provider-published state.

## 4. Architecture-to-scope coverage

| Architecture area | Scope treatment | Earliest version | Applicable mCards use |
|---|---|---:|---|
| [00 — System context](../architecture/00-system-context-and-architecture-overview.md) | Implement the modular local platform and provider boundary; public, admin, cardholder, worker, and support containers grow cumulatively. | Amber | All eight APIs through server adapters |
| [01 — Module boundaries](../architecture/01-architecture-principles-and-module-boundaries.md) | Business modules own policy; integration adapters translate mCards contracts; routes and workers remain thin. | Amber | Versioned adapter ports by API family |
| [02 — Organizations, governance, and transfers](../architecture/02-organizations-tenancy-governance-and-transfers.md) | Full local Agency/Distributor model, direct/inherited access, transfer-safe ownership, transfer workflow, and mapping revalidation. | Amber | Optional explicit Marketer mapping; no provider-driven governance |
| [03 — Identity and authorization](../architecture/03-identity-authentication-and-authorization.md) | Better Auth, memberships, roles, access scopes, invitations, organization switching, cardholder identity binding, support elevation. | Amber | None for authentication; mCards only after local authorization |
| [04 — Data architecture](../architecture/04-data-architecture-persistence-and-ownership.md) | Implement organizations, mappings, typed configuration, facts, audit, jobs, webhooks, support, sites, enrollment, engagement, and analytics incrementally. | Amber | Persist connection-scoped identifiers and normalized provider facts |
| [05 — Local APIs and services](../architecture/05-api-application-services-and-contracts.md) | Purpose-built `/api/v1` queries/commands, DTOs, validation, structured errors, idempotency, and concurrency. | Amber | Never expose a generic upstream proxy |
| [06 — Applications and provisioning](../architecture/06-applications-onboarding-and-provisioning.md) | Public/Agency application, review, idempotent local Distributor creation, owner handoff, readiness, and a manual mCards provisioning work item. | Norma | Validation/mapping only; no Distributor/card/currency create endpoint |
| [07 — Configuration, entitlements, moderation](../architecture/07-program-configuration-entitlements-and-moderation.md) | Read availability in Lyra; typed drafts, moderation, publication, feature distribution, styling, restrictions, and supported controls in Mensa. | Lyra/Mensa | Admin, Marketer, Distributors, Currency, Payment, Webhooks |
| [08 — Site builder and domains](../architecture/08-site-builder-publishing-and-domains.md) | Full local draft/version/section/binding/asset/publishing/domain model. Public bindings consume approved local projections of mCards data. | Norma | No direct site API; mCards data may feed public-safe bindings |
| [09 — Cardholders, enrollment, cards, app](../architecture/09-cardholders-enrollment-cards-and-app.md) | Support reads in Lyra; profile/card controls in Mensa; public enrollment, cardholder login, self-service, and gated issuance in Norma. | Lyra–Norma | Distributors, Cards, Currency, Payment |
| [10 — Engagement, campaigns, journeys](../architecture/10-engagement-campaigns-journeys-and-delivery.md) | Local contacts, consent, audiences, offers, journeys, messages; publish supported campaigns/items/restrictions and use safe events. | Norma | Distributors campaigns/send-card; Webhooks transaction/claimed-offer where contracted |
| [11 — Ledger, currency, analytics](../architecture/11-ledger-currency-transactions-and-analytics.md) | Read-through plus normalized fact mirror, balances, metrics, bounded exports, restrictions, round-ups, and gated financial commands. | Lyra/Mensa | Distributors, Cards, Currency, Webhooks |
| [12 — Governance, audit, support](../architecture/12-governance-audit-and-support-operations.md) | Append-only audit, moderation queue, batch invitations, access reviews, diagnostics, and time-limited support. | Amber | Provider command/read diagnostics and reconciliation references |
| [13 — Integrations, webhooks, jobs](../architecture/13-integrations-webhooks-synchronization-and-jobs.md) | Connections, mappings, outbox, workers, contract tests, polling, webhook intake, dead letters, and reconciliation. | Amber | All eight contracts; signed delivery remains contract-gated |
| [14 — Frontend and design system](../architecture/14-frontend-routing-state-and-design-system.md) | Production shells, server data loading, durable forms, accessible states, organization context, and public/cardholder surfaces. | Amber onward | Purpose-built DTOs only |
| [15 — Security and privacy](../architecture/15-security-privacy-and-abuse-prevention.md) | Tenant isolation, PII classification, consent, secret handling, upload safety, abuse controls, step-up, and redaction. | Every version | Provider credentials and PII remain server-side |
| [16 — Reliability and recovery](../architecture/16-observability-reliability-and-disaster-recovery.md) | Correlation, health, freshness, job/sync diagnostics, provider degraded modes, reconciliation, backups, and runbooks. | Every version | Endpoint health and command reconciliation |
| [17 — Testing and release gates](../architecture/17-testing-quality-and-release-gates.md) | Unit, tenant, integration, contract, end-to-end, accessibility, failure, migration, and provider tests. | Every version | Snapshot/contract tests for every enabled operation |
| [18 — Environments and CI/CD](../architecture/18-deployment-environments-and-ci-cd.md) | Environment host guards, secret validation, workers, migrations, flags, cohorts, and rollback. | Amber | Do not trust documentation host as request host |
| [19 — Education and help](../architecture/19-education-help-and-product-guidance.md) | Contextual guidance and capability-accurate locked/degraded states from Amber; full published help/search/support handoff by Norma. | Amber onward | Help must distinguish current, gated, and unsupported mCards operations |
| [20 — Migration and rollout](../architecture/20-migration-rollout-and-prototype-retirement.md) | Replace fixtures/localStorage by vertical slice, declare one source of truth, reconcile, flag, then remove fallbacks. | Every version | Adapter-by-adapter migration from prototype endpoints |

## 5. mCards API utilization plan

### 5.1 Distributors API v1

This is the primary operational contract.

| Capability family | Scope | Version |
|---|---|---:|
| Distributor, Marketer, and distributor-card reads | Mapping validation, reference views, program selection, and portfolio context | Amber/Lyra |
| Dashboard, statistics, cardholders, cards, transactions, locations, terminals, and merchant categories | Full safely scoped operational console and normalized reporting | Lyra |
| Campaign, restriction, item, and result reads | Campaign operations/reporting | Lyra |
| Cardholder profile patch | Guarded support/self-service update of contracted fields | Mensa/Norma |
| Card enable/disable | Guarded support control; cardholder self-service only with separate local permission policy | Mensa/Norma |
| Card styling and image uploads | Versioned local draft, validation, publish, read-back | Mensa |
| Feature catalog and card bundles | Availability, add, toggle, order, and remove with local entitlement/moderation | Lyra/Mensa |
| Card campaign create/status/items/restrictions | Local approved campaign publication and recipient delivery | Norma, guarded/contract-gated |
| Round-up settings/configurations/events | Reads in Lyra; program/cardholder writes only after opaque accounting-position, fee, idempotency, and recovery rules are approved | Lyra reads; Mensa/Norma contract-gated writes |
| `send_card` | Approved single-recipient campaign/distribution command | Norma, contract-gated |
| `issue_card` | Direct full-PII issuance with identity-verification result | Norma, contract/compliance-gated |

All reads use an authorized mapped parent. Arbitrary browser-supplied provider UUIDs are rejected.

### 5.2 Cards API v1

Cards v1 supplies the read hierarchy for distributor cards, issued cards, card transactions, payment accounts, payment-account transactions, and linked-bank transactions.

- Use all ten reads in Lyra where the mapped parent and local PII permission permit.
- Use `updated_since` per issued card for bounded incremental synchronization.
- Treat linked-bank transaction detail as sensitive and disabled by default for broad admin/analyst roles.
- Preserve Cards identifiers separately from Distributor transaction identifiers.
- Prefer Cards v1 over duplicated Card Distribution operations for new integrations.

### 5.3 Currency API v2

| Capability | Scope | Version |
|---|---|---:|
| Currency, provider, association, balance, restriction, card, and transaction reads | Currency console, balances, operational diagnostics, synchronization | Lyra |
| Restriction append/update/delete | Governed configuration publication with precedence validation and read-back | Mensa, guarded |
| Balance convert/increment/update | Sensitive financial command with separation of duties and reconciliation | Contract-gated pack only |

Currency/provider creation is unsupported. Partner Admin maps preconfigured mCards currencies.

### 5.4 Payment API v2

| Capability | Scope | Version |
|---|---|---:|
| Gateway and payment-account reads | Admin/support and cardholder-safe account projections | Lyra |
| Payment-account metadata update | Cardholder/support control after ownership and state rules are approved | Norma, guarded |
| Payment-account creation under an issued card | Cardholder onboarding to an entitled gateway | Norma, contract-gated |

The Payment contract has no detach/delete route, no webhook-binding update route, and no complete onboarding callback contract. Partner Admin must not collect or invent bank credential payloads.

### 5.5 Webhooks API v2

| Capability | Scope | Version |
|---|---|---:|
| List/show and supported-event discovery | Integration diagnostics and entitlement discovery | Lyra |
| Create/update/delete subscription | Desired-state registration with secret-manager references and reconciliation | Mensa, guarded |
| Consume transaction events | Low-latency transaction-state ingestion followed by authoritative reads/reconciliation | Contract-gated, earliest Lyra |
| Consume claimed-offer events | Offer/engagement fact ingestion and journey triggers | Contract-gated, earliest Norma |
| Consume location and payment events | Only after payload and subscriber-response contracts exist | Contract-gated |

Registration is not sufficient to enable delivery. HMAC header/algorithm/canonicalization, Basic Auth interaction, replay window, payload envelopes, retries, ordering, and required responses must be confirmed.

### 5.6 Admin API v1

Admin API becomes the provider feature-administration surface for authorized platform operators.

- Lyra reads features, syndications, distribution, and Marketer/Distributor/card reference data.
- Mensa creates and patches provider features.
- Mensa uploads display, secondary, campaign, and banner imagery with locally validated file policy.
- Mensa updates feature distribution and creates/updates/removes syndications.
- Every provider feature has a local stable configuration/mapping, entitlement policy, immutable submitted revision, command audit, and reconciled published state.
- Unenumerated categorical values remain a controlled provider vocabulary, not a free-form product field.

Admin API access never grants a local platform role.

### 5.7 Marketer API v1

Marketer API supports the middle of the provider feature-distribution chain.

- Lyra reads mapped Marketer features, syndications, assignments, assignment summaries/cards, and reference data.
- Mensa creates/updates/removes Distributor assignments and updates syndication settings.
- Mensa shows assignment coverage and card-bundling results.
- Individual assignment-card mutation remains unsupported because no operation is contracted.

A local Agency may use this surface only when an explicit approved Marketer mapping exists. Otherwise Partner Admin still provides local Agency governance without Marketer operations.

### 5.8 Card Distribution API v1

Card Distribution is not the default adapter for new functionality.

- Its ten Cards-style operations are replaced by the dedicated Cards v1 adapter.
- Its legacy card enable/disable is replaced by the Distributors v1 routes.
- Legacy Marketer, campaign, cardholder, card, and Distributor reads are used only when a contract-tested gap cannot be filled by a modern API.
- Billing-entity creation and legacy campaign-item creation remain contract-gated because their lifecycle, result, relationship, and idempotency contracts are weak.

Every use of Card Distribution requires an explicit adapter exception with a reason, expected removal condition, and production-host approval.

## 6. Version 1 — Amber: local control plane

### 6.1 Outcome

Platform, Agency, Distributor, and support users can operate a durable local organization network with correct identity, governance, permissions, mappings, audit, and recovery. mCards-backed functionality remains locked until an approved mapping is active.

### 6.2 Local identity and governance

Amber includes:

- Better Auth accounts, sessions, verification, recovery, and production-safe invitation claim;
- Platform memberships separate from Agency/Distributor memberships;
- Agency and Distributor organizations, profiles, route claims, archival, and status history;
- time-bound Agency-to-Distributor governance;
- direct and inherited access, multiple organization memberships, role templates, permissions, and access scopes;
- owner/admin/operator/analyst/support role families with assignment ceilings;
- invitation lifecycle, batch invitations, access reviews, and session revocation;
- transfer requests, approvals, preflight, execution, history policy, and mapping/integration reconciliation;
- immutable audit and security events;
- time-limited support elevation and diagnostic cases.

Identity, governance, and permissions are fully local and do not depend on an mCards API.

### 6.3 Integration foundation

Amber implements:

- external connections by provider/environment with secret references and host guards;
- capability records for all eight contracts;
- explicit bidirectional external mappings and history;
- mapping validation jobs, safe evidence, operator confirmation, health, degraded, and retired states;
- transactional outbox, leased workers, attempts, dead letters, idempotency records, synchronization runs, and reconciliation;
- provider error normalization, timeouts, bounded retry policy, correlation, redaction, and audit;
- snapshot-based contract tests for every operation later enabled.

### 6.4 Mapping catalog

| Local/provider concept | Mapping treatment |
|---|---|
| Agency | No mCards mapping required; optional approved `marketer_uuid` only |
| Distributor | Required `distributor_uuid` for operational features |
| Card program | One or more `distributor_card_uuid`; explicit primary per use case |
| Currency | Optional `currency_uuid` values |
| Feature | `feature_uuid`; Admin-created provider state maps to a local configuration |
| Syndication and assignment | `syndication_uuid`, `assignment_uuid` when mapped Marketer functionality is enabled |
| Card-specific feature | `bundled_feature_uuid`/bundle-entry mapping |
| Campaign and item | `card_campaign_uuid`, `campaign_item_uuid` after publication |
| Cardholder and issued card | `cardholder_uuid`, `cardholder_card_uuid` when a durable local workflow needs them |
| Transaction | Source-specific transaction identifier plus API/resource namespace |
| Currency provider | `currency_provider_uuid` for diagnostics/association |
| Payment gateway/account | `payment_gateway_uuid`, `payment_account_uuid` |
| Webhook | `webhook_uuid`, event type, optional originator identifier, secret version |
| Location/terminal | `location_uuid`, `terminal_uuid` where a local projection exists |
| Round-up | Configuration/event UUID and opaque accounting-position references |

### 6.5 Platform experiences

Amber ships:

- Platform organizations, users/access, mCards connections, mappings, capability health, jobs/sync, audit, and support;
- Agency overview, Distributor management, users/access, transfers, settings, and audit;
- Distributor team, settings, mapping/readiness, and history;
- organization switching with explicit selected context and access path;
- locked-state explanations for missing mapping, provider entitlement, local entitlement, or release flag.

### 6.6 Amber exit gate

Amber is complete when:

1. unrelated tenants cannot access each other through local IDs, provider IDs, inherited access, mappings, support, or jobs;
2. identity, governance, and permission decisions work with mCards entirely unavailable;
3. connection credentials never reach clients, logs, audit metadata, or job payloads;
4. mappings can be validated, confirmed, activated, degraded, recovered, transferred, and retired with history;
5. local commands, audit, outbox, workers, support diagnostics, and rollback/replay controls are production-backed;
6. fixture, localStorage, global-role, and generic mCards proxy behavior is absent from Amber routes.

## 7. Version 2 — Lyra: operational and reporting plane

### 7.1 Outcome

An authorized Agency, Distributor, platform, or support user can inspect every approved mCards resource reachable through the selected local scope, with useful drill-downs, normalized DTOs, freshness, reconciliation, and transfer-aware local reporting.

### 7.2 Read coverage

Lyra uses every safely scoped read from:

- Distributors v1: Distributors, Marketers, programs, features, cardholders, cardholder stats/activity, transactions, dashboards, locations, terminals, merchant categories, campaigns, campaign items/restrictions/stats, styling, round-up settings/configurations/events;
- Cards v1: programs, issued cards, card transactions, payment accounts, payment-account transactions, and sensitive linked-bank transaction reads when explicitly permitted;
- Currency v2: currencies, providers, program associations, issued cards, balances, currency transactions, and restrictions;
- Payment v2: gateways and payment accounts;
- Webhooks v2: subscriptions and supported event types;
- Admin v1: features, syndications, banners, distribution, and reference data;
- Marketer v1: features, syndications, assignments, assignment cards/summaries, and reference data.

Card Distribution reads are fallback-only.

### 7.3 Distributor Admin navigation

```text
Overview
Cardholders
Cards
Transactions
Locations
Campaigns
Currency & Balances
Payment Accounts
Round-Ups
Card & App
Features
Analytics
Team
Settings
History
```

| Surface | Lyra capability |
|---|---|
| Overview | Dashboard stats, distributed totals, transaction summary, recent activity, top locations, connection health, sync freshness |
| Cardholders | Search/filter/list/detail, visible issued cards, visited locations, transactions, overview, trends, and spend categories |
| Cards | Program list/detail, issued-card list/detail, raw and normalized state, transactions |
| Transactions | Distributor/cardholder/card/location ledgers, merchant/MCC/category filters, detail, payment-account allocations, round-up events |
| Locations | Search/detail, address/map data, categories, terminals, cardholders, transactions, and location stats |
| Campaigns | Read campaigns, items, recipients, restrictions, delivery/activation metrics, and status |
| Currency & Balances | Currency/provider/program association, balance observations, restrictions, and currency transaction projection |
| Payment Accounts | Gateway/account summaries, account availability across cards, account transactions; linked-bank detail only with sensitive-data permission |
| Round-Ups | Program settings, cardholder-card configurations, collection state, event outcomes, fees, and failures |
| Card & App | Published styling and provider program metadata |
| Features | Catalog, available/current card bundles, order, Admin distribution, Marketer syndication/assignment context |
| Analytics | Library/Distributor/cardholder/location/program/campaign metrics with definitions and freshness |

### 7.4 Agency and platform views

Agency users receive:

- current governed-Distributor portfolio and readiness/health;
- per-Distributor operational tabs using the same DTOs as Distributor Admin;
- bounded cross-Distributor summaries from normalized facts;
- current and historical reporting separated by governance/history policy;
- mapped Marketer feature/syndication/assignment views only when approved.

Platform users receive:

- cross-connection capability/health views;
- provider feature/reference catalogs;
- webhook desired/current state;
- mapping, sync, reconciliation, error, and support diagnostics.

Broad credential visibility never determines which rows an Agency user sees.

### 7.5 Synchronization and local facts

Lyra progresses from read-through to bounded synchronization:

1. Read-through queries remain available for fresh operational detail.
2. Per-card Cards/Currency transaction polling uses `updated_since`, an overlap window, stable deduplication, and periodic full reconciliation.
3. Distributor transaction reads support operational queries and backfill/reconciliation, not an assumed incremental feed.
4. Transaction facts are append-only; status/reversal/correction advances a replaceable current projection.
5. Immutable Distributor, attributed Agency, and occurrence time support transfer-aware analytics.
6. Balance snapshots record observation time and unit/currency; they do not replace mCards authority.
7. Transaction webhook ingestion may supplement polling only after the signing/delivery contract gate passes.

### 7.6 Analytics and exports

Lyra includes:

- declared metric catalog with grain, formula, currency, time basis, late-event policy, freshness, and owner;
- replaceable daily Distributor, Agency, campaign, and operational projections where source coverage is sufficient;
- fetched-at and watermark indicators on every provider-backed view;
- bounded asynchronous exports from locally normalized facts/projections, not an undocumented upstream bulk-export endpoint;
- explicit coverage warnings when a requested period predates the local mirror or reconciliation guarantee.

An export cannot claim complete provider history unless backfill coverage is proven.

### 7.7 Lyra exit gate

Lyra is complete when:

1. all approved modern mCards reads have a typed adapter, contract fixture, scoped query, DTO, error state, and support diagnostic;
2. every child-resource lookup proves an authorized mapped parent;
3. every page distinguishes loading, empty, stale, degraded, unauthorized, mapping-required, and unexpected failure;
4. financial, PII, and linked-bank fields are projected according to local permission;
5. polling/reconciliation cannot create duplicate facts or rewrite historical attribution;
6. Agency and Distributor views contain no fixtures and remain usable in a declared degraded mode.

## 8. Version 3 — Mensa: governed program control and feature distribution

### 8.1 Outcome

Authorized users can configure the supported card/program experience and operate the full provider feature-distribution chain through locally versioned, entitled, moderated, audited, and reconciled commands.

### 8.2 Local configuration and publication

Mensa implements:

- typed configuration roots/drafts/immutable versions for brand, card product, app, benefit program, and currency;
- effective entitlements with provenance, limits, expiry boundaries, and transfer behavior;
- Distributor feature selections;
- direct or Agency-moderated publication policies;
- fixed submitted revisions, decisions, resubmission, and publication history;
- provider mapping per published resource/version;
- preflight, explicit confirmation, command intent, no-blind-retry classification, read-back, reconciliation, and recovery.

### 8.3 Provider feature distribution

```text
Local feature configuration and entitlement
  → Admin API feature create/update/assets/distribution
  → Admin API syndication to approved business
  → Marketer API assignment to approved Distributor
  → Marketer assignment coverage/card summary
  → Distributors API card feature add/bundle/order/remove
  → reconciled local published projection
```

Each step is separately durable. Partial success creates a recoverable state; it is never hidden by marking the whole chain successful.

Mensa exposes:

- Platform Feature Operations for Admin features, images, banners, distribution, and syndications;
- mapped Marketer Feature Distribution for syndications, assignments, assignment settings, and coverage;
- Distributor Features for availability, bundle state, ordering, and removal;
- local entitlements/moderation that may be stricter than provider visibility.

### 8.4 Styling and card/app presentation

Mensa supports:

- mCash title and three validated gradient colors;
- mCash icon upload;
- exact-size splash-screen upload;
- local preview and immutable approved configuration;
- provider publication and URL/state read-back.

It does not claim arbitrary card artwork, PAN design, physical-card terms, app layout, marketplace composition, or fields absent from the styling contract.

### 8.5 Guarded operational controls

| Control | Treatment |
|---|---|
| Cardholder profile fields | Update only contracted fields; protect PII; record before/result metadata |
| Card enable/disable | Require support/card-state permission, current-state preflight, confirmation, read-back, and ambiguity handling |
| Currency location restrictions | Local typed draft and precedence validation; append/update/delete followed by complete read-back |
| Round-up program settings | Contract-gated update of status, fee percentage, and revenue account with financial-policy permission |
| Round-up card configurations | Read in Lyra; contract-gated admin/support operation in Mensa and cardholder self-service in Norma |
| Webhook subscription CRUD | Desired-state record, secret-manager versions, provider reconciliation, and safe rotation workflow |
| Payment-account metadata update | Deferred to Norma where cardholder ownership and onboarding are available |
| Campaign writes | Deferred to Norma so audience, consent, suppression, and delivery policy exist first |

### 8.6 Webhook registration and intake foundation

Mensa can register permitted webhook event types and operate subscription health. Actual event activation remains per-event gated:

- transaction: enable after signing, retry, and envelope validation;
- claimed offer: additionally requires normalized offer semantics;
- location: requires a payload schema;
- payment events: require request payload and subscriber response contracts.

The receiver stores and deduplicates authenticated raw events before normalization, supports replay, and always retains periodic reconciliation.

### 8.7 Mensa exit gate

Mensa is complete when:

1. one approved feature can move through every applicable Admin, Marketer, and Distributor stage with durable partial-state recovery;
2. an authorized user can publish supported styling exactly once and observe the reconciled provider state;
3. entitlements, moderation, permissions, transfer policy, and mapping state block ineligible commands;
4. enabled card/profile/restriction/round-up/webhook controls use their required risk controls and support runbooks;
5. direct issuance, campaign delivery, payment-account creation, and balance mutation remain technically impossible until their later gates pass.

## 9. Version 4 — Norma: public growth, engagement, and cardholder experience

### 9.1 Outcome

Agencies and Distributors can publish acquisition experiences, process applications and leads, enroll and support cardholders, deliver approved campaigns, and provide locally authenticated cardholder self-service backed by mapped mCards resources.

### 9.2 Applications and manual provider provisioning

Norma implements:

- public Distributor applications with versioned fields, consent, validation, abuse limits, and status history;
- Agency review, request-for-information, approval/rejection, and notes;
- durable Identity/Card/Features/Benefits/Review provisioning drafts;
- idempotent local approval that creates the Distributor, governance, baseline entitlements/configuration, launch record, owner invitation, audit, and outbox work;
- launch checklist and operator diagnostics.

Because no modern mCards Distributor, card-program, or currency creation endpoint is contracted:

- approval creates a manual provider-provisioning work item;
- the local Distributor may remain `awaiting_mcards_provisioning`;
- an operator maps and validates provider resources through Amber;
- go-live derives from both local readiness and active mappings;
- the workflow never calls an invented provider create endpoint.

### 9.3 Site builder, publishing, and domains

Norma includes the complete architecture-defined site capability:

- Agency and Distributor sites;
- typed pages, twenty-section registry, variants, semantic theme, navigation, SEO, and footer;
- reusable content and governed Agency packages with pinned immutable references;
- public-safe bindings to published configuration, benefits, campaigns, offers, card product, eligibility, signup/contact flows, and approved metrics;
- private draft assets, scanning, signed operations, and validated public publication;
- optimistic drafts, preview grants, complete validation, moderation, immutable versions, and rollback-by-republication;
- route claims, platform domains, verified custom domains, exact-host routing, and takeover protection.

Public rendering never calls mCards with a browser credential. Dynamic provider-backed content resolves through approved server-side projections with explicit cache/freshness/degraded behavior and no cardholder PII.

### 9.4 Contacts, campaigns, and journeys

Norma includes local:

- contacts, imports, row decisions, provenance, merge policy, and bounded PII retention;
- consent events, effective consent, channel preference, suppressions, and send-time rechecks;
- snapshot/dynamic audiences;
- versioned offers/perks as local value propositions;
- campaign drafts/versions, pinned offers, messages, scheduling, cancellation, and status history;
- transactional and marketing delivery through selected email/SMS/push providers;
- journey definitions, enrollments, scheduled steps, idempotent execution, and provider event reconciliation.

mCards campaign publication supports:

- card campaign create;
- publish/unpublish status;
- location restrictions;
- campaign items/recipients after the bare-array create schema is confirmed;
- delivery and activation result reads;
- single-recipient `send_card` after duplicate and delivery semantics are confirmed.

When a campaign is published to mCards, mCards becomes authoritative for its provider-published mutable state. The local immutable campaign version remains the approved intent and audit source.

### 9.5 Enrollment and cardholder identity

Norma implements:

- people independent of Distributor enrollment;
- immutable signup-flow versions bound from the published site;
- one enrollment per person/Distributor;
- append-only consent and verification evidence;
- selected verification provider with expiry, resend, attempt, abuse, and recovery policy;
- controlled linking of a Better Auth cardholder identity to a person/enrollment;
- external cardholder/card mappings;
- support workflow and PII-aware access.

Email or phone equality alone never links a user to a remote cardholder.

### 9.6 Cardholder app and self-service

An authenticated cardholder may access only resources mapped to their own active enrollments.

```text
My Programs
My Card
Balances
Transactions
Payment Accounts
Round-Ups
Profile
Help & Support
```

| Capability | mCards use | Treatment |
|---|---|---|
| Card/program view | Cards and Distributors reads | Core |
| Balances and activity | Currency/Cards/Distributors reads | Core with freshness |
| Profile update | Distributor cardholder patch | Guarded |
| Card enable/disable | Distributor nested card status routes | Guarded; policy decides whether user self-service is allowed |
| Payment accounts | Cards reads and Payment account reads | Core, sensitive projection |
| Payment account create/update | Payment API | Contract-gated/guarded |
| Linked-bank activity | Cards linked-bank read | Explicit opt-in permission and privacy treatment |
| Round-up configuration | Distributor round-up configuration routes | Contract-gated, then guarded self-service |
| Round-up events | Distributor transaction/event reads | Core |
| Help/support | Local content and support case | Core |

### 9.7 Card acquisition lanes

Norma defines two possible provider lanes; neither is assumed safe merely because the endpoint exists.

#### Lane A — send-card invitation/distribution

`send_card` may be used only after mCards confirms:

- whether it creates, invites, or updates an issued card;
- contact requirements by delivery method;
- recipient matching and duplicate behavior;
- caller reference/idempotency or reconciliation lookup;
- consent and delivery result semantics.

If approved, it is a controlled one-attempt distribution command tied to one enrollment or approved campaign item.

#### Lane B — direct issue-card

Direct issuance requires full PII, adult age, OFAC/PEP, registered-address, and Prove checks. It remains disabled until:

- regulated identity-verification scope is approved;
- privacy/consent/retention is approved;
- duplicate cardholder/enrollment matching is defined;
- a caller idempotency/external reference and operation lookup exist;
- ambiguous outcomes and reconciliation are operable;
- physical mailing is separately approved and defaults off otherwise.

Norma can launch applications, enrollment, and cardholder experiences with manual or approved invitation provisioning while direct issuance remains disabled.

### 9.8 Norma exit gate

Norma is complete when:

1. a public site serves only an immutable approved version on a valid route/domain;
2. public forms enforce their pinned schemas, consent, abuse controls, and acquisition provenance;
3. application approval creates one local Distributor and an observable manual mCards provisioning workflow without inventing provider APIs;
4. engagement delivery rechecks consent/suppression and does not duplicate recipients;
5. approved mCards campaigns reconcile local intent to provider state;
6. a cardholder authenticates locally and sees only their own mapped resources;
7. each enabled acquisition lane produces no duplicate external effect and has an operator recovery path;
8. every unavailable or gated operation is accurately explained in product help and support diagnostics.

## 10. Experience and navigation map

| Experience | Amber | Lyra | Mensa | Norma |
|---|---|---|---|---|
| Platform Admin | Organizations, access, governance, transfers, connections, mappings, jobs, audit, support | Provider catalogs, health, reference data, sync/reconciliation | Admin feature operations, syndication, webhook control | Global application/site/engagement support and release operations |
| Agency Admin | Organization, users, governed Distributors, transfers, settings, audit | Portfolio and per-Distributor operational data; mapped Marketer reads | Moderation, governed packages, mapped Marketer assignments/distribution | Applications, provisioning, sites, engagement oversight, historical reporting |
| Distributor Admin | Team, settings, readiness, mapping state, history | Full operational console | Card/app styling, features, profile/card controls, restrictions, round-ups | Site, signup, contacts, campaigns, journeys, enrollment, cardholder support |
| Public prospect | — | — | — | Published site, application, signup, contact, legal and help |
| Cardholder | — | — | — | Local login, own cards, balances, transactions, accounts, round-ups, profile, support |
| Platform support | Access elevation, mapping/job/audit diagnostics | Provider/read/sync diagnostics | Command and distribution-chain recovery | Application, publishing, delivery, issuance, and cardholder recovery |

## 11. Provider command safety tiers

| Tier | Operations | Availability rule |
|---|---|---|
| **A — reads** | All safely scoped modern GET operations | Lyra by default after mapping, DTO, PII, pagination, and degraded-state review |
| **B — reversible/observable configuration** | Styling, feature bundle add/toggle/order/remove, Admin feature patch/assets/distribution, syndication/assignment update, cardholder profile, card status, restrictions, webhook CRUD, payment-account metadata | Mensa/Norma behind permission, entitlement, flag, preflight, confirmation, audit, no blind retry, and read-back |
| **C — provider creation/distribution or financial configuration** | Admin feature create, syndication/assignment create, campaign create/items/restrictions, send-card, payment-account create, round-up settings/configurations | Only after uniqueness, accounting-target, duplicate, partial-failure, and reconciliation contracts are approved |
| **D — sensitive financial/regulated** | Currency balance update/increment/convert, direct issue-card, physical mailing, payment-event authorization/capture behavior | Disabled until dedicated financial/compliance design and provider contracts are approved |
| **E — legacy exception** | Billing entity and legacy Card Distribution campaign/reads | Disabled unless a documented modern-contract gap justifies a temporary adapter |

All Tier B–D commands require:

1. locally authorized actor, organization, access path, permission, and entitlement;
2. active environment/connection and explicit mapped parent;
3. current-state preflight and input validation;
4. approved immutable local intent where the resource is publishable;
5. confirmation or step-up appropriate to risk;
6. durable command/idempotency record and safe audit;
7. a declared retry class;
8. provider call after local commit when appropriate;
9. authoritative read-back/reconciliation;
10. ambiguous-outcome state, support runbook, and feature-flag stop condition.

## 12. Conditional capability packs

These packs may enter their earliest target version only after their gates close. They do not block the rest of that version.

### 12.1 Signed realtime mCards events

Earliest target: Lyra for transaction events; Norma for claimed-offer/journey use.

Required:

- HMAC algorithm/header/canonical bytes/timestamp/replay window;
- Basic Auth interaction;
- complete envelope and required-field schemas;
- subscriber response, timeout, retries, ordering, concurrency, disablement, and replay policy;
- secret rotation overlap;
- reconciliation source.

### 12.2 Payment-account onboarding

Earliest target: Norma.

Required:

- onboarding URL lifecycle and callback;
- gateway/account eligibility and state transitions;
- webhook-type validation;
- duplicate account semantics;
- detach/closure path or documented absence;
- privacy, linked-bank data, and support policy.

### 12.3 Direct issuance and physical fulfillment

Earliest target: Norma.

Required:

- compliance approval;
- identity verification and user consent;
- duplicate matching and idempotency/external reference;
- operation lookup/reconciliation;
- lifecycle commands;
- physical mailing/fulfillment only as a separately approved extension.

### 12.4 Balance mutation and conversion

Earliest target: post-Mensa controlled financial release.

Required:

- amount units, precision, rounding, currency, signs, and operating-mode semantics;
- concurrency and overdraft rules;
- idempotency/operation identity;
- reason codes and separation of duties;
- reversal/compensation;
- immutable local command ledger and provider reconciliation.

### 12.5 Round-up configuration and accounting

Earliest target: Mensa for program settings; Norma for cardholder self-service.

Required:

- discovery, ownership, and lifecycle of destination/revenue accounting-position UUIDs;
- uniqueness/conflict behavior for configurations;
- fee-percentage precision and effective-time behavior;
- cap, insufficient-funds, failure, reversal, and cancellation semantics;
- command idempotency and ambiguous-outcome lookup;
- permission, step-up, immutable audit, reconciliation, and support policy.

### 12.6 Legacy billing and distribution

Earliest target: separately approved.

Required:

- business/Billing Entity/Marketer relationship;
- result schemas and stable identifiers;
- duplicate and lifecycle rules;
- production-host approval;
- explanation of why modern Admin/Marketer/Distributors/Cards APIs are insufficient.

## 13. Explicit non-capabilities

The scope must not imply that mCards currently provides:

- Partner Admin or cardholder authentication;
- local Agency/Distributor governance, transfers, roles, or permissions;
- automated creation of a modern Distributor, distributor card, currency, or currency provider;
- site building, content, custom domains, route claims, or TLS;
- local application review, provisioning drafts, moderation, invitations, or launch readiness;
- communication-provider email/SMS/push campaign delivery outside contracted mCards card campaigns;
- general offer/perk/reward authoring merely because claimed-offer webhook models exist;
- a safe bulk export or complete program-wide incremental transaction stream;
- complete signed webhook delivery behavior;
- arbitrary payment/bank-account onboarding payloads;
- disputes, fraud, chargebacks, settlement operations, wallet tokenization, or physical fulfillment;
- safe retries for commands without an idempotency/lookup contract.

These may be local, external-provider, separately contracted, or unsupported. Product copy must say which.

## 14. Data, privacy, and reliability rules

### 14.1 Provider data

- Persist full provider PII only when a durable local workflow requires it.
- Operational pages may use read-through DTOs with role-aware masking.
- Raw provider payloads are short-lived, redacted, bounded, and never the primary domain model.
- Identifiers are stored with provider, connection, environment, API/resource namespace, and mapping state.
- Coordinates, status, dates, and amounts are normalized per operation; inconsistent provider shapes are not silently merged.

### 14.2 Money

- Local fiat facts use signed integer minor units plus currency code.
- Points, mCash, balances, percentage strings, and round-up cents retain explicit units.
- Provider float values are converted through an operation-specific decimal policy, never JavaScript binary floating point.
- Unknown currency or precision blocks financial presentation or mutation.

### 14.3 Degraded behavior

When mCards is unavailable:

- local identity, governance, team, configuration drafts, sites, applications, audit, help, and support remain available;
- provider-backed pages show last attempt, last success/watermark, scope, and safe error state;
- stale financial/card state is visibly stale;
- provider commands are disabled unless their design explicitly supports queued intent;
- ambiguous prior commands remain unresolved until read-back/reconciliation.

### 14.4 Transfer behavior

A Distributor transfer:

- does not change the Distributor ID, direct team, owned configuration, site, enrollments, provider mappings, or provider resources;
- ends/starts local governance atomically;
- changes inherited access immediately;
- preserves historical Agency attribution;
- reevaluates entitlements, moderation, mapped Marketer capability, active jobs, provider credentials, webhooks, and published configurations;
- fails closed for provider writes until blocking preflight/reconciliation is resolved.

## 15. Delivery order inside each version

### Amber slices

1. Database/environment/identity foundation.
2. Organizations, memberships, permissions, request context, and tenant tests.
3. Governance, transfers, invitations, access reviews, and audit.
4. Connections, mappings, outbox/jobs, health, and support.
5. Platform/Agency/Distributor shells and prototype fallback removal.

### Lyra slices

1. Distributor/program/cardholder/card reads.
2. Transactions, locations, terminals, campaigns, and currency.
3. Payment, round-up, Admin, Marketer, and webhook diagnostics reads.
4. Transaction facts, polling, reconciliation, metrics, and bounded exports.
5. Agency portfolio and operational hardening.

### Mensa slices

1. Typed configuration, entitlements, moderation, and publication.
2. Styling and Distributor feature bundle control.
3. Admin feature/assets/distribution and syndication.
4. Marketer assignments and end-to-end feature-chain recovery.
5. Card/profile, restrictions, round-ups, and webhook desired-state control.

### Norma slices

1. Applications, provisioning, manual provider work queue, and launch readiness.
2. Site builder, assets, preview, publication, routes, and domains.
3. Contact/signup flows, consent, enrollment, verification, and identity linking.
4. Local engagement, mCards campaign publication, delivery, and journeys.
5. Cardholder app, payment accounts, round-ups, and approved acquisition lane.
6. Help/search, support readiness, migration completion, and GA gates.

## 16. Cumulative definition of done

### Amber

- Local identity, governance, permissions, mappings, transfers, jobs, audit, and support are production-backed.
- No local access decision depends on mCards visibility.
- Cross-tenant and credential-exposure tests pass.

### Lyra

- Every approved modern mCards read has a safe scoped product or diagnostic surface.
- Facts, metrics, freshness, and reconciliation are explicit.
- Agency, Distributor, cardholder-sensitive, and support projections obey local permissions.

### Mensa

- Supported program changes publish through locally versioned, entitled, moderated workflows.
- The Admin → Marketer → Distributor feature chain is operable and recoverable.
- Every provider write enabled in Mensa has read-back and an ambiguity runbook.

### Norma

- Public content/forms use immutable approved versions.
- Applications and local provisioning work without inventing mCards create operations.
- Engagement enforces consent/suppression and reconciles provider campaigns.
- Cardholders authenticate locally and see only their own mappings.
- At least one approved card acquisition/provisioning lane is operable, or the product clearly remains manual-provisioning-only.

## 17. Decisions required for approval

1. Approve this document as the proposed replacement for the July 22 four-version scope.
2. Confirm that Amber includes the full local governance/transfer/access-review foundation rather than deferring it behind provider features.
3. Confirm the local role catalog and assignment ceilings for platform, Agency, Distributor, support, and cardholder users.
4. Confirm whether any local Agency maps to an mCards Marketer and how that business relationship is proven.
5. Confirm whether Agency users may execute mapped Marketer/Admin/Distributor writes or only moderate/request them.
6. Provide mCards credential format, scopes/libraries, rotation, revocation, rate limits, timeouts, request IDs, environments, and deprecation policy.
7. Confirm Distributor/card/currency/gateway relationship validation and whether one Distributor may have multiple primary-purpose cards.
8. Confirm dashboard/stat formulas, currency treatment, time windows, and freshness targets.
9. Approve Lyra’s bounded local transaction mirror and the limits under which local historical exports are considered complete.
10. Close the signed webhook delivery contract before enabling any event type.
11. Confirm feature distribution/assignment mode vocabularies and how selected assignment cards are mutated.
12. Approve cardholder-profile and card enable/disable permissions and self-service policy.
13. Define currency restriction precedence and composition.
14. Approve round-up permissions, accounting-position lifecycle, fees, caps, and financial audit.
15. Confirm campaign-item create schema, send-card semantics, duplication behavior, and reconciliation.
16. Approve Payment account onboarding, sensitive data, webhook binding, state, and closure rules.
17. Decide which Norma card-acquisition lane is approved and whether manual provisioning remains the launch baseline.
18. Keep direct issuance, physical mailing, balance mutations, and payment-event financial behavior disabled until their conditional packs are approved.
19. Approve Card Distribution as exception-only and identify any required legacy operation.
20. Approve the release gates, feature-flag cohorts, support ownership, and documentation claims for Core, Guarded, Contract-gated, External-provider, and Unsupported capabilities.
