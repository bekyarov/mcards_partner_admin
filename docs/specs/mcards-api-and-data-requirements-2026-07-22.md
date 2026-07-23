# Partner Admin Product Scope, Roadmap, and mCards API Requirements

## Document status

- Status: Proposed four-version roadmap grounded in the canonical architecture and reviewed mCards UAT contracts
- Date: July 22, 2026
- Product: Partner Admin
- Roadmap: **V1 Amber → V2 Lyra → V3 Mensa → V4 Norma**
- Detailed API source: [Distributor Admin — API-Feasible Product Scope](distributor-admin-api-feasible-scope-2026-07-22.md)
- Architecture index: [Architecture Documentation Map](../architecture/README.md)
- Longer-term context: [Fully Functional Product Implementation Plan](fully-functional-implementation-plan-2026-07-16.md)

## 1. Scope decision

Partner Admin will be delivered as four cumulative releases. Each release produces a usable outcome while preserving the identity, ownership, authorization, and mCards system-of-record boundaries established in Amber.

### 1.1 Product promise

> Start with a trustworthy multi-organization platform, make existing mCards program data easy to understand, add safe administrative control, and then deliver the public funnel through cardholder enrollment and card issuance.

### 1.2 Scope at a glance

| Version | Plain-English outcome | Primary users |
|---|---|---|
| **V1 — Amber** | Build the secure platform foundation: users, Agencies, Distributors, permissions, governance, ownership, persistence, and explicit mCards mappings. | System Admin, Agency Admin, Distributor Admin |
| **V2 — Lyra** | Turn available mCards API data into a presentable, useful Distributor dashboard and establish the application/API contracts behind it. | Agency Admin, Distributor Admin |
| **V3 — Mensa** | Let authorized admins safely control supported card-program features and visual styling. | Distributor Admin, Agency reviewers, System Admin support |
| **V4 — Norma** | Build the public site, acquisition, signup, verification, onboarding, and card-issuance journey. | Prospects, applicants, cardholders, Distributor Admin |

The releases are dependency stages, not calendar commitments. Security, testing, audit, observability, and accessibility apply in every version.

### 1.3 Permanent boundaries

- Partner Admin users authenticate with Better Auth; mCards credentials remain server-only integration credentials.
- Local Agencies and Distributors are the authorization and ownership boundary. mCards resource visibility never grants local access.
- mCards remains authoritative for issued-card operational state, balances, balance mutations, and settled activity facts.
- Direct issuance and sensitive balance mutation remain disabled until their compliance, idempotency, reconciliation, and recovery contracts are approved.
- Bank-account connection, physical-card fulfillment, wallet tokenization, settlement, disputes, fraud, and chargebacks require separate product and regulatory scope.

## 2. Constellation release roadmap

Each version includes the production capabilities and controls delivered by every earlier version.

```text
V1  Amber — Core Platform, Identity, Organizations, and Governance
 ↓
V2  Lyra  — Distributor Data Dashboard and API Contracts
 ↓
V3  Mensa — Card Program Administration and Experience Control
 ↓
V4  Norma — Public Experiences, Onboarding, and Card Issuance
```

### V1 — Amber: Core platform, identity, organizations, and governance

**Outcome:** A System Admin can establish the organization network, and Agency and Distributor teams can authenticate and administer access inside correct governance and ownership boundaries.

**Architecture in scope:**

- [Identity, Authentication, and Authorization](../architecture/03-identity-authentication-and-authorization.md)
- [Data Architecture, Persistence, and Ownership](../architecture/04-data-architecture-persistence-and-ownership.md)
- [Organizations, Tenancy, Governance, and Transfers](../architecture/02-organizations-tenancy-governance-and-transfers.md)
- [Governance, Audit, and Support Operations](../architecture/12-governance-audit-and-support-operations.md)
- [Integrations, Webhooks, Synchronization, and Jobs](../architecture/13-integrations-webhooks-synchronization-and-jobs.md) for connection credentials and explicit external mappings

**Easy-to-understand scope:**

| User | What Amber enables |
|---|---|
| **System Admin** | Create Agency organizations; inspect organization and connection health; map approved mCards IDs to local resources; recover failed mappings; review audit history. |
| **Agency Admin** | Create Distributor organizations; invite and remove users; assign permissions; list every currently governed Distributor; administer direct and inherited access; establish or end governance relationships under policy. |
| **Distributor Admin** | Sign in to the selected Distributor organization; invite and remove Distributor users; assign Distributor-compatible permissions; inspect local organization and mapping status. |

**Important mapping rule:** A Distributor mapping is required before mCards-backed features unlock. An Agency mapping is stored only when mCards provides a stable, approved Agency-equivalent identifier; an email, name, or assumed Marketer ID is never used as a substitute.

**Platform capabilities introduced:**

- Better Auth users, accounts, sessions, recovery, invitations, and organization switching.
- Stable Agency and Distributor organizations with direct memberships, role templates, permissions, and access scopes.
- Time-bound Agency-to-Distributor governance with transfer-safe ownership rules.
- PostgreSQL schemas, migrations, constraints, RLS defense in depth, audit, outbox, and explicit external mappings.
- System Admin, Agency Admin, and Distributor Admin shells with tenant-isolation tests and locked-state explanations.

