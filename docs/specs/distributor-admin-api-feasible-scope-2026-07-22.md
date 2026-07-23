# Distributor Admin — Version 1 API-Feasible Product Scope

## Document status

- Status: Proposed Version 1 product baseline
- Date: July 22, 2026
- Product: Partner Admin
- Primary experience: Distributor Admin
- API source: [mCards API and Data Requirements](mcards-api-and-data-requirements-2026-07-22.md)
- Relationship to roadmap: This is the detailed Version 1 source for [Partner Admin Product Scope, Roadmap, and mCards API Requirements](mcards-api-and-data-requirements-2026-07-22.md). Later versions retain the remaining capabilities from the [Fully Functional Product Implementation Plan](fully-functional-implementation-plan-2026-07-16.md).

## 1. Product outcome

Deliver a secure Distributor Admin console in which a locally authenticated Distributor team can operate and inspect a manually provisioned mCards card program.

The reduced product should maximize the value of the current Distributors v1, Cards v1, and Currency v2 APIs without depending on undocumented provisioning, shared authentication, webhooks, or unsafe automatic retries.

The core product promise is:

> A Distributor can manage its local team and program settings, view its mCards cardholders, issued cards, transactions, locations, balances, campaigns, features, and operational analytics, and perform a limited set of explicitly guarded mCards configuration actions.

## 2. Non-negotiable boundaries

### 2.1 Local identity and organizations

- Better Auth owns login, sessions, recovery, and account verification.
- PostgreSQL owns Agencies, Distributor organizations, team memberships, roles, permissions, invitations, settings, and audit history.
- Agencies exist only in Partner Admin for this product scope. We do not require or maintain a `marketer_uuid` mapping for an Agency.
- Partner Admin and mCards do not share users, sessions, JWTs, or an end-user authentication layer.
- An mCards cardholder is an external operational record, not a Partner Admin user.

### 2.2 Manual mCards provisioning and mapping

- mCards provisions Distributors and distributor cards outside Partner Admin.
- A platform operator maps each local Distributor to one `distributor_uuid` and one or more `distributor_card_uuid` values in a specific mCards environment/connection.
- The operator may also map applicable `currency_uuid` values after the card program is configured in mCards.
- Partner Admin never creates an mCards Distributor, marketer, distributor card, or currency because the reviewed APIs do not expose those commands.
- Local organization IDs remain canonical. mCards UUIDs are connection-scoped external mappings and cannot authorize a request by themselves.

### 2.3 Server-only integration

- Browser requests authenticate and authorize against Partner Admin only.
- Application services resolve the selected local Distributor and its approved external mappings.
- A server-side adapter adds the mCards `Authorization` integration credential and calls the configured environment base URL.
- Every upstream query includes the narrowest available mapped Distributor, distributor-card, cardholder-card, or currency scope.
- Generic browser-to-mCards proxy routes remain disabled.

## 3. Reduced product modules

| Module | Launch scope | Source of truth |
|---|---|---|
| Authentication and account recovery | Local email/password or other approved Better Auth methods | Partner Admin |
| Agencies and Distributors | Local organizations, relationship, profile, status, and slug | Partner Admin |
| Distributor team | Invitations, memberships, roles, revocation, and organization selection | Partner Admin |
| mCards connection mapping | Platform-operated mapping and health validation | Partner Admin mapping to mCards UUIDs |
| Distributor overview | Live/recent mCards operational metrics plus local connection and team state | mCards reads + local state |
| Cardholders and cards | Search, detail, card state, cardholder statistics, and activity | mCards |
| Transactions | Search, filters, detail, cardholder/card/location drill-down | mCards |
| Locations and merchant categories | Search, detail, merchant/MCC categories, terminals, and location activity | mCards |
| Card appearance | Read and publish supported text/color/image styling | Local approval intent; mCards published state |
| App features | Browse catalog, view enabled features, add/reorder/deactivate bundles | Local permission/audit; mCards published state |
| Currency and balances | Currency discovery, card balances, restrictions, and read-only provider diagnostics | mCards |
| Campaigns | Campaign list/detail/reporting at launch; guarded publication features later | mCards published state; optional local draft/approval |
| Analytics | Operational dashboard and API-provided aggregates | mCards, displayed with fetch time |
| Audit and support | Local privileged-action history, mapping changes, upstream request IDs/errors | Partner Admin |

## 4. Distributor Admin information architecture

### 4.1 Launch navigation

```text
Overview
Cardholders
Transactions
Locations
Card & App
Features
Currency
Campaigns
Analytics
Team
Settings
History
```

### 4.2 Page and endpoint map

