# V1 Limited Scope — Partner Admin with Distributor Admin and mCards Operations

## Document status

- Status: Proposed implementation scope
- Version: V1 Limited
- Date: July 22, 2026
- Product: Partner Admin
- API contract source: [Partner Admin Product Scope, Roadmap, and mCards API Requirements](mcards-api-and-data-requirements-2026-07-22.md)
- Detailed API review: mCards Distributors v1, Cards v1, and Currency v2 UAT OpenAPI contracts

## Terminology

| Term | Meaning in V1 |
|---|---|
| Partner Admin | The product and administration application. It is not an organization type or user role. |
| Agency | The governing organization type used to group and govern Distributors. |
| Agency Admin | An Agency-scoped user role operating the Agency workspace in Partner Admin. |
| Distributor | The existing Distributor organization type; its name and role family are unchanged. |

## 1. V1 objective

Deliver a production-backed multi-tenant administration product with three complete operational surfaces:

1. **Superadmin:** manages all local users and organizations, configures mCards connections, maps local Distributors to manually provisioned mCards resources, validates readiness, and controls the local go-live state.
2. **Agency Admin in Partner Admin:** manages its Agency organization, its users, governed Distributor organizations and their users, and can inspect all available mCards-backed operational data for each governed live Distributor.
3. **Distributor Admin:** manages its Distributor organization and team, inspects all available mCards-backed data for its own live Distributor, and updates the supported mCards card design and feature bundle.

V1 does not create mCards organizations or share authentication with mCards. mCards Distributors and distributor cards are provisioned manually outside Partner Admin and mapped by a Superadmin before a local Distributor can go live.

## 2. Non-negotiable architecture boundaries

- Better Auth is the only authentication and session system for Partner Admin.
- PostgreSQL owns all Partner Admin users, Agency organizations, Distributor organizations, relationships, memberships, roles, invitations, settings, status, and audit history.
- Agencies are entirely local resources. V1 does not require an mCards `marketer_uuid` mapping for an Agency.
- Partner Admin users are not mCards users. No user, session, JWT, or login is shared with mCards.
- Browsers never receive an mCards credential and never call mCards directly.
- Every mCards request is made through a server-side adapter after local authentication and organization authorization.
- Local IDs remain canonical. mCards UUIDs are connection- and environment-scoped external mappings.
- Names, titles, email addresses, and phone numbers are never used as cross-system identifiers.
- “Delete” means archive, deactivate, revoke, or end validity where history or referential integrity must be preserved. V1 does not hard-delete operational or audit history.

## 3. Actors and V1 roles

### 3.1 Platform roles

| Role | Purpose |
|---|---|
| `superadmin` | Full local user/organization administration, mCards connection and mapping management, validation, go-live control, support diagnostics, and audited override. |
| `platform_support` | Optional read/diagnostic role. Cannot change mappings, credentials, organization ownership, roles, or go-live state without temporary audited elevation. |

### 3.2 Agency roles

| Role | Purpose |
|---|---|
| `agency_owner` | Full Agency settings/team control, governed Distributor CRUD, Distributor access administration, and all permitted Distributor operational/configuration actions. |
| `agency_admin` | Agency and governed Distributor administration except Agency ownership/archive and restricted security settings. |
| `agency_analyst` | Read-only Agency, Distributor, mCards operational data, and audit access with PII-minimized projections. |

### 3.3 Distributor roles

| Role | Purpose |
|---|---|
| `distributor_owner` | Full Distributor settings/team control and all enabled mCards-backed reads and card configuration writes. |
| `distributor_admin` | Distributor settings/team operations and card configuration, excluding ownership/archive and restricted security settings. |
| `distributor_operator` | Cardholder, card, transaction, location, campaign, currency, and analytics reads; no team, design, or feature writes. |
| `distributor_analyst` | Read-only operational and analytical access with PII-minimized projections. |