**Not in Amber:** Operational dashboards, card-program configuration writes, public sites, cardholder signup, and card issuance.

**Release gate:** Two unrelated organizations cannot access each other's data; direct and inherited access resolve correctly; organization ownership survives governance changes; all mCards identifiers are connection-scoped explicit mappings; no mCards credential reaches a browser.

### V2 — Lyra: Distributor data dashboard and API contracts

**Outcome:** An authorized Agency or Distributor user can understand the current state of a mapped card program through a presentable, read-first dashboard backed by real mCards APIs.

**Architecture in scope:**

- [API, Application Services, and Contracts](../architecture/05-api-application-services-and-contracts.md)
- [Program Configuration, Entitlements, and Moderation](../architecture/07-program-configuration-entitlements-and-moderation.md) for availability and future-control boundaries
- [Ledger, Currency, Transactions, and Analytics](../architecture/11-ledger-currency-transactions-and-analytics.md)
- [Integrations, Webhooks, Synchronization, and Jobs](../architecture/13-integrations-webhooks-synchronization-and-jobs.md)
- [Frontend Routing, State, and Design System](../architecture/14-frontend-routing-state-and-design-system.md)

**Easy-to-understand scope:**

- Fetch and render Distributor-scoped cardholders, cards, recent activity, locations, transactions, balances, and campaign status.
- Present dashboard statistics, transaction summary, cardholder growth, revenue trend, spend categories, top locations, and freshness/health information.
- Add searchable lists and useful drill-downs for cardholders, issued cards, transactions, locations, balances, and campaigns.
- Define stable server-side queries, DTOs, validation, pagination, errors, caching, degraded states, and tenant-scoped mCards adapters.
- Establish program-configuration, entitlement, and moderation read models that explain what is available, locked, or awaiting a later control surface.
- Keep mCards credentials and raw provider responses out of the browser; return role-appropriate, PII-minimized DTOs.

**Not in Lyra:** General configuration writes. Styling and feature changes become product capabilities in Mensa.

**mCards dependency:** Uses the reviewed Distributors v1, Cards v1, and Currency v2 read contracts. No shared authentication, automated provisioning, webhook, or bulk-export dependency is assumed.

**Release gate:** A mapped Distributor opens a production-quality dashboard using real scoped API responses; every value has a clear metric definition and freshness/error state; Agency users see only governed Distributors and Distributor users see only their own organization.

### V3 — Mensa: Card program administration and experience control

**Outcome:** Authorized admins can safely configure the supported card-program experience and see the reconciled mCards result.

**Architecture in scope:**

- [Program Configuration, Entitlements, and Moderation](../architecture/07-program-configuration-entitlements-and-moderation.md)
- [API, Application Services, and Contracts](../architecture/05-api-application-services-and-contracts.md)
- [Governance, Audit, and Support Operations](../architecture/12-governance-audit-and-support-operations.md)
- [Integrations, Webhooks, Synchronization, and Jobs](../architecture/13-integrations-webhooks-synchronization-and-jobs.md)
- [Frontend Routing, State, and Design System](../architecture/14-frontend-routing-state-and-design-system.md)

**Easy-to-understand scope:**

- View the feature catalog and the features currently enabled for a mapped card program.
- Enable, reorder, and deactivate supported feature bundles.
- Edit supported card styling, including titles, gradients, icons, and splash imagery.
- Enforce entitlements and moderation policy before a control is shown or a change is submitted.
- Add preflight, confirmation, duplicate prevention where supported, immutable audit, read-back, reconciliation, and recovery for every enabled write.
- Keep currency restrictions and campaign commands feature-flagged until their duplicate-prevention and recovery contracts are approved.

**Not in Mensa:** Public site building, public signup, cardholder authentication, and direct card issuance.

**Release gate:** An authorized Distributor Admin can change a supported feature or style exactly once, observe the reconciled result, and recover safely from an upstream failure; an unauthorized or unentitled user cannot submit the same command.

### V4 — Norma: Public experiences, onboarding, and card issuance

**Outcome:** A prospect can discover a Distributor's public experience, complete the approved onboarding journey, authenticate, and receive exactly one mapped card through a safe issuance workflow.

**Architecture in scope:**

- [Site Builder, Sections, Publishing, and Domains](../architecture/08-site-builder-publishing-and-domains.md)
- [Applications, Onboarding, and Provisioning](../architecture/06-applications-onboarding-and-provisioning.md)
- [Cardholders, Enrollment, Cards, and App](../architecture/09-cardholders-enrollment-cards-and-app.md)
- [Program Configuration, Entitlements, and Moderation](../architecture/07-program-configuration-entitlements-and-moderation.md)
- [Integrations, Webhooks, Synchronization, and Jobs](../architecture/13-integrations-webhooks-synchronization-and-jobs.md)
- [Security, Privacy, and Abuse Prevention](../architecture/15-security-privacy-and-abuse-prevention.md)