| Distributor Admin page | User-facing capability | Verified mCards endpoints | Local data/actions | Launch scope |
|---|---|---|---|---|
| Overview | Show cardholder totals, recent activity, distributed value, transaction summary, top locations, and connection state | `/api/distributors/v1/dashboard/*`; `/api/distributors/v1/distributors/{distributor_uuid}/dashboard/*`; `/api/distributors/v1/stats/overview` | Distributor identity, mapping health, team/checklist state | **Core** |
| Cardholders | Search and filter cardholders by status, card program, join date, and location; show optional spend/card statistics | `GET /api/distributors/v1/cardholders` | Local role checks and PII masking policy | **Core** |
| Cardholder detail | Show contact projection, issued cards, overview, spending trend, spend categories, transaction history, and visited locations | `GET /api/distributors/v1/cardholders/{cardholder_uuid}`; `/stats/overview`; `/stats/spending_trend`; `/stats/spend_categories`; `/transactions`; `/locations` | Local support notes may be added later; no upstream edits | **Core** |
| Issued card detail | Show card title/image, created time, locked/raw state, balances, transactions, and payment-account summaries where approved | `GET /api/cards/v1/cardholder_cards/{cardholder_card_uuid}`; `/transactions`; `/payment_accounts`; Currency balance endpoints | External mapping and normalized display state | **Core**, excluding sensitive linked-bank details by default |
| Transactions | Portfolio-within-Distributor ledger with cardholder, card, location, merchant, MCC/category, status, date, and amount filters | `GET /api/distributors/v1/transactions`; `GET /api/distributors/v1/transactions/{transaction_uuid}` | Saved UI filters may be local | **Core** |
| Locations | Search locations; view address/map data, merchant categories, terminals, cardholders, transactions, and operational statistics | `GET /api/distributors/v1/locations`; detail, stats, terminals, cardholders, and transaction routes; `GET /merchant_categories` | Optional local favorite/reference metadata | **Core** |
| Card & App | View distributor-card identity and published styling; edit mCash title, gradients, icon, and splash image | Distributor-card reads; `GET/PATCH .../styling`; icon and splash upload endpoints | Local edit permission, confirmation, audit, and last-synced status | **Core write**, guarded |
| Features | Browse catalog, compare enabled/available features, add features, reorder, and deactivate | `GET /api/distributors/v1/features`; `GET/POST .../features`; `PATCH .../features/order`; `DELETE .../features/{bundled_feature_uuid}` | Local entitlements and permission checks remain authoritative | **Core write**, guarded |
| Currency | Show mapped currency metadata, operating mode, provider summary, card balances, and associated card programs | Currency list/detail/provider/card-association and balance reads | Map approved currencies to the Distributor/card program | **Core read** |
| Currency restrictions | Manage allow/disallow restrictions by location, location group, merchant name, MCC, or Google Place ID | `GET/POST .../currencies/{currency_uuid}/location_restrictions`; `PUT/DELETE` one restriction | Local draft/confirmation and audit | **Follow-on write**, feature flagged |
| Campaigns | View campaign status, budget, delivery and activation statistics, recipients/items, and restrictions | Campaign list/detail/items/restrictions/stats endpoints under the mapped distributor card | Optional local notes and approved draft snapshot | **Core read** |
| Campaign publishing | Create an immediately published campaign, toggle status, add recipients, and add restrictions | Campaign `POST/PUT` and campaign-item/restriction `POST` endpoints | Local approval, consent, audience snapshot, confirmation, and audit | **Controlled beta**, no automatic retry |
| Analytics | Show cardholder growth, overview, revenue trend, spend categories, campaigns, and location/cardholder breakdowns | Dashboard and `/stats/*` endpoints | Display fetched-at time and metric definitions | **Core** |
| Team | Invite, assign minimal roles, revoke, and review direct Distributor access | None | Better Auth and PostgreSQL memberships/invitations | **Core local** |
| Settings | Edit local Distributor name, slug, vertical terminology, timezone, and mCards mapping display | Read-only distributor/card lookups for connection validation | Local configuration; mapping mutations restricted to platform operators | **Core local** |
| History | Review local login/access, team, mapping, styling, feature, restriction, and campaign actions | None required; preserve safe upstream request/correlation data when supplied | Append-only local audit events | **Core local** |

### 4.3 Current prototype route disposition