One user may hold memberships in multiple Agency and Distributor organizations. Authorization is evaluated for the selected organization and records whether Distributor access is direct or inherited through a governing Agency.

## 4. Local resources and CRUD semantics

### 4.1 Required resource model

| Resource | V1 purpose | Delete behavior |
|---|---|---|
| User identity | Better Auth account, verified contact, display profile, active/disabled/archived state | Disable/archive, revoke sessions; never erase referenced audit history |
| Organization | Stable `agency` or `distributor` tenant identity | Archive; never cascade-delete memberships, mappings, or history |
| Organization profile | Name, slug, vertical, contact/branding metadata, timezone, operational defaults | Version/audit material changes; clear optional values where allowed |
| Governance relationship | Time-bound local Agency `governs` Distributor relationship | End validity; do not delete historical relationship |
| Membership | User access to one organization with status and validity | Revoke/end validity |
| Membership role | Platform-managed role assignment on a membership | Remove assignment with audit |
| Invitation | Pending invitation to join an organization with role and expiry | Revoke; retain delivery/acceptance history |
| mCards connection | Environment, base URLs, credential secret reference, capabilities, health | Disable/retire; credential material is never stored in ordinary rows |
| External mapping | Local Distributor/card/currency to mCards UUID | Retire/supersede; retain mapping history |
| Distributor launch | Local readiness and go-live state | Suspend/archive; retain events |
| Audit event | Immutable actor, organization, action, resource, access path, request ID, and safe metadata | No user-facing delete |

### 4.2 User CRUD requirements

“Create user” means invite a person into a local organization. Admins do not choose or view a user's password.

| Operation | Required behavior |
|---|---|
| Create | Create a hashed, expiring, single-use organization invitation with intended organization and role; send or expose an approved delivery action. Existing identities can accept into a new membership. |
| Read | List/search/filter users and memberships by organization, role, status, invitation state, and access path; view a scoped detail page and membership history. |
| Update | Edit permitted display/profile fields, enable/disable account, assign/remove roles, change membership validity, resend/revoke invitation, and transfer organization ownership using a controlled command. |
| Delete | Revoke the scoped membership or archive/disable the identity when authorized; revoke active sessions where required; never hard-delete referenced operational history. |

### 4.3 Organization CRUD requirements

| Operation | Agency organization | Distributor organization |
|---|---|---|
| Create | Superadmin creates a local Agency and initial owner invitation. | Superadmin or authorized Agency Admin creates a local Distributor, governance relationship, initial profile, owner invitation, launch record, and mapping-required state. |
| Read | Superadmin and scoped Agency members can list/view profile, users, governed Distributors, access, and history. | Superadmin, governing Agency members, and direct Distributor members can list/view according to their permission and access path. |
| Update | Authorized Agency Owner/Admin edits profile, settings, memberships, and roles. Superadmin controls restricted platform fields. | Authorized Agency/Distributor roles edit permitted profile/settings/team fields. Superadmin controls mapping and go-live fields. |
| Delete | Archive through an audited command; active governed Distributors must be reassigned or archived first. | Archive through an audited command; retire mappings and block mCards commands while retaining history. |

### 4.4 Proposed local API surface

All routes are versioned, authenticated, organization-scoped, validated, and audited where they mutate state.