**Easy-to-understand scope:**

- Build and publish responsive Agency and Distributor sites from typed sections and reusable content.
- Support preview, validation, immutable publication, rollback-by-republication, route claims, platform domains, and verified custom domains.
- Add public application and signup forms with versioned fields, consent text, eligibility rules, validation, rate limits, and abuse protection.
- Support application review, onboarding/provisioning drafts, approval, launch readiness, and owner handoff where those workflows are used.
- Create person and Distributor enrollment records, verify approved contact channels, and link cardholder authentication only after controlled proof.
- Execute asynchronous card issuance with an explicit external reference, duplicate prevention, observable status, operator retry/reconciliation, and a durable mCards card mapping.
- Deliver the initial cardholder experience for viewing the user's own card, balances, profile, and activity.

**mCards/API gate:** Issuance requires an approved non-KYC-compatible contract or separately approved identity-verification scope, caller idempotency/external reference, operation lookup, reconciliation reads, and required lifecycle commands. Physical-card fulfillment remains outside scope.

**Release gate:** A published site never exposes a draft; a user can submit one valid enrollment, verify and authenticate, receive no more than one mapped digital card, and see only their own current data.

### 2.1 Cumulative capability map

| Capability group | V1 Amber | V2 Lyra | V3 Mensa | V4 Norma |
|---|---|---|---|---|
| Identity and access | Better Auth, users, memberships, roles, permissions, organization switching | Apply role-aware API and UI projections | Enforce permissions on every configuration command | Add controlled cardholder identity linking and own-enrollment access |
| Organizations and governance | Agencies, Distributors, direct/inherited access, governance, ownership, transfers foundation | Agency portfolio selection and scoped Distributor visibility | Governance-aware entitlements and moderation | Application-driven provisioning and public ownership rules |
| Persistence and mappings | PostgreSQL model, migrations, audit, outbox, connection-scoped mappings | Read-through queries, bounded projections, freshness, reconciliation | Command intent/result mappings and safe read-back | Enrollment, issuance, site, domain, and card mappings |
| Distributor operations | Local shells and mapping state only | Dashboard, cardholders, cards, transactions, locations, balances, campaigns, analytics | Add feature and styling control | Add cardholder support and public-funnel context |
| Program configuration | Roots, ownership, and entitlement foundations | Read-only configuration and availability projections | Feature configuration and card styling writes | Published configuration consumed by sites and cardholder experience |
| Public experience | Not included | Not included | Not included | Site builder, publishing, domains, forms, applications, signup, onboarding |
| Cardholder lifecycle | Not included | Read remote operational data only | No direct issuance | Enrollment, verification, authentication, safe issuance, initial app |
| Safety and operations | Tenant isolation, audit, secrets, support foundations | Freshness, degraded behavior, DTO and contract tests | Preflight, confirmation, moderation, reconciliation | Consent, privacy, abuse prevention, issuance recovery |

### 2.2 Version dependency rules

- **Amber before Lyra:** no mCards data is rendered until local identity, organization authorization, and explicit mappings are production-safe.
- **Lyra before Mensa:** configuration writes are not enabled until the same resources can be read, normalized, permission-checked, and reconciled.
- **Mensa before Norma:** public experiences consume only approved, published configuration and never a mutable administrative draft.
- **Norma issuance gate:** direct issuance does not launch until compliance, idempotency, operation identity, reconciliation, and lifecycle requirements are approved.
- Cross-cutting security, audit, testing, observability, accessibility, migration, and support work is delivered alongside each version rather than deferred to a fifth release.

## 3. System ownership and authentication boundary

Partner Admin and mCards do not share an end-user authentication layer.

- Better Auth owns local admin users, accounts, login, sessions, recovery, and invitations.
- PostgreSQL owns Agencies, Distributors, governance, team memberships, roles, permissions, settings, and audit history.
- Agencies remain local authorization and ownership resources. Amber does not assume a `marketer_uuid`; an Agency mapping is allowed only for a provider-defined stable Agency-equivalent resource.
- Browsers authenticate only to Partner Admin and never call mCards directly.
- Partner Admin authorizes the local actor and selected Distributor before resolving any mCards mapping.
- A server-side adapter or worker adds the mCards `Authorization` integration credential.
- mCards cardholders are remote operational records, not local Partner Admin users or authorization principals.
- Email, phone, organization name, or card title must never substitute for an explicit external-ID mapping.

### 3.1 Manual provisioning and mapping

mCards provisions the Distributor and card program out of band. A platform operator then maps the local Distributor to mCards.