| Current route/surface | Reduced-product treatment |
|---|---|
| `/networks/[distributor]/admin` | Keep and rebuild as the live operational overview. |
| `/admin/cardholders` | Keep and replace fixture/browser state with scoped cardholder, card, stats, and transaction reads. |
| `/admin/transactions` | Keep and rebuild around the Distributor transaction endpoints. Remove export claims until an export contract exists. |
| `/admin/analytics` | Keep and use the documented dashboard and stats endpoints with explicit metric/freshness labels. |
| `/admin/card` | Keep; limit editable fields to supported mCards styling and local descriptive metadata. |
| `/admin/app` | Merge supported mCards styling into Card & App; defer unsupported marketplace/layout configuration. |
| `/admin/features` | Keep and rebuild around feature catalog and card-bundle endpoints plus local entitlements. |
| `/admin/campaigns` | Keep as the canonical mCards campaign read surface; publish commands remain feature flagged. |
| `/admin/promote/campaigns` | Consolidate into `/admin/campaigns` to avoid two campaign models. |
| `/admin/team`, `/admin/settings`, `/admin/history` | Keep as local production modules. |
| `/admin/landing` | Hide from reduced navigation unless retained as a separately approved local-only site workstream. |
| `/admin/perks` | Defer. The reviewed APIs expose campaign/currency restrictions, not the full prototype perk model. |
| `/admin/promote` and `/admin/promote/journeys` | Defer contact imports, funnel simulation, marketing delivery, and lifecycle journeys. |
| New `/admin/locations` | Add as a first-class operational page or a clearly discoverable Transactions drill-down. |
| New `/admin/currency` | Add for mapped currency, balances, and later restriction management. |

## 5. Command safety tiers

The current APIs expose more commands than should automatically be enabled. Product availability follows the safety of the contract, not merely the presence of a `POST`, `PUT`, `PATCH`, or `DELETE` operation.

| Tier | Operations | Product treatment |
|---|---|---|
| **A — reads** | Dashboard, cardholders, cards, transactions, locations, stats, features, campaigns, currencies, balances | Launch by default with short-lived caching, explicit upstream error states, and fetched-at timestamps. |
| **B — guarded reversible configuration** | Styling patch/uploads, feature add/reorder/deactivate, campaign publish toggle, currency restriction update/delete | Require local permission, current-state preflight, explicit confirmation, audit, no blind retry, and post-command read-back. Roll out per Distributor behind flags. |
| **C — guarded creation/delivery** | Campaign create, campaign items, campaign restrictions, `send_card` | Keep out of general launch. Enable only in a controlled beta with local approval/consent, duplicate detection, one-attempt jobs, and operator reconciliation because caller idempotency is not documented. |
| **D — sensitive financial/identity mutation** | Balance update/increment/convert and direct `issue_card` | Disabled in the reduced product. Requires separate compliance, idempotency, separation-of-duties, recovery, and audit approval. Direct issuance also conflicts with the KYC-excluded scope. |

## 6. Local roles and permissions

Use a small role catalog for the reduced product.

| Role | Local organization permissions | mCards-backed capabilities |
|---|---|---|
| Distributor Owner | Full local settings, team administration, role assignment, and all enabled Distributor actions | All Tier A/B actions; Tier C only when the organization flag and approval policy allow it |
| Distributor Admin | Operate program configuration and team members except ownership transfer | All Tier A/B actions; no mapping/credential administration |
| Distributor Operator | Support cardholders and inspect routine operations | Tier A cardholder/card/transaction/location/balance reads; no styling, feature, campaign, or currency writes |
| Distributor Analyst | Read operational and analytical data | Tier A reads with PII-minimized projections; no mutations |

Agency users do not automatically receive mCards visibility. Any inherited access to a governed Distributor is resolved entirely by local membership/governance policy and then uses that Distributor's explicit mCards mappings.

## 7. Manual mapping and activation workflow

```text
Platform operator creates/approves local Distributor
  → mCards provisions Distributor and distributor card out of band
  → operator selects environment and connection
  → operator records distributor_uuid
  → operator records one or more distributor_card_uuid values
  → operator optionally maps currency_uuid values
  → server validates each resource with read endpoints
  → operator confirms the business association
  → mapping becomes active
  → Distributor Admin read features unlock
```

The current distributor-card response does not provide enough relationship data to prove every business association automatically. Mapping activation therefore requires an audited operator confirmation in addition to successful API reads.

### Minimum mapping states

```text
draft → validating → active
                   └→ invalid
active → degraded → active
active → retired
```

An invalid, degraded, or retired mapping fails closed for commands. Reads show an explicit connection state and safe recovery instructions.

## 8. Data access and freshness strategy

### 8.1 Initial read-through model

- Fetch operational data from mCards on the server when a Distributor Admin opens a page.
- Use short, endpoint-specific server caches only after mCards rate limits and freshness requirements are known.
- Include `fetched_at`, mapped resource identity, and safe upstream error state in local DTOs.
- Do not persist full copies of cardholder PII merely to render lists.
- Persist local audit, mappings, command intent/results, and bounded diagnostics.

### 8.2 Limited synchronization