| Resource | Proposed V1 application API |
|---|---|
| Users | `GET /api/v1/users`; `GET/PATCH/DELETE /api/v1/users/{user_id}`; controlled enable/disable/session-revoke commands |
| Organizations | `GET/POST /api/v1/organizations`; `GET/PATCH/DELETE /api/v1/organizations/{organization_id}` |
| Profiles | `GET/PUT /api/v1/organizations/{organization_id}/profile` |
| Governance | `GET/POST /api/v1/organization-relationships`; `GET/PATCH/DELETE /api/v1/organization-relationships/{relationship_id}` where delete ends validity |
| Memberships | `GET/POST /api/v1/organizations/{organization_id}/memberships`; `GET/PATCH/DELETE .../memberships/{membership_id}` |
| Role assignments | `GET/POST .../memberships/{membership_id}/roles`; `DELETE .../roles/{role_key}` |
| Invitations | `GET/POST /api/v1/organizations/{organization_id}/invitations`; detail, resend, revoke, and accept commands |
| Audit | `GET /api/v1/organizations/{organization_id}/audit-events` with stable pagination and safe filters |
| mCards connections | Superadmin-only `GET/POST/PATCH/DELETE /api/v1/platform/mcards/connections` |
| mCards mappings | Superadmin-only mapping CRUD, validate, retire, and history routes under `/api/v1/platform/distributors/{distributor_id}/mcards-mappings` |
| Go-live | Superadmin-only readiness and state-transition commands under `/api/v1/platform/distributors/{distributor_id}/launch` |
| mCards data | Purpose-built scoped queries under `/api/v1/distributors/{distributor_id}/mcards/*`; never a generic upstream proxy |

Exact payload schemas and status codes are defined during implementation, but these resource and authorization boundaries are required V1 behavior.

## 5. CRUD and permission matrix

Legend: `C` create, `R` read, `U` update, `A` archive/revoke/end validity, `—` unavailable. Every permission is limited to the actor's organization/access scope.

| Resource/action | Superadmin | Agency Owner/Admin | Distributor Owner/Admin | Operator/Analyst |
|---|---|---|---|---|
| User identities and status | `CRUD/A` globally | `CRU/A` for Agency and governed Distributor memberships; identity archive only with authority | `CRU/A` for direct Distributor memberships; identity archive only with authority | Own profile read/update only |
| Agency organizations/profiles | `CRUD/A` | `RU`; Owner may request/archive subject to invariants | Parent summary read only | Read only when access requires it |
| Distributor organizations/profiles | `CRUD/A` | `CRUD/A` for governed Distributors | `RU` own Distributor; Owner may request archive | `R` |
| Governance relationships | `CRUD/A` | `CRU/A` within authorized Agency scope; no V1 transfer workflow | `R` current relationship | `R` where needed for access context |
| Memberships and roles | `CRUD/A` globally | `CRUD/A` in scoped Agency/governed Distributors within assignment ceilings | `CRUD/A` in own Distributor within assignment ceilings | `R` own membership |
| Invitations | `CRUD/A` globally | `CRUD/A` in scope | `CRUD/A` in own Distributor | `R` own invitation state only |
| mCards connection | `CRUD/A` | `R` health summary only | `R` health summary only | `R` availability state only |
| mCards mappings | `CRUD/A`, validate, activate, retire | `R` status/IDs where permitted; request correction | `R` status/IDs where permitted; request correction | `R` availability state only |
| Go-live state | Transition globally | `R`; request readiness/review | `R`; complete local prerequisites | `R` |
| mCards operational data | `R` globally with audited support context | `R` for governed live Distributors | `R` own live Distributor | `R` according to PII/analytics permissions |
| Card design and features | Override with audit | `RU` governed Distributor when role permits | `RU` own Distributor when role permits | `R` only |

## 6. Superadmin mCards mapping and go-live workflow

### 6.1 Mapping requirements

Each local Distributor has one active mCards mapping set per environment.

| Mapping field | Requirement |
|---|---|
| Local Distributor ID | Stable Partner Admin `distributor` organization ID |
| Connection | Active mCards connection and environment (`uat` or `production`) |
| mCards Distributor | Required `distributor_uuid` |
| mCards distributor cards | At least one required `distributor_card_uuid`; one may be selected as primary |
| mCards currencies | Optional zero or more approved `currency_uuid` values |
| Status | `draft`, `validating`, `valid`, `invalid`, `active`, `degraded`, or `retired` |
| Validation | Timestamp, actor, endpoint checks, safe response evidence, errors, and request/correlation IDs where available |
| Confirmation | Superadmin confirmation that the mCards resources belong to the intended local Distributor |