| Local resource | mCards mapping | Amber rule |
|---|---|---|
| Agency organization | None required; provider-defined Agency ID optional | Owned and authorized in Partner Admin. Never infer a mapping from name, email, or an assumed Marketer identity. |
| Distributor organization | `distributor_uuid` | Required, environment/connection scoped, activated only after successful read validation and operator confirmation. |
| Card product/program | One or more `distributor_card_uuid` values | Required for card, feature, styling, campaign, and issued-card operations. |
| Currency configuration | Zero or more `currency_uuid` values | Optional mapping to preconfigured mCards currencies. Currency creation is not documented. |
| Remote cardholder | `cardholder_uuid` | Carried through scoped API DTOs; persist only when a local support/audit workflow requires a durable reference. |
| Issued card | `cardholder_card_uuid` | Used for card detail, transactions, payment accounts, and balances. |
| Published feature bundle | `feature_uuid` and `bundled_feature_uuid` | Preserve catalog and card-specific bundle identity for add/order/deactivate actions. |
| Published campaign | `card_campaign_uuid` | Store only when mCards campaign execution is enabled. |
| Location and transaction | `location_uuid`, `transaction_uuid`, or `cardholder_card_transaction_uuid` | Preserve the ID supplied by the chosen endpoint; do not assume transaction IDs are interchangeable across APIs. |

### 3.2 Mapping activation flow

```text
Local Distributor approved
  → mCards provisions Distributor and card program out of band
  → platform operator selects mCards environment/connection
  → operator enters distributor_uuid and distributor_card_uuid values
  → server validates each mapping through read endpoints
  → operator confirms the business association
  → optional currency_uuid values are mapped
  → mapping becomes active
  → mCards-backed Distributor Admin features unlock
```

The current distributor-card response does not expose enough relationship data to prove every business association automatically. Activation therefore requires audited operator confirmation.

### 3.3 Canonical data model

This Mermaid view is loaded directly from the canonical high-level relationship model in [Data Architecture, Persistence, and Ownership](../architecture/04-data-architecture-persistence-and-ownership.md). It shows aggregate-level ownership and persistence paths rather than every physical table.

{{CANONICAL_DATA_MODEL_MERMAID}}

## 4. Lyra and Mensa Distributor Admin surfaces mapped to APIs

### 4.1 Lyra launch navigation

```text
Overview
Cardholders
Transactions
Locations
Currency
Campaigns
Analytics
Team
Settings
History
```

### 4.2 Page, feature, and endpoint matrix

All mCards endpoints below are called server-to-server after Amber authentication, organization authorization, and external-ID resolution. Read surfaces are Lyra scope. Guarded styling/feature writes are Mensa scope; controlled currency/campaign operations remain conditional.