- Use per-card `updated_since` transaction polling only where a local feature truly needs incremental facts.
- Do not build Agency historical analytics or a full transaction warehouse in this reduced release.
- Periodically reconcile mapped Distributors, distributor cards, currencies, features, and command results through paginated reads.
- Do not advertise near-real-time updates because the reviewed contracts contain no webhooks.

### 8.3 Degraded behavior

- Local login, team, settings, mappings, and audit remain available when mCards is unavailable.
- mCards-backed pages show a last-attempt time, retry action, and correlation ID where available.
- Stale cached financial or card-state data is labeled clearly and cannot be used to imply a successful command.
- Commands are disabled when connection health or required mappings cannot be validated.

## 9. Explicitly excluded from the reduced product

- Shared mCards login, WebView SSO, or mCards-managed Partner Admin users.
- Automated mCards Distributor, marketer, distributor-card, or currency provisioning.
- Agency-to-mCards Marketer mapping as a product requirement.
- Direct `issue_card` integration and any KYC/identity-verification workflow.
- Physical-card ordering or mailing.
- Card/cardholder suspension or reactivation in mCards, because no command is documented.
- General balance update, increment, or currency conversion controls.
- Automatic retries for non-idempotent mCards commands.
- Webhook-driven real-time synchronization.
- Bulk data exports or large historical backfills from mCards.
- Agency portfolio historical attribution and transfer-aware analytics.
- Contact imports, automated journeys, general email/SMS/push marketing, and unrestricted campaign composition.
- Bank-account connection, settlement, disputes, fraud, chargebacks, and wallet tokenization.
- Custom domains and the full public-site builder unless separately retained as a local-only workstream.

## 10. Delivery slices

### Slice 1 — Local foundation and mapping

- Local auth, organizations, minimal roles, memberships, invitations, and organization selection.
- Server-only mCards connection configuration.
- Platform-operated Distributor/card/currency mapping workflow and health validation.
- Tenant-scoped adapter foundation, structured errors, audit, and contract fixtures.

**Exit gate:** Two unrelated Distributors cannot read each other's local or mCards-backed data; no mCards credential reaches the browser.

### Slice 2 — Read-only operational console

- Overview, cardholders, card/cardholder detail, transactions, locations, currency/balance reads, campaigns, analytics, and history.
- Loading, empty, stale, degraded, and upstream-error states.
- PII-minimized DTOs, explicit Distributor/card filters, and fetched-at timestamps.

**Exit gate:** A Distributor Analyst can inspect all approved operational data for exactly one authorized Distributor without prototype fixtures.

### Slice 3 — Guarded card configuration

- Styling text and image publication.
- Feature catalog, enablement, order, and deactivation.
- Preflight, confirmation, local audit, post-command read-back, feature flags, and operator recovery.

**Exit gate:** An authorized Admin can change supported card configuration and see the reconciled mCards result without unsafe automatic retries.

### Slice 4 — Optional controlled operations

- Currency restrictions.
- Campaign creation/status, restrictions, and recipients only after duplicate/consent/recovery controls are approved.
- `send_card` only if product testing confirms its exact enrollment and delivery semantics.

**Exit gate:** Every enabled command has an approved duplicate-prevention rule, one-attempt/reconciliation behavior, local audit, and a support runbook.

## 11. Launch definition of done

1. Every protected request uses a Better Auth session and local organization authorization.
2. Every mCards call resolves an active connection-scoped external mapping and applies the narrowest supported upstream filter.
3. No browser receives an mCards integration credential or calls mCards directly.
4. All core Distributor Admin reads use real API responses rather than fixtures or browser storage.
5. Every displayed mCards-backed value exposes freshness and a degraded/error state.
6. Every enabled command has local permission, confirmation, audit, no blind retry, and post-command reconciliation.
7. Direct issuance, balance mutation, and other Tier D actions remain impossible through UI and public APIs.
8. Tenant-isolation and adapter contract tests cover every enabled page and command.
9. Support can inspect mapping health, request IDs, last successful reads, and command results without database access or exposed PII.
10. Product documentation clearly distinguishes local records, live mCards data, and capabilities unavailable in the reviewed contracts.

## 12. Decisions to approve

1. Approve the launch navigation and whether Locations and Currency appear as top-level pages or cardholder/card drill-downs.
2. Confirm the minimal local roles and whether Agency users receive inherited Distributor access in the reduced release.
3. Choose the primary Distributor overview endpoints and metric definitions.
4. Confirm whether payment-account summaries are displayed and which fields are considered safe.
5. Approve Tier B styling and feature commands for general launch or a pilot-customer beta.
6. Decide whether currency restrictions and mCards campaigns are included in the first release or deferred to Slice 4.
7. Confirm that direct issuance and balance mutation remain disabled until separate contracts and controls are approved.
8. Obtain mCards credential, rate-limit, timeout, environment, and support-correlation documentation before load and reliability baselines are committed.