Agencies remain local. Any `marketer` data returned by mCards may be shown as provider metadata to Superadmin but is not an authorization or required mapping resource.

### 6.2 Mapping validation

The validation command must:

1. Load the local Distributor and selected mCards connection.
2. Call `GET /api/distributors/v1/distributors/{distributor_uuid}`.
3. Call the Distributor and/or Cards API detail endpoint for every `distributor_card_uuid`.
4. Call `GET /api/currency/currencies/{currency_uuid}` for every mapped currency.
5. Verify every resource is visible to the connection and has the expected basic type/status.
6. Record safe validation results without storing credentials or broad PII payloads.
7. Require explicit Superadmin business-association confirmation because the current card response cannot prove every Distributor/card relationship automatically.
8. Mark the set `valid` or `invalid`; it cannot become `active` until go-live succeeds.

### 6.3 Local Distributor lifecycle

```text
draft
  → mapping_required
  → validating
  → ready
  → live

validating → mapping_error → validating
live → suspended → live
draft/mapping_required/ready/suspended → archived
```

### 6.4 Go-live prerequisites

Only a Superadmin can transition a Distributor to `live`. The command reauthorizes and revalidates all prerequisites in the same operation.

| Requirement | Go-live check |
|---|---|
| Local organization | Distributor is active, has required profile fields, unique slug, and one active governing Agency relationship |
| Ownership/access | Active Distributor Owner membership exists and all required invitations/access states are valid |
| mCards connection | Correct environment, enabled connection, valid server-only credential reference, recent successful health/API check |
| Distributor mapping | One confirmed active candidate `distributor_uuid` with successful detail read |
| Card mapping | At least one confirmed `distributor_card_uuid`, successful detail read, and selected primary card |
| Currency mapping | Every configured currency UUID validates; optional when the program has no mapped currency |
| Data access | Required overview, cardholder, transaction, and card read probes return an authorized response, including valid empty results |
| Audit | Readiness result, actor, access path, request ID, and mapping versions are recorded |

Go-live is a local state transition. V1 does not call an undocumented mCards activation endpoint.

### 6.5 Effects of go-live

- mCards-backed pages become available to authorized Agency and Distributor users.
- Card design and feature writes become available to roles with permission and enabled organization feature flags.
- The selected mapping version is pinned as the active integration context.
- Mapping mutations require a new validation and explicit activation; they cannot silently replace the active mapping.
- Suspension disables all mCards write commands and may retain read access with an explicit suspended banner according to policy.

## 7. Partner Admin — Agency workspace

### 7.1 Navigation

```text
Overview
Distributors
Users
Settings
Audit
```

Each Distributor detail opens the same scoped operational tabs available in Distributor Admin.

### 7.2 Agency Admin capabilities

| Page | V1 implementation |
|---|---|
| Overview | Local Agency profile, user count, governed Distributor count, mapping/go-live status mix, recent organization/user/audit activity, and bounded live mCards summaries per Distributor. No historical portfolio warehouse. |
| Distributors | Create, list, search, view, update, and archive governed local Distributors; create/end governance relationships; invite the initial owner; view readiness/mapping state. |
| Distributor detail | Local profile/team/mapping/readiness plus all authorized mCards data tabs defined in Section 9. |
| Users | CRUD scoped Agency and governed Distributor memberships, roles, invitations, validity, and access status; search/filter and detail history. |
| Card Design | Read/update supported styling for a governed live Distributor when the Agency role has `card.design.update`. |
| Features | Browse/update the mapped card's feature bundle when the Agency role has `card.features.update`. |
| Settings | CRUD permitted Agency profile fields and operational defaults. |
| Audit | Search local user, organization, mapping-request, design, and feature events across the Agency scope. |

Agency Admin mCards access is derived from local membership plus an active governance relationship. The broad visibility of the server's mCards integration credential never grants Agency access by itself.

## 8. Distributor Admin V1