| Distributor Admin page/feature | Real mCards endpoints | Distributor capability and data | Local responsibility | Release treatment |
|---|---|---|---|---|
| Overview | `GET /api/distributors/v1/dashboard/distributed`; `/recent_activity`; `/stats`; `/top_locations`; `/transactions_summary`; Distributor-nested dashboard equivalents; `GET /api/distributors/v1/stats/overview` | Display cardholder, distribution, activity, transaction, and location KPIs | Local Distributor identity, mapping health, fetched-at time, metric labels, and access policy | **Lyra read** |
| Cardholders | `GET /api/distributors/v1/cardholders` | Search/filter by Distributor, card program, status, join date, location, and text; optional stats | Always pass mapped Distributor/card scope; mask PII by role | **Lyra read** |
| Cardholder detail | `GET /api/distributors/v1/cardholders/{cardholder_uuid}`; `/transactions`; `/locations`; `/stats/overview`; `/stats/spending_trend`; `/stats/spend_categories` | Show contact projection, cards, activity, visited locations, overview, trends, and categories | Authorize through local Distributor context; no upstream editing | **Lyra read** |
| Issued cards | `GET /api/cards/v1/distributor_cards/{distributor_card_uuid}/cardholder_cards`; `GET /api/cards/v1/cardholder_cards/{cardholder_card_uuid}` | List and inspect card UUID, title/image, created time, and locked/raw state | Normalize differing raw card-state representations without inventing write capability | **Lyra read** |
| Card transactions | `GET /api/cards/v1/cardholder_cards/{cardholder_card_uuid}/transactions`; `GET .../transactions/{cardholder_card_transaction_uuid}` | Card-level transaction amount, merchant/MCC, location, payment-account splits, and created/updated time | Provide date filters, pagination, safe descriptions, and fetched-at time | **Lyra read** |
| Payment accounts | Cards API routes below `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts` | Read payment-account summaries and transaction splits | Minimize sensitive fields; linked-bank details hidden by default | **Optional Lyra read** |
| Distributor transaction ledger | `GET /api/distributors/v1/transactions`; `GET /api/distributors/v1/transactions/{transaction_uuid}`; cardholder/location transaction variants | Filter by cardholder, card, location, MCC/category, status, date, amount, and sort | Saved UI filters may be local; exports are not claimed | **Lyra read** |
| Locations | `GET /api/distributors/v1/locations`; `GET /api/distributors/v1/locations/{location_uuid}`; location stats, transactions, terminals, and cardholder routes | Search and inspect location, address/map data, merchant categories, terminals, activity, and cardholders | Scope using mapped Distributor/card where supported; store only bounded references | **Lyra read** |
| Merchant categories | `GET /api/distributors/v1/merchant_categories` | Friendly category keys and MCC lists | Cache/synchronize as shared reference data | **Lyra read** |
| Card program | `GET /api/distributors/v1/distributor_cards`; `GET /api/distributors/v1/distributor_cards/{distributor_card_uuid}`; Cards API distributor-card equivalents | Display mapped card title, image, status, styling, and features | Store selected card mappings and local descriptive metadata | **Lyra read** |
| Card styling | `GET` and `PATCH /api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling`; `POST .../styling/mcash_icon`; `POST .../styling/splash_screen_image` | Edit mCash title, gradients, icon, and splash image | Permission, asset validation, confirmation, audit, no blind retry, and read-back | **Mensa guarded write** |
| Feature catalog and bundles | `GET /api/distributors/v1/features`; `GET /features/{feature_uuid}`; `GET` and `POST .../distributor_cards/{distributor_card_uuid}/features`; `PATCH .../features/order`; `DELETE .../features/{bundled_feature_uuid}` | Browse enabled/available features, add, reorder, and deactivate | Local entitlements remain authoritative; audit and reconcile every command | **Mensa guarded write** |
| Currency summary | `GET /api/currency/currencies`; `GET /currencies/{currency_uuid}`; `GET /currencies/{currency_uuid}/distributor_cards`; currency-provider reads | Display mapped currency name/icon/status/type, operating mode, card association, and provider diagnostics | Map only approved currencies; provider account values are diagnostics | **Lyra read** |
| Card balances | `GET /api/currency/cardholder_cards/{cardholder_card_uuid}/balances`; `GET .../balances/{currency_uuid}` | Show available/current balance by mapped currency | Record local observation time; label precision/freshness limitations | **Lyra read** |
| Currency restrictions | `GET` and `POST /api/currency/currencies/{currency_uuid}/location_restrictions`; `PUT` and `DELETE .../location_restrictions/{location_restriction_uuid}` | Manage allow/disallow rules by location, group, merchant name, MCC, or Google Place ID | Local preflight, confirmation, audit, returned-ID mapping, and read-back | **Conditional Mensa write** |
| Campaigns | `GET /api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns`; `GET .../card_campaigns/{card_campaign_uuid}`; campaign items, restrictions, and stats reads | View campaigns, status, budget, delivery, activation, recipients, restrictions, and results | Keep authored draft/approval notes local if needed | **Lyra read** |
| Campaign publication | Campaign `POST`/`PUT`; campaign-item and restriction `POST` operations under the mapped distributor card | Create an immediately published campaign, toggle status, add recipients, and add restrictions | Local approval, consent/suppression, audience snapshot, duplicate checks, one-attempt behavior, audit, and reconciliation | **Conditional Mensa write** |
| Analytics | Distributor dashboard and `/stats/*` endpoints for cardholder growth, overview, revenue trend, spend categories, campaigns, cards, locations, and cardholders | Show operational aggregates and drill-downs | Display metric definition and fetched-at time; no transfer-aware warehouse in this scope | **Lyra read** |
| Team | None | Invite, assign roles, revoke, and review Distributor access | Better Auth plus local invitations, memberships, and roles | **Amber local** |
| Settings | Distributor/card read endpoints for mapping validation only | Edit local name, slug, terminology, timezone, and inspect mapping state | Local organization/profile configuration; only platform operators mutate mappings | **Amber local** |
| History | None required | Review access, mapping, styling, feature, restriction, and campaign actions | Append-only local audit with safe upstream request/error metadata | **Amber local** |

## 5. Mensa command safety and feature availability

The presence of a write endpoint does not automatically make a safe product feature.

| Tier | Operations | Product rule |
|---|---|---|
| **A — reads** | Dashboard, cardholders, cards, transactions, locations, stats, features, campaigns, currencies, balances | Launch by default with local authorization, bounded pagination, fetched-at timestamps, and degraded/error states. |
| **B — guarded configuration** | Styling patch/uploads and feature add/reorder/deactivate | Launch behind per-Distributor flags with preflight, confirmation, audit, no blind retry, and post-command read-back. |
| **C — controlled operations** | Currency restrictions, campaign create/status/items/restrictions, and potentially `send_card` | Controlled beta only. Require duplicate prevention, local approval/consent, one-attempt execution, reconciliation, and support runbook. |
| **D — disabled sensitive mutations** | Balance update/increment/convert and direct `issue_card` | Not exposed through UI or public APIs until separate compliance, idempotency, separation-of-duties, recovery, and audit approval. |

### 5.1 Direct issuance conflict

`POST /api/distributors/v1/distributor_cards/{distributor_card_uuid}/issue_card` requires name, phone, email, birthdate, and full postal address. It performs OFAC/PEP, registered-address, and Prove checks and can request physical-card mailing.

The current product excludes KYC/regulated identity verification and physical fulfillment. Direct issuance therefore remains disabled. If later approved, `mail_physical_card` must default to `false`, and the implementation still requires a safe caller idempotency/external-reference contract.

### 5.2 Balance mutation constraints