### 8.1 Navigation

```text
Overview
Cardholders
Cards
Transactions
Locations
Campaigns
Currency
Analytics
Card Design
Features
Team
Settings
History
```

### 8.2 Distributor Admin capabilities

| Page | V1 implementation |
|---|---|
| Overview | Live API-backed operational KPIs, recent activity, top locations, mapping/connection state, fetched-at time, and safe degraded/error states. |
| Cardholders | Search/filter list, detail, cards, transactions, locations, and documented cardholder statistics. |
| Cards | Distributor-card metadata, issued-card list/detail, card transactions, and permitted payment-account summaries. |
| Transactions | Distributor ledger with cardholder/card/location/MCC/category/status/date/amount filters and transaction detail. No export in V1. |
| Locations | Location list/detail, address/map fields, merchant categories, terminals, location transactions/cardholders, and location statistics. |
| Campaigns | Read campaigns, campaign details, items/recipients, restrictions, delivery/activation results, and campaign statistics. Campaign writes are out of V1. |
| Currency | Read mapped currency metadata, operating mode, associated cards, provider diagnostics, card balances, transactions, and restrictions. Currency/balance writes are out of V1. |
| Analytics | Render all relevant documented dashboard and stats projections with metric definitions and fetched-at time. |
| Card Design | Read/update the exact styling supported by mCards, with preview, confirmation, audit, and post-command read-back. |
| Features | Browse catalog and enabled/available features; add, reorder, and deactivate feature bundles with confirmation and read-back. |
| Team | CRUD direct Distributor memberships, roles, invitations, and validity within assignment ceilings. |
| Settings | CRUD permitted local Distributor profile and operational fields; mapping is read-only. |
| History | Read local access, profile, user, design, feature, mapping status, and command-result audit events. |

## 9. mCards data coverage per live Distributor

V1 must fetch and render all data made available by the reviewed read endpoints that can be safely scoped to the mapped Distributor, mapped card program, or a child resource reached from that scope.

### 9.1 Data and endpoint matrix

| Data area | mCards endpoints used | Rendered data |
|---|---|---|
| Distributor | `GET /api/distributors/v1/distributors/{distributor_uuid}` | UUID, name, operations-account projection, provider marketer summary as metadata |
| Overview/dashboard | `/api/distributors/v1/dashboard/distributed`; `/recent_activity`; `/stats`; `/top_locations`; `/transactions_summary`; Distributor-nested equivalents | Distributed totals, recent activity, counts, volume, transaction summary, and top locations |
| Distributor cards | `GET /api/distributors/v1/distributor_cards`; detail endpoint; Cards API distributor-card list/detail | Card UUID/title/image/status, styling, and features according to the selected projection |
| Cardholders | `GET /api/distributors/v1/cardholders`; `GET .../cardholders/{cardholder_uuid}` | Scoped searchable cardholder identity/contact projection, status, join time, cards, and optional stats |
| Cardholder analytics | Cardholder `/stats/overview`, `/stats/spending_trend`, and `/stats/spend_categories` | Spend/category/trend/overview projections |
| Cardholder activity | Cardholder `/transactions` and `/locations` | Transactions and distinct visited locations |
| Issued cards | `GET /api/cards/v1/distributor_cards/{distributor_card_uuid}/cardholder_cards`; card detail | Card UUID, card program, title/image, creation time, locked/raw state |
| Card transactions | Cards per-card transaction list/detail | Transaction UUID, amount, merchant/MCC, location, account splits, created/updated times |
| Payment accounts | Cards payment-account list/detail and transaction routes, including linked-bank transaction reads where permission permits | Safe account type/summary and transaction projections; sensitive linked-bank fields minimized |
| Distributor transactions | `GET /api/distributors/v1/transactions`; transaction detail; cardholder/location variants | Scoped ledger, status, amount/currency, merchant, location, cardholder/card references, occurrence time |
| Locations | Location list/detail, stats, terminals, transactions, and cardholders routes | Name/address/coordinates, Google Place ID, merchant categories, terminal preview/detail, activity and cardholders |
| Merchant categories | `GET /api/distributors/v1/merchant_categories` | Friendly category key and MCC strings |
| Terminals | Global scoped terminals and location terminal routes | Terminal UUID and documented merchant/acquirer/location fields |
| Campaigns | Card campaign list/detail/items/restrictions/stats reads | Status, budget, delivered/activated counts, delivery statistics, recipients/items, restrictions, timestamps |
| Currencies | Currency list/detail, provider list/detail, currency-to-card association | Currency UUID/name/icon/status/type/operating mode, provider diagnostics, associated distributor cards |
| Balances | Currency balance list/detail by `cardholder_card_uuid` | Available/current balances by currency, labeled with local observation time |
| Currency transactions | Currency per-card transaction read | Currency-library transaction projection and `updated_since` support |
| Currency restrictions | Currency restriction list | Restriction UUID/type, allow/disallow filter, value, and timestamps |
| Analytics | Library overview, dashboard, distributor-card, location, and cardholder stats endpoints | All applicable documented operational aggregates scoped to the live Distributor/card |