The Currency API documents absolute update, increment, and convert operations, but does not document a general idempotency key, operation ID, business reason, concurrency/version check, or mutation lookup. `card_transaction_uuid` is required for increment, but its deduplication semantics are not defined. These operations remain outside launch.

## 6. Route disposition across Lyra, Mensa, and Norma

| Current route/surface | Versioned treatment |
|---|---|
| `/networks/[distributor]/admin` | **Lyra:** rebuild as the live operational overview. |
| `/admin/cardholders` | **Lyra:** replace fixture/browser state with scoped mCards reads. |
| `/admin/transactions` | **Lyra:** rebuild around Distributor transactions; remove export claims. |
| `/admin/analytics` | **Lyra:** use documented dashboard/stats endpoints with freshness labels. |
| `/admin/card` | **Mensa:** limit editable fields to supported styling and local descriptive metadata. |
| `/admin/app` | **Mensa:** merge supported styling into Card & App; defer unsupported layout/marketplace configuration. |
| `/admin/features` | **Mensa:** rebuild around feature catalog/bundle endpoints and local entitlements. |
| `/admin/campaigns` | **Lyra read / conditional Mensa write:** keep one canonical mCards campaign surface. |
| `/admin/promote/campaigns` | Consolidate into `/admin/campaigns` to avoid competing campaign models. |
| `/admin/team`, `/admin/settings`, `/admin/history` | **Amber:** keep as local production modules. |
| `/admin/landing` | **Norma:** replace with the versioned site-builder and publishing model. |
| `/admin/perks` | Defer; the APIs expose restrictions/campaigns, not the full prototype perk model. |
| `/admin/promote` and `/admin/promote/journeys` | Defer contacts, funnel simulation, marketing delivery, and automated journeys. |
| New `/admin/locations` | **Lyra:** add as a page or strongly surfaced transaction drill-down. |
| New `/admin/currency` | **Lyra read / conditional Mensa write:** add mapped currency and balances before restrictions. |

## 7. Lyra data access, freshness, and degraded behavior

### 7.1 Initial read-through model

- Fetch operational data from mCards on the server when an authorized Distributor Admin opens a page.
- Use short endpoint-specific caches only after mCards rate limits and freshness targets are known.
- Include `fetched_at`, mapped scope, and a safe upstream error state in local DTOs.
- Avoid persisting full cardholder PII merely to render lists.
- Persist local mappings, audit, command intent/results, and bounded diagnostics.

### 7.2 Limited synchronization

- Per-card Cards and Currency transaction feeds support `updated_since`; the Distributor-wide transaction endpoint does not.
- Use per-card watermarks only where a local feature truly needs incremental facts.
- Reconcile mapped Distributors, cards, currencies, features, and command results through paginated reads.
- Do not advertise near-real-time synchronization because the reviewed contracts contain no webhooks.
- Do not build Agency historical analytics or a full transaction warehouse in this reduced scope.

### 7.3 Degraded behavior

- Local login, team, settings, mapping diagnostics, and audit remain available when mCards is unavailable.
- mCards-backed pages show a last-attempt/fetched time, retry action, and correlation ID where available.
- Stale financial or card-state data is labeled and never used to imply command success.
- Commands are disabled when connection health or required mappings cannot be validated.

## 8. Delivery slices by constellation version

### V1 Amber — Foundation and governance

- Better Auth, recovery, invitations, organization switching, and role-compatible permissions.
- Agency and Distributor organization creation, memberships, direct/inherited access, governance relationships, and ownership rules.
- Server-only mCards connections, explicit mappings, mapping validation, diagnostics, audit, and support recovery.
- Drizzle/PostgreSQL production schema, constraints, migrations, RLS defense in depth, outbox, and tenant-isolation tests.
- System Admin, Agency Admin, and Distributor Admin shells for the Amber responsibilities defined in section 2.

**Exit gate:** Organization creation, user administration, governance, ownership, and mapping workflows operate without cross-tenant access or browser-exposed provider credentials.

### V2 Lyra — Read-first operational experience

- Overview, cardholders, cards, recent activity, transactions, locations, balances, campaigns, and analytics.
- Dashboard statistics, transaction summary, cardholder growth, revenue trend, spend categories, and top-location views.
- Stable application queries/DTOs, pagination, metric definitions, loading/empty/error states, freshness labels, and PII minimization.
- Read-only configuration, entitlement, and moderation projections that explain feature availability and locks.

**Exit gate:** An authorized user can inspect all approved operational data for exactly one selected or governed Distributor using real mCards responses rather than fixtures or browser storage.

### V3 Mensa — Guarded card-program control

- Card styling text and image publication.
- Feature catalog, enablement, ordering, and deactivation.
- Entitlement and moderation enforcement, preflight, confirmation, audit, post-command read-back, feature flags, and recovery tools.
- Conditional currency restrictions or campaign commands only after their safety gates are approved.

**Exit gate:** An authorized Distributor Admin changes a supported feature or style once and sees the reconciled mCards result without unsafe automatic retries.

### V4 Norma — Public funnel and issuance