### 9.2 Rendering rules

- Data is fetched server-side through typed purpose-specific adapters and DTOs.
- Every page shows `fetched_at` or last-attempt time and an explicit upstream error/degraded state.
- Queries pass `distributor_uuid` or `distributor_card_uuid` whenever the endpoint supports it.
- Child lookups require a locally authorized parent scope; arbitrary provider UUIDs from the browser are rejected.
- PII is minimized by role. Analysts do not automatically receive full email/phone/address fields.
- Raw provider status is retained and deliberately normalized for display; differing Cards/Distributor status fields are not assumed equivalent.
- Pagination, filters, and maximum page sizes follow each documented endpoint.
- V1 uses read-through access and short caches only after rate limits/freshness are agreed. It does not mirror all cardholder PII or build a historical warehouse.
- Valid empty data is rendered as an empty state, not treated as a mapping failure.

## 10. Card design and feature updates

### 10.1 Supported card-design scope

V1 “card design” is limited to fields and assets supported by the reviewed styling endpoints.

| Capability | Endpoint | V1 behavior |
|---|---|---|
| Read styling | `GET /api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling` | Load the active mCash title, gradients, icon URL, and splash image URL. |
| Update text/colors | `PATCH /api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling` | Update `mcash_title`, `gradient_start`, `gradient_middle`, and `gradient_end` after validation and confirmation. |
| Upload mCash icon | `POST .../styling/mcash_icon` | Validate file type/size, upload server-side, read back returned URL/state, and audit. |
| Upload splash image | `POST .../styling/splash_screen_image` | Validate file type/size, upload server-side, read back returned URL/state, and audit. |

Updating the distributor-card image, PAN artwork, terms, physical card, or arbitrary app layout is not documented by these endpoints and is not a V1 mCards write capability.

### 10.2 Feature management scope

| Capability | Endpoint | V1 behavior |
|---|---|---|
| Browse catalog | `GET /api/distributors/v1/features`; feature detail | Display title, subtitle, description, category, unrestricted status, and icon metadata. |
| View card features | `GET .../distributor_cards/{distributor_card_uuid}/features` | Show added, available, or all features with bundle state and order. |
| Add features | `POST .../distributor_cards/{distributor_card_uuid}/features` | Add selected `feature_uuid` values. Apply local entitlement/permission checks first. |
| Reorder features | `PATCH .../distributor_cards/{distributor_card_uuid}/features/order` | Submit an explicit ordered bundle list after current-state preflight. |
| Deactivate feature | `DELETE .../features/{bundled_feature_uuid}` | Require confirmation, deactivate one bundle, and read back current state. |

### 10.3 Write-command controls

Every design/feature command must:

1. Require a live Distributor, active mapping, mapped primary card, healthy connection, and explicit permission.
2. Load current upstream state immediately before the command.
3. Validate inputs and enforce local entitlements.
4. Show a clear user confirmation and affected card program.
5. Record local command intent, actor, organization, access path, request ID, mapping version, and safe before metadata.
6. Call mCards server-side. Never expose the integration credential.
7. Avoid blind automatic retries. Feature add is described as idempotent per entry, but no general request-idempotency contract exists.
8. Read the resource after the command and store the safe outcome/error in audit history.
9. Disable further writes and show recovery guidance when the result is ambiguous.

## 11. Operational and security requirements

### 11.1 Tenant isolation

- Every protected request loads a database-backed `RequestContext` with selected organization, membership, roles, permissions, governance relationship, and access path.
- Agency inherited access requires both an active Agency membership and an active `governs` relationship.
- Repositories enforce organization filters again; UI state and hidden buttons are not authorization.
- mCards adapters require an authorized local Distributor and active mapping object, not caller-supplied external IDs alone.
- Cross-tenant tests cover Superadmin, unrelated Agencies, direct Distributor access, inherited access, revoked membership, ended governance, mapping state, and archived organization.

### 11.2 Integration security

- mCards credentials are secret-manager references on `external_connections`, never user/org fields or browser environment variables.
- UAT and production connections, credentials, IDs, and caches are isolated.
- The Cards UAT OpenAPI server declaration is not trusted; configured base URLs are validated and a host guard prevents production calls from UAT.
- `/api/mcards/*` generic proxy routes remain disabled.
- Structured logs exclude credentials, full upstream payloads, and unnecessary PII.

### 11.3 Reliability and UX

- Local CRUD uses transactions, optimistic concurrency where appropriate, structured errors, request IDs, and immutable audit events.
- Provider reads use timeouts, bounded concurrency, stable pagination, safe error mapping, and circuit/degraded behavior.
- Local auth/team/settings/audit remain available during mCards outages.
- mCards-backed screens distinguish loading, empty, stale, unavailable, unauthorized, invalid mapping, and unexpected error states.
- No webhook or bulk export is documented; V1 does not claim real-time updates or downloadable mCards exports.

## 12. V1 implementation slices

### Slice 1 — Local identity, organizations, and CRUD

- Better Auth production authentication and recovery.
- User, Agency, Distributor, profile, relationship, membership, role, and invitation CRUD.
- Superadmin, Agency Admin, and Distributor Admin request contexts and portal routing within Partner Admin.
- Audit, archival semantics, tenant-isolation tests, and removal of prototype role switching/browser persistence.

**Exit gate:** All three portals use durable local data, scoped CRUD works according to the permission matrix, and unrelated tenants cannot access each other.

### Slice 2 — Superadmin mapping and go-live

- mCards connection management with secret references.
- Distributor/card/currency mapping CRUD, validation, confirmation, history, and health.
- Readiness calculation and audited Superadmin go-live/suspend/archive commands.
- Agency/Distributor mapping status and recovery views.

**Exit gate:** A manually provisioned mCards Distributor can be safely mapped and made live only after every V1 prerequisite passes.

### Slice 3 — Complete mCards read surfaces

- Agency Distributor detail and Distributor Admin pages for all Section 9 data areas.
- Typed adapters for Distributors v1, Cards v1, and Currency v2.
- Filters, pagination, PII projections, fetched-at timestamps, and degraded states.
- Bounded Agency overview summaries without a historical warehouse.

**Exit gate:** Authorized Agency and Distributor users can fetch/render all safely scoped available data for a live mapped Distributor with no fixtures.

### Slice 4 — Card design and features

- Styling read/edit/upload workflow.
- Feature catalog, current bundle, add, reorder, and deactivate workflow.
- Permissions, entitlement checks, confirmation, local command records, audit, no blind retry, and read-back reconciliation.