- Versioned site builder, reusable sections/content, assets, preview, validation, publishing, routes, and domains.
- Public applications and signup flows with consent, eligibility, verification, recovery, abuse controls, and provenance.
- Application review, onboarding/provisioning, launch readiness, person/enrollment creation, and controlled identity linking.
- Idempotent asynchronous card issuance, durable mappings, status history, reconciliation, and initial cardholder self-service.

**Exit gate:** A user can move from a published public experience through one valid enrollment to exactly one mapped digital card and a correctly scoped cardholder experience.

## 9. Reviewed mCards contracts

Endpoint availability is based on the following UAT snapshots, not on the repository's older `/api/management/*` assumptions.

| Contract | Declared version | Reviewed URL and expected UAT base | Snapshot SHA-256 | Important note |
|---|---|---|---|---|
| Distributors API | `v1` | [Swagger YAML](https://uat-us.mcards.com/api-docs/distributors/swagger.yaml); `https://uat-us.mcards.com` | `298a520a11b2d9a19b65e5fbb91bd184942cbf24ff2032c6dc552eb455684a11` | Covers distributors, cardholders, issuance, cards, styling, features, campaigns, transactions, locations, and analytics. |
| Cards API | `v1` | [Swagger YAML](https://uat-us.mcards.com/api-docs/cards/swagger.yaml); expected `https://uat-us.mcards.com` | `294befc569b7a713412dd1fd12489fe8436d2817ca1382ebe88dbd1e6a5fba30` | The UAT-hosted document declares `https://mcards.com`; environment configuration must override it. |
| Currency API | `v2` | [Swagger YAML](https://uat-us.mcards.com/api-docs/currency/swagger.yaml); `https://uat-us.mcards.com` | `5416648ea684dd9c683e325285dbb9bb811b976611e24a9f742efb4256495d40` | Declared `v2`, but paths remain under unversioned `/api/currency`. |

These UAT URLs are mutable. Re-fetch and compare hashes before adapter baselining and production release.

### 9.1 API capability gaps affecting scope

| Required capability | Reviewed API result | Product consequence |
|---|---|---|
| Integration authentication | All operations declare an `Authorization` header with OpenAPI type `apiKey`; acquisition/lifecycle is undocumented | Server-only integration is viable, but credential format, scopes, rotation, and revocation must be supplied by mCards. |
| Distributor/card/currency provisioning | Read endpoints only | Provision manually in mCards and map locally. |
| Card/cardholder suspend/reactivate | No command documented | Read/display remote state; do not offer upstream lifecycle controls. |
| Safe mutation idempotency | Feature add is described as idempotent per entry; no general idempotency contract | Guard or disable commands and never retry blindly. |
| Program-wide incremental transaction feed | No `updated_since` on Distributor-wide transactions | Use read-through queries; per-card polling only for narrowly justified local facts. |
| Webhooks | None documented | Poll/reconcile and label freshness; no near-real-time claim. |
| Bulk export/backfill | None documented | No product export; use bounded pagination for recovery. |
| Rate limits, SLOs, request IDs | Not documented | Required from mCards before load/reliability commitments. |
| UAT/production server consistency | Cards UAT spec declares production server | Explicit environment base URLs and host-guard contract tests are mandatory. |

## 10. Existing adapter changes required

The repository's current `lib/mcards` clients target older prototype routes and auth assumptions. Replace or version them behind tenant-aware adapters; do not re-enable generic browser proxy routes.

| Existing assumption | Reviewed replacement | Required change |
|---|---|---|
| `GET /api/management/locations` | `GET /api/distributors/v1/locations` plus detail/category/stats routes | Replace path and model filters, pagination, MCC/category, detail, and timestamps. |
| `GET /api/management/cards` | Distributor and Cards API `/api/*/v1/distributor_cards` plus cardholder-card routes | Split card-program and issued-card adapters; distinguish `distributor_card_uuid` from `cardholder_card_uuid`. |
| `GET /api/management/campaigns` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns` | Require mapped card program and real campaign lifecycle; keep local approval separate. |
| `GET /api/management/cardholders` | `GET /api/distributors/v1/cardholders` | Use real filters and always pass explicit mapped Distributor/card scope. |
| Generic cardholder “activities” | Distributor operational transactions or Cards per-card transaction routes | Separate operational-query and incremental-polling adapters. |
| Auth0 password grant | mCards APIs declare an `Authorization` API-key header but no acquisition endpoint | Remove password-grant assumptions; inject a server-only connection credential. |
| mCards JWKS/WebView SSO | No shared auth layer | Retire from the target architecture; use Better Auth only. |
| Existing Currency paths | Same `/api/currency/...` family | Retain path family but update metadata, restrictions, transactions, and mutation safety controls. |

## 11. Amber exclusions and later placement

| Not in Amber | Target version or boundary | Condition for introduction |
|---|---|---|
| Distributor operational dashboard and drill-downs | **V2 Lyra** | Real scoped mCards reads, stable DTOs, metric definitions, freshness, and degraded states. |
| Full card styling and feature administration | **V3 Mensa** | Entitlement checks, permission policy, preflight, confirmation, audit, read-back, and reconciliation. |
| Public site builder, preview, publishing, rollback, and custom domains | **V4 Norma** | Storage/scanning, domain/TLS provider, route claims, moderation, and immutable publication. |
| Public applications and automated provisioning workflow | **V4 Norma** | Approved application schema, idempotent approval, owner handoff, readiness checks, and mapping workflow. |
| Cardholder signup, verification, authentication, app, and support | **V4 Norma** | Approved enrollment, consent, identity-linking, PII, and own-resource authorization model. |
| Direct digital issuance | **V4 Norma, conditional** | Approved verification scope, caller idempotency/external reference, operation lookup, and reconciliation. |
| Card/cardholder upstream suspension and reactivation | **V4 Norma, conditional** | Documented mCards lifecycle commands and normalized state contract. |
| Contacts, imports, audiences, general messaging, and automated journeys | **Beyond Norma** | Consent/suppression policy and selected email/SMS/push providers. |
| Offers, perks, cashback, boosts, loyalty, and reward execution | **Beyond Norma** | Published offer/rule contracts and safe mCards execution/mapping rules. |
| Balance update, increment, and conversion controls | **Beyond Norma, conditional** | Idempotency, operation identity, reasons, precision, reconciliation, and separation of duties. |
| Full historical warehouse, transfer-aware portfolio aggregates, and bulk exports | **Beyond Norma** | Scalable incremental feed/webhook/export contract and declared metric catalog. |
| Advanced scheduled transfers, batch invitations, and access reviews at scale | **Beyond Amber or separately scheduled** | Transfer-safe mappings, history policy, bulk preflight, and reconciliation. |
| Full help center, migration suite, and GA program | **Cross-cutting / separately planned** | Stable cumulative workflows, provider SLOs, support paths, and production runbooks. |

Permanent architecture decisions remain unchanged: Partner Admin does not share mCards login/session infrastructure, does not assume that an Agency is an mCards Marketer, and does not authorize from mCards resource visibility. An Agency external mapping is permitted only for a provider-defined stable resource type.

The following remain outside this four-version roadmap and require separate product/regulatory approval: bank-account connection, physical-card fulfillment, wallet tokenization, settlement, disputes, fraud, and chargebacks.

## 12. Four-version definition of done

### Amber is done when

- System Admin can create Agencies and manage approved mappings.
- Agency Admin can create Distributors, manage users/permissions, list governed Distributors, and administer governance.
- Distributor Admin can sign in to the selected organization and manage Distributor users/permissions.
- Tenant isolation, direct/inherited access, ownership, audit, and connection-scoped mappings are proven.

### Lyra is done when

- All approved dashboard and drill-down views use real scoped mCards APIs.
- Every displayed value has a metric definition, fetched-at time, and degraded/error state.
- Agency and Distributor visibility follows Amber authorization, and no credential or unsafe raw provider payload reaches the browser.

### Mensa is done when

- Supported feature and styling controls enforce permissions, entitlements, and moderation.
- Every enabled write uses preflight, confirmation, audit, safe retry policy, read-back, and reconciliation.
- Direct issuance, balance mutation, and unapproved controlled operations remain impossible.

### Norma is done when

- Published sites and domains serve immutable approved versions and never expose drafts.
- Public forms enforce the pinned schema, consent, validation, rate limits, and abuse controls.
- One verified enrollment produces no more than one mapped digital card through an observable, recoverable issuance workflow.
- Cardholders authenticate locally and can access only their own approved data.

## 13. Decisions and mCards questions to close

1. Approve Amber, Lyra, Mensa, and Norma as the four cumulative release boundaries.
2. Confirm whether mCards exposes a stable Agency-equivalent resource ID. If not, Amber maps only Distributors and their operational resources.
3. Approve Amber's System Admin, Agency Admin, and Distributor Admin responsibilities and the initial role/permission catalog.
4. Approve whether Agency Admins may create governance relationships directly or must submit them for System Admin approval.
5. Provide the mCards `Authorization` format, credentials, environment separation, scopes, rotation, rate limits, and request-correlation behavior.
6. Confirm how `distributor_uuid`, `distributor_card_uuid`, and optional `currency_uuid` values can be proven to belong together.
7. Approve the Lyra navigation and metric definitions for transaction summary, cardholder growth, revenue trend, and spend categories.
8. Confirm whether Cards and Currency per-card transaction feeds are equivalent and whether a program-wide incremental feed will be offered.
9. Approve Mensa styling and feature writes, including entitlement, moderation, duplicate-prevention, and reconciliation rules.
10. Decide whether currency restrictions and mCards campaign commands remain conditional Mensa extensions or move beyond Norma.
11. Approve Norma's application, consent, verification, cardholder identity-linking, and issuance boundary.
12. Provide a safe issuance idempotency/external-reference contract and confirm whether `send_card` belongs to the Norma onboarding journey.
13. Confirm that direct issuance and balance mutation remain disabled until their version gates are approved.
14. Correct or explain the production server URL in the UAT Cards OpenAPI document and publish versioning/deprecation rules.