**Exit gate:** An authorized user can update supported styling and features and see the confirmed mCards result; ambiguous outcomes fail safely.

### Slice 5 — V1 hardening and release

- Contract fixtures/tests, error taxonomy, timeouts, rate-limit handling when supplied, support diagnostics, accessibility, responsive behavior, and performance checks.
- Migration/seed tooling, feature flags, staff/pilot-customer rollout, runbooks, SLO/alert ownership, and rollback criteria.
- Removal of fixture/localStorage fallbacks from every V1 page.

**Exit gate:** All V1 journeys pass in production-like infrastructure with approved security, support, recovery, and rollout controls.

## 13. Explicitly out of V1

- Shared mCards authentication, WebView SSO, or mCards-managed Partner Admin users.
- mCards Marketer mapping.
- Automated mCards Distributor, card-program, or currency provisioning.
- Agency public application pipeline and automated Distributor approval/provisioning.
- Public site builder, custom domains, and public acquisition pages.
- Cardholder signup, local cardholder app/auth, direct `issue_card`, KYC, and physical-card delivery.
- Card/cardholder upstream suspend/reactivate because no command is documented.
- Campaign creation, status changes, recipient writes, or `send_card`; campaigns are read-only in V1.
- Currency restriction writes, balance update/increment/convert, or any financial mutation.
- Contact imports, audiences, messaging, automated journeys, perks/offers/rewards authoring, and delivery providers.
- Webhook synchronization, full local transaction mirror, historical Agency analytics, exports, Distributor transfers, and batch invitations.
- Bank-account connection, settlement, disputes, fraud, chargebacks, wallet tokenization, and physical fulfillment.

## 14. V1 definition of done

1. Superadmin, Agency Admin, and Distributor Admin authenticate only through Better Auth and route to their authorized local organizations.
2. User and organization CRUD works according to Sections 4 and 5, including invitations, memberships, roles, governance, archival, and audit.
3. A Superadmin can create/validate/activate/retire mCards mappings and is the only role that can make a Distributor live.
4. A Distributor cannot go live without an active owner, governance relationship, connection, validated Distributor mapping, primary card mapping, required data probes, and audit record.
5. Agency Admin can manage its organization/users and governed Distributor organizations/users within role ceilings.
6. Distributor Admin can manage its organization/team within role ceilings.
7. Authorized Agency and Distributor users can fetch and render every safely scoped read area in Section 9 for a live Distributor.
8. Card design updates are limited to documented styling fields/assets and use guarded server-side commands.
9. Feature catalog, add, reorder, and deactivate operations work with local entitlements, audit, and read-back reconciliation.
10. No generic upstream proxy, mCards credential, cross-tenant external ID, fixture fallback, or browser-local production state remains in a V1 path.
11. All pages implement accessible loading, empty, error, stale/degraded, unauthorized, and mapping-required states.
12. Tenant isolation, CRUD policies, mapping/go-live transitions, adapter contracts, and enabled writes have automated tests.

## 15. Decisions required before implementation commitment

1. Confirm the final role catalog and whether `agency_admin` may archive governed Distributors or only request Superadmin action.
2. Confirm whether Agency Admin may update card design/features by default or only through an explicit permission/entitlement.
3. Confirm which user profile fields Superadmin/organization admins may edit versus user-self-service only.
4. Confirm the required Distributor profile fields and maximum age of mapping validation for go-live.
5. Confirm whether one Distributor can map multiple active distributor cards and how the primary card is selected.
6. Confirm whether payment-account and linked-bank transaction reads are enabled in V1 and which fields are safe by role.
7. Obtain mCards `Authorization` credential format, scopes, rotation, revocation, rate limits, timeout guidance, and request-correlation behavior.
8. Confirm all dashboard/stat metric definitions and the accepted freshness/caching targets.
9. Confirm production base URLs and correct/override the Cards UAT OpenAPI production-host declaration.
10. Approve the V1 release gates and explicitly retain every Section 13 capability outside V1.
