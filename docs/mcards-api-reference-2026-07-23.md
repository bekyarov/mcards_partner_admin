# mCards API Contract Reference

## Document status

- Status: Working integration reference derived from the published OpenAPI contracts
- Snapshot date: July 23, 2026
- Purpose: Canonical source material for product, architecture, and implementation specifications that depend on mCards APIs
- Scope: Distributors, Webhooks, Admin, Marketer, Currency, Payment, Card Distribution, and Cards
- Contract format: OpenAPI 3.0.1
- Related product interpretation: [Partner Admin Product Scope, Roadmap, and mCards API Requirements](specs/mcards-api-and-data-requirements-2026-07-22.md)
- Related reduced scope: [Distributor Admin — API-Feasible Product Scope](specs/distributor-admin-api-feasible-scope-2026-07-22.md)

This document is a normalized reading of the eight supplied mCards Swagger files. It records what the contracts say, calls out what they do not say, and gives future specifications a stable vocabulary. It is not evidence that an endpoint is enabled for a particular credential, safe to expose in a product, or equivalent across staging, UAT, and production.

## 1. Sources and contract inventory

| API | Published source | Declared version | Declared server | Operations | Component schemas |
|---|---|---:|---|---:|---:|
| Distributors | [Swagger YAML](https://staging-us.mcards.com/api-docs/distributors/swagger.yaml) | v1 | `https://uat-us.mcards.com` | 71 | 44 |
| Webhooks | [Swagger YAML](https://staging-us.mcards.com/api-docs/webhooks/swagger.yaml) | v2 | `https://uat-us.mcards.com` | 6 | 8 |
| Admin | [Swagger YAML](https://staging-us.mcards.com/api-docs/admin/swagger.yaml) | v1 | `https://uat-us.mcards.com` | 18 | 11 |
| Marketer | [Swagger YAML](https://staging-us.mcards.com/api-docs/marketer/swagger.yaml) | v1 | `https://uat-us.mcards.com` | 13 | 10 |
| Currency | [Swagger YAML](https://staging-us.mcards.com/api-docs/currency/swagger.yaml) | v2 | `https://uat-us.mcards.com` | 16 | 9 |
| Payment | [Swagger YAML](https://staging-us.mcards.com/api-docs/payment/swagger.yaml) | v2 | `https://uat-us.mcards.com` | 6 | 4 |
| Card Distribution | [Swagger YAML](https://staging-us.mcards.com/api-docs/card_distribution/swagger.yaml) | v1 | `https://mcards.com` | 19 | 23 |
| Cards | [Swagger YAML](https://staging-us.mcards.com/api-docs/cards/swagger.yaml) | v1 | `https://mcards.com` | 10 | 15 |
| **Total** |  |  |  | **159** | **124 declarations** |

The schema total counts declarations in each file. Several Cards schemas are repeated in Card Distribution, so this is not a count of unique domain types.

### 1.1 Source precedence

Use the following precedence when creating a dependent specification:

1. The downloaded OpenAPI operation, parameter, request, response, and schema definitions are the external contract evidence.
2. This document is the normalized reference and risk interpretation of that evidence.
3. A verified UAT contract test may narrow an ambiguity, but the observed behavior and observation date must be recorded.
4. Product and architecture documents decide whether and how a contracted operation may be used; an available endpoint is not automatic product authorization.
5. Verbal guidance or examples that conflict with the OpenAPI file must be resolved with mCards and captured as an explicit contract exception.

### 1.2 Meaning of requirement words

- **Contracted** means explicitly represented by the OpenAPI file.
- **Observed** means verified separately against a running environment; this document does not claim observations unless labeled.
- **Inferred** means a reasonable interpretation that must not be treated as a provider guarantee.
- **Required** refers to OpenAPI `required`, not necessarily business sufficiency.
- An asterisk in the endpoint inventory, such as `from*`, marks an OpenAPI-required parameter or property.

## 2. Integration-wide rules and gaps

### 2.1 Environment selection

The files are hosted on `staging-us.mcards.com`, but six advertise `https://uat-us.mcards.com` as their server and two advertise `https://mcards.com`. The documentation host therefore does not determine the request host.

Dependent specifications must:

- configure the base URL by connection/environment;
- never construct a base URL from the Swagger download URL;
- prevent a UAT credential from being paired with a production base URL;
- treat the `https://mcards.com` servers in Cards and Card Distribution as production-like until mCards confirms otherwise;
- require an explicit environment approval before any write is enabled.

No file documents region selection, alternate servers, environment parity, or version-retirement policy.

### 2.2 Authentication

Every operation declares an `Authorization` header security scheme of OpenAPI type `apiKey`. The contracts do not define the header value format. In particular, they do not say whether the value is raw, `Bearer <token>`, another prefix, a JWT, or a static key.

Consequences for dependent specifications:

- credentials remain server-side secrets;
- callers must not invent a `Bearer` prefix;
- credential format, issuance, rotation, expiry, revocation, roles, library entitlements, and environment scope require confirmation from mCards;
- a successful resource lookup does not establish local authorization;
- a browser must call the local application, which authorizes the actor and resolves an approved mCards connection and mapping before making the upstream request.

The Swagger files define no OAuth flow, mTLS requirement, request-signing scheme, CORS contract, or IP allowlist.

### 2.3 Pagination, filtering, and sorting

Most modern list operations return:

```json
{
  "pagination": {
    "page": 1,
    "per_page": 20,
    "count": 20,
    "total_count": 137
  }
}
```

`page` is one-based. Defaults are usually 20 records, while several Distributors and Currency lists default to 40. Maximum page sizes are not documented. The older unversioned Card Distribution operations often accept `page` and `per_page` without defining a response schema.

Filter names are not uniform:

- date windows use `from`/`to`, `start_date`/`end_date`, `joined_from`/`joined_to`, or `from_date`/`to_date`;
- free-text uses `search`, `search_text`, or no search parameter;
- transaction update polling uses `updated_since` only in Cards-style routes;
- many `sort` parameters are unconstrained strings; Cards-style transaction lists constrain them to `created_at_desc` or `created_at_asc`;
- explicit `period` enums vary: some include `quarter`, some do not, and a response may return `all_time` while its request uses `all`.

Clients must use an operation-specific query model rather than a single generic provider filter object.

### 2.4 Dates and time

The contracts use `date`, `date-time`, and unconstrained `string` for date filters. No timezone, boundary inclusivity, clock-skew rule, retention period, or ordering guarantee is defined. Specifications must state:

- UTC normalization;
- whether a local date is converted to an inclusive/exclusive UTC interval;
- how duplicate or late-updated rows are handled;
- the stable tie-breaker used during incremental synchronization;
- that an unconstrained string still needs provider-confirmed formatting.

### 2.5 Money, balances, and points

Amounts are inconsistently modeled as `number`, `number/float`, and `integer`. Several amounts have no accompanying currency code. The legacy `balances_attributes.value` is typed as an integer but has the non-integer example `123.45`. Round-up amounts are explicitly integer cents, while `fee_percentage` is a decimal string.

Do not infer a universal amount representation. A dependent spec must identify, per field:

- unit: major units, minor units, points, or percentage;
- currency and currency source;
- allowed precision and rounding;
- sign convention;
- whether the value is current, available, authorized, cleared, distributed, redeemed, or a snapshot.

Balance mutation and conversion endpoints are financial commands. Their presence does not establish authorization, ledger semantics, idempotency, reversibility, or safe retry behavior.

### 2.6 Responses and errors

Common documented statuses are:

| Status | Contract-level interpretation |
|---|---|
| `200`, `201`, `204` | Successful read/update, creation, or no-content deletion, depending on the operation |
| `400` | Malformed or invalid request; structured details usually absent |
| `401` | Missing or invalid integration authorization |
| `403` | Credential lacks access, role, library, entitlement, or resource scope |
| `404` | Resource not found or not visible to the caller; the contracts do not distinguish these cases |
| `409` | Conflict, used by card issuance and round-up creation |
| `422` | Semantic validation failure |

Admin and Marketer declare an `errors[]` envelope containing `detail`, string `status`, and optional `source.parameter`; Distributors declares a similar error model with `title`. Most error responses do not reference those schemas. Card Distribution, Cards, Currency, Payment, and Webhooks generally declare only status and description.

Specifications must preserve the upstream status and a redacted diagnostic body internally, but return a stable local error contract. Do not parse an undocumented error message for business logic.

### 2.7 Idempotency, concurrency, and retries

No command operation defines an idempotency header, caller reference, ETag, version, conditional request, or operation-status lookup. The transaction webhook payload is the exception: it defines a deterministic `idempotency_key` composed of `card_transaction_uuid` and `transaction_state`, but this is subscriber-side webhook deduplication, not command idempotency.

Therefore:

- reads may use bounded retries with jitter;
- commands must not be blindly retried;
- a local idempotency key cannot be assumed to deduplicate upstream work;
- ambiguous command outcomes require read-back or operator reconciliation;
- creation/delivery/financial commands require a separately approved duplicate-prevention strategy;
- last-write-wins behavior is possible because no concurrency token is contracted.

### 2.8 Rate limits, observability, and availability

The contracts define no rate-limit headers, quotas, timeout guidance, SLO, maintenance behavior, correlation/request ID, bulk export, delta cursor, health endpoint, or webhook delivery retry policy. These are open integration requirements, not permission to choose arbitrary behavior.

### 2.9 OpenAPI quality caveats

- No operation has an `operationId`; generated client names will be tool-dependent.
- Many JSON request bodies are marked optional even when they contain required inner properties. Treat the body as operationally required for a mutation that needs input.
- Several success responses are schema-less or only `type: object`; examples can aid exploration but are not a stable schema.
- Some schemas mark a property both required and nullable.
- Status vocabulary is inconsistent across related campaign and card models.
- Coordinate fields are numbers in some APIs and strings in others.
- UUID fields are sometimes only `type: string` without `format: uuid`.
- The contracts do not define `additionalProperties`, so unknown-field behavior is unspecified.

## 3. Resource and identifier map

| Concept | Primary identifier(s) | Principal APIs | Notes |
|---|---|---|---|
| Marketer | `marketer_uuid`; legacy `business_uuid` | Distributors, Admin, Marketer, Card Distribution | The Admin/Marketer schemas include backend naming notes that map “Business” and “Marketer” differently. Do not equate a Marketer with a local Agency without an approved mCards mapping. |
| Distributor | `distributor_uuid`; legacy object `uuid` | Distributors, Admin, Marketer, Card Distribution | A Distributor belongs to or is visible under a Marketer in several read models. |
| Distributor card/program | `distributor_card_uuid`; sometimes `card_uuid` in nested status routes | Distributors, Cards, Currency, Payment, Admin, Marketer | Represents the card program/template, not a cardholder’s issued card. |
| Cardholder | `cardholder_uuid`; legacy object `uuid` | Distributors, Card Distribution, Payment | Contains PII. A remote cardholder is not a local admin identity. |
| Issued card | `cardholder_card_uuid`; nested routes sometimes use `card_uuid` | Distributors, Cards, Currency, Payment | A card instance held by one cardholder under a distributor card. Do not assume `card_uuid` is interchangeable without verification. |
| Transaction | `transaction_uuid`, `cardholder_card_transaction_uuid`, or `card_transaction_uuid` | Distributors, Cards, Currency, Webhooks | Identifier names and response shapes differ by API. Persist the identifier namespace/API with the value. |
| Currency | `currency_uuid` | Currency, Cards | Currency can be payment or nonpayment; a nonpayment currency may use mCards or the provider as balance system of record. |
| Currency provider | `currency_provider_uuid` | Currency | Includes an operations-account summary. |
| Payment gateway | `payment_gateway_uuid` | Payment, Cards | Gateway definition syndicated to distributor cards. |
| Payment account | `payment_account_uuid` | Payment, Cards | Belongs to a cardholder and may be available on multiple issued cards. |
| Feature | `feature_uuid` | Admin, Marketer, Distributors | Created/administered by Admin, syndicated/assigned by Marketer, bundled on distributor cards by Distributors. |
| Syndication | `syndication_uuid` | Admin, Marketer | Admin syndicates a feature to a business; Marketer manages downstream assignment. |
| Assignment | `assignment_uuid` | Marketer | Connects a syndication to a distributor and optionally selected cards. |
| Bundled feature | `bundled_feature_uuid` or `feature_bundle_entry_uuid` | Distributors | Card-specific instance; distinct from catalog `feature_uuid`. |
| Campaign | `card_campaign_uuid`; legacy `campaign_uuid` | Distributors, Card Distribution | Distributors v1 has two campaign component vocabularies; operation responses primarily use `dc_card_campaign`. |
| Campaign item | `campaign_item_uuid` | Distributors, Card Distribution | Recipient/delivery record and potential card/mCash grant. |
| Location | `location_uuid` | Distributors, Currency, Webhooks | Restrictions can also refer to group UUID, merchant trade name, MCC, or Google Place ID. |
| Terminal | `terminal_uuid`; network fields `terminal_id`, `merchant_id`, `acquirer_id` | Distributors | `terminal_id` is not the resource UUID. |
| Webhook | `webhook_uuid`; optional `originator_identifier` | Webhooks, Payment | Payment-account configuration stores event-specific webhook UUIDs. |
| Round-up configuration | `uuid` | Distributors | Cardholder-card rule targeting an opaque destination accounting position. |
| Round-up event | `uuid`; related `card_transaction_uuid` | Distributors | Clearing-time result with cent-denominated snapshots and lifecycle status. |

## 4. API boundaries and detailed models

### 4.1 Distributors API v1

**Declared base path:** `/api/distributors/v1`  
**Primary role:** Operational Distributor and card-program reads, analytics, limited cardholder/card administration, feature and styling configuration, campaigns, issuance, and round-ups.

This is the broadest contract and the main source for a Distributor Admin experience. It combines portfolio-level reads with sensitive mutations. Local product permissions and explicit mappings must narrow every call to the selected Distributor or distributor card.

#### Capability groups

| Group | Capabilities |
|---|---|
| Cardholders and card status | List/search/filter cardholders; show and patch profile; list their locations and transactions; enable or disable a nested card |
| Analytics | Distributor dashboard, distributed total, recent activity, transaction summary, top locations, per-card and per-cardholder statistics |
| Programs and presentation | List/show distributor cards; get/patch styling; upload mCash icon and splash screen |
| Features | Catalog reads; card feature list; bulk add; toggle assigned/bundled state; atomic reorder; remove |
| Campaigns | List/show/create; publish/unpublish; add/list recipients and location restrictions; campaign statistics |
| Issuance and delivery | Full-PII card issuance and single-recipient `send_card` |
| Locations and transactions | List/show/filter locations, terminals, cardholders, transactions, MCC categories, and round-up events |
| Round-ups | Program-level settings plus cardholder-card create/read/update/cancel configurations |
| Reference data | Marketers, Distributors, cards, merchant categories |

#### Principal read models

- `cardholder`: UUID, nullable first/last name, optional email/phone/joined/status, visible `cardholder_cards[]`, and optional lightweight stats.
- `cardholder_card`: UUID, optional last four, status `active|inactive|disabled`, optional activation time, and nested distributor-card summary.
- `transaction_response`: `transaction_uuid`, nullable amount, optional currency/status, occurrence time, cardholder, issued card, merchant, location/terminal fields, and optional `round_up_events`.
- `distributor`: UUID/name, nullable operations account, and nullable Marketer summary.
- `distributor_card`: UUID/title/image/status, styling, bundled feature entries, and available feature summaries.
- `location`: UUID/name/address/coordinates/contact/Google metadata; `location_detail` adds merchant categories, total terminal count, and a terminal preview.
- `terminal`: resource UUID plus ISO/acquirer identifiers, friendly name, location UUID, and timestamps.
- `pagination`: `page`, `per_page`, `count`, `total_count`.

#### Analytics response vocabulary

The contract exposes, depending on route:

- cards, cardholders, campaigns, active campaigns, total/redeemed budget, cards delivered, activations, and operations-account summary;
- distributed amount and transfer count over a required `from`/`to` window;
- transaction amount/count, currency, and distinct-cardholder count;
- total spend, growth percentages, transaction count, average amount, spend per cardholder, and activation rate;
- cardholder growth, revenue trend, spend categories, and top locations;
- library-wide volume/cardholder/campaign metrics.

The formulas, timezone, inclusion of pending/reversed transactions, comparison-window math, currency aggregation rules, and freshness are not defined. A product spec must define display labels and confirm each formula before presenting a metric as financial truth.

#### Cardholder update

`PATCH /cardholders/{cardholder_uuid}` requires a top-level `cardholder` object. Mutable fields are:

`first_name`, `last_name`, `email`, `address_line_1`, `address_line_2`, `city`, `state`, `postcode`, and `country`.

Phone, birthdate, status, and card state are not part of this patch contract.

#### Styling

Text styling accepts:

- `mcash_title`: nullable, maximum 64 characters;
- `gradient_start`, `gradient_middle`, `gradient_end`: nullable `#RRGGBB`;
- URL fields are returned in the same schema but have dedicated upload operations and should be treated as read-only in the JSON patch.

Uploads:

- mCash icon: PNG, JPEG, or WebP; maximum 5 MB;
- splash screen: PNG, JPEG, or WebP; exactly 1500×3248 pixels; maximum 15 MB.

Both uploads use multipart field `file`.

#### Features

The catalog exposes identity, display text, category, unrestricted flag, icon metadata, and banners. Card feature operations use two identities:

- `feature_uuid` selects a catalog feature;
- `bundled_feature_uuid` identifies its card-specific bundle/assignment.

Bulk add accepts `feature_uuids[]` and optional `bundled`. Reorder accepts the complete ordered `bundled_feature_uuids[]` and is described as atomic. The per-bundle patch toggles `bundled`; delete returns `204`. No idempotency or version precondition is defined, so a specification should preflight current state and read back after mutation.

#### Campaigns

The principal `dc_card_campaign` response includes:

- immutable-after-create `name`;
- status `published|unpublished`;
- item, delivered, and activated counts;
- total mCash and mCards-points amounts;
- restriction count and timestamps.

Create accepts `{ "card_campaign": { "name": "...", "location_restrictions": [...] } }`. Update only contracts a status toggle. Location restriction items carry `restriction_type`, `match_filter` (`allow|disallow`), and `value`.

Campaign-item creation is a bare JSON array whose item properties are not defined inline. The component `campaign_item` describes the response-side item, but using it as the create schema would be an inference. This must be resolved before implementing bulk delivery.

#### Card issuance

`POST /distributor_cards/{distributor_card_uuid}/issue_card` accepts:

- required cardholder first/last name, E.164 phone, email, birthdate, address, city, state, postcode, and country;
- optional `auto_activate` (default `true`);
- optional `mail_physical_card` (default `false`).

The contract says the person must be 18+ and returns a cardholder plus identity-verification results for `ofac_pep`, `registered_address`, and `prove`, each `passed|failed|not_run`. It documents `409` conflict but no caller idempotency field or operation lookup. It also does not define consent, KYC/KYB policy, fulfillment, retry, reconciliation, or how an existing cardholder is matched. Keep issuance gated until those requirements are approved.

#### Send-card delivery

`POST /distributor_cards/{distributor_card_uuid}/send_card` accepts a `recipient` with required first/last name and `delivery_method` (`sms|automatic_balance_update`), optional phone/email, and optional non-negative `mcash_amount`. It returns a `campaign_item`.

The body itself is marked optional, no rule selects which contact field is required for each delivery method, and no caller reference or duplicate-prevention key is defined. Treat this as an at-most-one-attempt, reconciled command if it is ever enabled.

#### Round-ups

Program settings contain status `active|inactive`, a decimal-string fee percentage, and an optional revenue-account UUID. A cardholder-card configuration contains:

- status `active|disabled`;
- mode `to_next_dollar|to_next_five|custom`;
- custom increment and collection cap in cents;
- amount collected to date in cents;
- opaque destination-account UUID;
- optional MCC scope with mode `include|exclude` and merchant-category keys.

Round-up events snapshot original, rounded, round-up, fee, and net-destination cents; payment-account funding contributions; destination/revenue accounts; and status `pending|held|paid_out|failed|reversed|cancelled`. Failure reasons are `insufficient_funds`, `incremental_auth_declined`, `cap_exhausted`, `config_disabled`, or `distributor_card_inactive`.

The create route documents `409`, likely for a conflicting configuration, but does not define the uniqueness key. `DELETE` is described as cancel and returns `204`; do not interpret it as erasing historical financial evidence.

#### Distributors-specific gaps

- Flat and nested dashboard routes overlap, and one nested distributed route has no response schema.
- Card/campaign/location status vocabulary is incomplete or inconsistent.
- Campaign item and campaign restriction list/create success bodies are schema-less.
- `include` is mostly unconstrained; only transaction `include=round_up_events` is enumerated.
- Card enable/disable uses `{card_uuid}` while most issued-card routes use `cardholder_card_uuid`.
- The feature catalog lacks a contracted entitlement or availability reason.
- Metrics lack formulas and currency aggregation semantics.

### 4.2 Webhooks API v2

**Declared base path:** `/api/webhook`  
**Primary role:** Register, list, show, update, and delete outbound webhook subscriptions and discover supported event types.

#### Registration model

Create requires:

- `webhook_url`;
- `webhook_name`;
- `webhook_event_type`;
- `basic_auth_username`;
- `basic_auth_secret`;
- `hmac_secret`.

It optionally accepts `originator_identifier` and status `active|inactive`. Update requires all of those fields, including originator identifier and status, even though its `webhook_event_type` field has no enum.

Create enumerates:

`location`, `transaction`, `claimed_offer`, `payment.hold`, `payment.capture`, `payment.release_hold`, `payment.hold_and_capture`, and `payment.get_balance`.

The `supported_event_types` endpoint should be treated as runtime discovery because entitlements may narrow this catalog.

#### Delivery components

The file defines a transaction delivery shape with:

- `webhook_event_type`;
- deterministic subscriber deduplication key `<card_transaction_uuid>:<transaction_state>`;
- transaction amount/currency/timestamps/card UUID;
- merchant and location;
- state `authorized|cleared|cancelled|declined|reversed`.

It separately defines `claimed_offer_event`, including transaction/card/location, claimed-offer state `hold|hold_release|clear`, and offer snapshots. It also defines `hold_funds_response` and `capture_funds_response` component schemas with status/timestamps, numeric operation ID, external reference, and FX conversion rate.

These components are not connected to OpenAPI `callbacks`, `webhooks`, or subscription-operation responses. The file does not contract:

- the full envelope for every event type;
- request payloads for payment events;
- required subscriber response status/body;
- HMAC algorithm, canonical bytes, signature header, timestamp, or replay window;
- Basic Auth/HMAC combination rules;
- delivery timeout, retries, ordering, concurrency, disabling, or dead-letter behavior;
- secret rotation or whether old/new secrets overlap.

A webhook consumer specification must obtain those details before implementation. Payload processing should be durable, deduplicated, signature-verified once the algorithm is confirmed, and independent of delivery order.

#### Webhooks-specific gaps

CRUD success responses are examples without schemas. Examples show secrets masked in responses, but masking is not a schema guarantee. Delete returns `200`, not `204`. Event entitlement failures may use `403`.

### 4.3 Admin API v1

**Declared base path:** `/api/admin_api/v1`  
**Primary role:** Platform-level feature creation, metadata/images, distribution policy, syndication, and reference-data lookup.

#### Feature model

Create requires:

- `marketer_uuid`, `type`, `subtype`;
- `display_title`, `category`, `status`;
- `offer_type`.

Optional properties include subtitle/description, sort order, unrestricted flag, display configuration, distribution and assignment modes, info/external/redirect URLs, `url`, `webkit_url`, FM-token inclusion, SSO audience, and free-money flag. Patch supports the mutable subset and does not include marketer, type, or subtype.

Most categorical fields are plain strings without enums. Specifications must not invent allowed values for `type`, `subtype`, `category`, `status`, `distribution_mode`, `marketer_assignment_mode`, `display_icon_to_use`, or `offer_type`.

#### Images and banners

The API can upload display icon, secondary display icon, feature campaign image, and banner images. The shared upload schema says PNG/JPEG/GIF and maximum 5 MB, but is defined as a raw binary multipart schema rather than an object with a named form field. Confirm the multipart field name before implementation.

Banner images can be listed and deleted. Other uploaded image operations have no contracted delete/reset route.

#### Distribution and syndication

- Distribution update requires `distribution_mode` and `marketer_assignment_mode`.
- Syndication create requires `business_uuid` and optionally `assignment_mode`.
- Syndication patch accepts `assignment_mode` and `status`.
- Delete returns `204`.

The use of `business_uuid` alongside Marketer-oriented models is a provider naming boundary. Do not derive this ID from a local organization name or another UUID type.

#### Reference data

Paginated reference routes list Marketers, Distributors, and distributor cards. Filters support Marketer, Distributor, search, page, and page size as applicable. These are discovery/support views, not proof that a local actor may administer the returned resources.

#### Admin-specific gaps

The contract does not define admin role names, approval workflow, uniqueness rules, feature lifecycle transitions, asset dimension requirements, syndication cardinality, or categorical enums. Most mutation bodies are marked optional despite required inner properties.

### 4.4 Marketer API v1

**Declared base path:** `/api/marketer_api/v1`  
**Primary role:** Read feature syndications and assign syndicated features to Distributors and their cards.

#### Distribution chain

```text
Admin feature
  → Admin syndication to business
  → Marketer assignment to distributor
  → assignment card selection/bundling
  → Distributor card feature bundle
```

The Marketer API lists features and syndications; creates/lists/updates/deletes Distributor assignments; lists the cards for an assignment; returns an assignment summary; and updates syndication settings.

Assignment create requires `distributor_uuid` and optionally `card_assignment_mode`. Patch changes `card_assignment_mode`. Syndication settings require `assignment_mode`. These mode values are not enumerated, although examples show `selected_distributors` and `selected_cards`.

Assignment-card endpoints are read-only in this contract. There is no explicit Marketer endpoint to add or remove an individual card, so any workflow that claims selected-card mutation needs provider clarification.

#### Marketer models

- `marketer_feature`: display metadata, status/type, distribution configuration, Marketer UUID, and timestamps.
- `marketer_syndication`: feature/business relationship, assignment mode, status, and timestamps.
- `marketer_assignment`: syndication/Distributor relationship, card-assignment mode, status, and timestamps.
- `marketer_assignment_summary`: total and bundled card counts.
- `marketer_assignment_card`: distributor-card UUID/name, order, and status.

#### Marketer-specific gaps

Only `401` is consistently documented on most operations; absence of `403`, `404`, or `422` must not be interpreted as impossibility. The contract does not define Marketer scoping rules, assignment-mode enums, card-selection mutation, duplicate handling, or concurrency control.

### 4.5 Currency API v2

**Declared base path:** `/api/currency`  
**Primary role:** Currency/provider discovery, card balances and transactions, currency-to-card associations, balance mutation/conversion, and location restrictions.

#### Currency and provider models

A currency contains UUID, name, optional icon, status `active|inactive`, type `payment|nonpayment`, and optional balance operating mode:

- `mcards_system_of_record`;
- `currency_provider_system_of_record`.

A provider contains UUID/name and an operations account with status, available balance, and current balance. A card balance contains currency UUID, available balance, and optional current balance.

The contract does not expose currency or provider creation/update endpoints.

#### Balance operations

| Operation | Contracted body |
|---|---|
| Convert | Required `converted_amount`; for provider-SOR mode, optional fields described as required set-to available/current values; for mCards-SOR mode, optional fields described as required increment available/current values |
| Increment | Required available/current increments and related `card_transaction_uuid` |
| Update | Required absolute available/current values |

The convert schema expresses mode-dependent requirements only in descriptions, not with `oneOf`. It does not define source currency, conversion direction, rounding, FX quotation, duplicate semantics, or reversal.

Balance commands are unsafe for automatic retry. They require approved authority, separation of duties, local command intent/audit, a duplicate-prevention contract, post-command reconciliation, and provider-confirmed ledger semantics.

#### Location restrictions

Append accepts `location_restrictions[]` with:

- type `location_restriction|location_group_restriction|merchant_trade_name_restriction|mcc_restriction|google_place_id_restriction`;
- `match_filter` `allow|disallow`, default `allow`;
- required `value`;
- `identifier_type` `uuid|originator_identifier|namespace`, default `uuid`, applicable to location/group restrictions.

Update can change only `match_filter` and `value`; it cannot contractually change restriction type or identifier type. Delete returns the removed restriction in a `200` envelope rather than `204`.

The precedence and combination semantics of allow/disallow rules are not defined. A product spec must confirm whether multiple restrictions are ORed/ANDed and how allowlists interact with denylists.

#### Currency-specific gaps

- No currency write/provisioning contract.
- No list filter by Distributor or provider.
- Transaction coordinates are strings in the Currency transaction schema.
- No external reference/idempotency for financial mutations.
- No precision, overdraft, negative-balance, or atomicity rules.
- No restriction-validation schema despite documented `422`.

### 4.6 Payment API v2

**Declared base path:** `/api/payments`  
**Primary role:** Discover payment gateways and create/read/update payment accounts.

#### Gateway model

A payment gateway has UUID/name, optional category/onboarding URL/icon, status `active|inactive`, syndicated distributor cards, and optional operations-account balances. The operation summary for gateway listing incorrectly says “Get currency providers”; the path and schema clearly describe payment gateways.

#### Payment account model

A payment account includes UUID, title, optional subtitle/icon, status, event-specific webhook UUIDs, owning cardholder summary, the issued card through which it was created, and all issued cards on which it is available.

Create is nested under a `cardholder_card_uuid` and requires `payment_gateway_uuid`. It optionally accepts title/subtitle/status/icon and webhook UUIDs for:

- capture funds;
- get balance;
- hold and capture;
- hold funds;
- release funds.

Update can change only title, subtitle, status, and icon. The contract exposes no delete/detach route and no update route for webhook bindings.

#### Payment-specific gaps

- Payment account status is an unconstrained string.
- No onboarding completion/callback contract is linked from `payment_gateway_onboarding_url`.
- No proof is defined that a supplied webhook UUID has the correct event type and entitlement.
- No sensitive linked-account creation payload is defined; this API appears to associate an mCards account with a gateway rather than collect bank credentials directly.
- Operations-account balances are integers here but floats elsewhere.

### 4.7 Card Distribution API v1

**Declared paths:** mixed unversioned `/api/...` and Cards `/api/cards/v1/...`  
**Primary role:** Legacy/aggregate program distribution functions plus a duplicated subset of Cards reads.

#### Legacy operations

The unversioned portion can:

- create a billing entity;
- list businesses/Marketers, campaigns, cardholders, issued cards, and Distributors;
- create a campaign item;
- enable or disable a card.

These operations are weakly specified. Several `200` responses have no schema; others are generic objects or examples. Cardholder filters use `status`, `from_date`, `to_date`, and `search_text`. Campaign item delivery supports contact/address fields, title/message, delivery method, balance attributes, and scheduled delivery options.

The billing-entity schema contains optional originator identifier, name, nested address, status, and timestamps. Its `uuid` description incorrectly calls it a cardholder UUID. Address reuse/deduplication is described in the source but no matching or conflict behavior is contracted.

#### Embedded Cards operations

The other ten operations expose distributor cards, issued cards, transactions, payment accounts, payment-account transactions, and linked-bank transactions. All ten overlap the dedicated Cards API; the remaining nine are the legacy operations described above, including the legacy Distributor list.

#### Card Distribution-specific gaps

- The file advertises `https://mcards.com`, unlike most supplied contracts.
- It mixes legacy and versioned domains in one file.
- Legacy list envelopes and mutation results are mostly unspecified.
- `balances_attributes.value` has a type/example conflict.
- Legacy `card_uuid` and modern `cardholder_card_uuid` are not explicitly mapped.
- The meaning of “Business,” “Program,” “Marketer,” and “Distributor” varies between descriptions and model names.

Prefer the dedicated Distributors, Cards, Currency, and Payment contracts for new read integrations when they cover the need. Use legacy operations only after a contract test and an explicit reason is recorded.

### 4.8 Cards API v1

**Declared base path:** `/api/cards/v1`  
**Primary role:** Read-only distributor cards, issued cards, card transactions, payment accounts, payment-account transactions, and linked-bank transactions.

#### Read hierarchy

```text
distributor_card
  → cardholder_card
      → cardholder_card_transaction
      → payment_account
          → payment_account_transaction
          → linked_bank_account_transaction
```

Principal models:

- `distributor_card`: UUID, title, optional image URL;
- `cards_v1_cardholder_card`: issued-card UUID, optional distributor-card UUID/title/image, creation time, and locked flag;
- `cardholder_card_transaction`: UUID, title/icon, amount, timestamps, merchant, location, and payment-account allocations;
- `payment_account_summary`: UUID, type `mcards_payment_currency|partner_payment_currency|payment_gateway`, and the matching type-specific detail;
- `payment_account_transaction`: UUID, payment-account/card-transaction references, amount, and timestamps;
- `linked_bank_account_transaction`: upstream transaction ID, amount/currency/dates, merchant/category, pending/type, and coarse location.

Transaction and linked-bank lists accept page/page size, `start_date`, `end_date`, `updated_since`, and constrained creation-time sort. The contract does not state whether date filters apply to creation, authorization, posting, or update time.

#### Cards-specific gaps

- The declared server is `https://mcards.com`.
- No cardholder identity/PII is returned by these routes.
- No card lifecycle mutations are provided.
- Payment-account detail does not expose all fields returned by Payment API v2.
- Some operations return an envelope while transaction detail directly returns the component schema.
- No stable snapshot/cursor guarantee exists for pagination during concurrent updates.

## 5. Cross-API workflows for future specifications

### 5.1 Map and validate a Distributor

```text
Authorize local platform operator
  → select explicit mCards connection/environment
  → discover/read distributor_uuid
  → discover/read distributor_card_uuid values
  → optionally discover currency_uuid and payment gateway/account references
  → record connection-scoped external mappings
  → require human confirmation of the business association
  → activate mapping
```

Search results, names, email addresses, and nested visibility must not replace durable explicit mappings.

### 5.2 Read a Distributor dashboard

1. Authorize the local actor against the selected local Distributor.
2. Resolve its active connection and `distributor_uuid`.
3. Use flat dashboard routes with explicit Distributor/card filters or nested routes as verified.
4. Fetch cardholders, cards, locations, and transactions with the narrowest scope.
5. Normalize provider responses into PII-minimized local DTOs.
6. Label metric definition, currency, window, and fetched-at time.
7. Expose degraded state; do not replace failed live data with unlabeled stale values.

### 5.3 Publish a feature through the hierarchy

1. Admin creates and configures the feature and assets.
2. Admin configures distribution and syndicates it to the correct business.
3. Marketer creates a Distributor assignment and selects the supported assignment mode.
4. Distributor reads the feature catalog/availability and adds it to a distributor card.
5. Distributor toggles bundle state and orders bundled-feature UUIDs.
6. Every mutation is audited and followed by read-back.

The APIs do not supply one end-to-end transaction. Partial completion and reconciliation must be designed explicitly.

### 5.4 Configure a payment account and webhooks

1. Discover an entitled active gateway and confirm its distributor-card syndication.
2. Discover supported webhook event types.
3. Register the required event-specific webhooks and securely store their UUIDs and rotation state.
4. Complete any separately documented gateway onboarding.
5. Create the payment account under the issued card with the gateway and webhook UUIDs.
6. Read back the account and verify availability across intended cards.

This workflow remains incomplete until webhook signing/delivery and gateway onboarding contracts are approved.

### 5.5 Synchronize transactions

Use the API whose identifier and response shape match the product need:

- Distributors for rich portfolio/cardholder/location views and round-up events;
- Cards for issued-card/payment-account allocation and linked-bank detail;
- Currency only when the Currency library’s card transaction projection is specifically needed;
- Webhooks for low-latency notification, followed by an authoritative read when possible.

Persist source API, connection, resource kind, and identifier together. Deduplicate webhook state transitions by the contracted webhook idempotency key. Use overlap windows for polling because ordering and late updates are not guaranteed.

### 5.6 Execute a sensitive command

Sensitive commands include card issuance, send-card delivery, balance convert/increment/update, payment-account creation, campaign recipient creation, card status changes, and round-up mutations.

Every dependent specification must define:

- local permission and organization scope;
- compliance/consent and PII handling;
- preflight and confirmation;
- immutable command intent and redacted request audit;
- duplicate-prevention and retry classification;
- timeout/ambiguous-outcome behavior;
- authoritative read-back and reconciliation;
- support escalation and compensating action;
- feature flag and rollout cohort.

An mCards `POST`, `PUT`, `PATCH`, or `DELETE` is not by itself a safe command contract.

## 6. Contract gaps that block strong specifications

The following questions should be answered by mCards or by dated UAT contract tests before dependent capabilities are committed:

1. What exact `Authorization` header value and credential lifecycle apply to each API?
2. Which base URLs are valid for staging, UAT, and production, and are all eight contracts environment-equivalent?
3. What roles/libraries/entitlements scope each credential and resource?
4. What rate limits, timeouts, request IDs, and availability targets apply?
5. What are the canonical structured error envelopes and error codes?
6. Which write operations support idempotency, external references, read-after-timeout lookup, or replay?
7. What are the minor-unit, precision, currency, sign, and rounding semantics for every amount?
8. How are dashboard and analytics metrics calculated, windowed, and currency-normalized?
9. What status values and transitions are legal for cards, campaigns, features, accounts, and deliveries?
10. What are the webhook HMAC algorithm/header/canonicalization/replay rules and delivery retry/order guarantees?
11. What are the full request/response schemas for each payment webhook event?
12. How are `transaction_uuid`, `cardholder_card_transaction_uuid`, and `card_transaction_uuid` related?
13. Does nested `{card_uuid}` always equal a `cardholder_card_uuid`?
14. What is the intended relationship between Business, Marketer, Distributor, Program, and local Agency?
15. What are campaign-item create fields, duplicate rules, scheduling semantics, and delivery lookup?
16. What are restriction composition/precedence rules?
17. How are existing cardholders matched during issuance, and how is duplicate issuance prevented?
18. What onboarding and lifecycle APIs exist for payment gateways/accounts beyond this contract?
19. Are the legacy Card Distribution operations supported for new integrations, and what is their deprecation plan?
20. What compatibility and notice policy applies when the Swagger files change?

## 7. Checklist for a spec that depends on mCards

A dependent specification is not complete until it records:

- source API, version, operation, and source snapshot date/hash;
- configured environment and approved connection;
- local actor permission and organization/mapping resolution;
- exact path/query/body contract and local validation;
- normalized response DTO and PII classification;
- provider/local system-of-record ownership for every field;
- pagination, filtering, sort, timezone, and freshness behavior;
- money units and currency semantics;
- documented and locally normalized errors;
- retry/idempotency/reconciliation rules;
- audit/redaction/observability requirements;
- contract tests using non-production fixtures;
- feature flag, rollout gate, and failure/degraded UX;
- every inference or open question that remains.

## 8. Endpoint inventory

The inventory below is mechanically normalized from the July 23, 2026 Swagger snapshot. It preserves the source’s required markers, enums, defaults, success shapes, and documented non-2xx statuses. “Object” or a bare status means the source does not provide a more specific schema.

### Distributors API v1


#### Card Status

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `PUT` | `/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/disable` | Disable (deactivate) a card | `cardholder_uuid*` path string; `card_uuid*` path string | `200` object | `404`; `403`; `401` |
| `PUT` | `/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/enable` | Enable (activate) a card | `cardholder_uuid*` path string; `card_uuid*` path string | `200` object | `404`; `403`; `401` |

#### Cardholders

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/cardholders` | List cardholders | `page` query integer default `1`; `per_page` query integer default `40`; `search` query string; `distributor_uuid` query string/uuid; `distributor_card_uuid` query string/uuid; `marketer_uuid` query string/uuid; `status` query string (inactive/active/removed); `joined_from` query string/date-time; `joined_to` query string/date-time; `location_uuid` query string/uuid; `include_stats` query boolean default `False`; `sort` query string | `200` {`cardholders*`:array[cardholder], `pagination*`:pagination} | `400`; `403`; `401` |
| `GET` | `/api/distributors/v1/cardholders/{cardholder_uuid}/locations` | List distinct locations a cardholder has transacted at | `cardholder_uuid*` path string/uuid; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`locations*`:array[location_summary], `pagination*`:pagination} | `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/cardholders/{cardholder_uuid}` | Show a single cardholder | `cardholder_uuid*` path string; `include_stats` query boolean default `False`; `include` query string | `200` cardholder | `404`; `403`; `401` |
| `PATCH` | `/api/distributors/v1/cardholders/{cardholder_uuid}` | Update a cardholder's profile | `cardholder_uuid*` path string; body (required): application/json {`cardholder*`:object} | `200` cardholder | `404`; `422`; `403`; `401` |
| `GET` | `/api/distributors/v1/cardholders/{cardholder_uuid}/stats/overview` | Per-cardholder overview stats | `cardholder_uuid*` path string; `distributor_uuid` query string/uuid; `period` query string (day/week/month/quarter/year/all) default `month` | `200` {`overview*`:cardholder_overview} | `404`; `400`; `403`; `401` |
| `GET` | `/api/distributors/v1/cardholders/{cardholder_uuid}/stats/spend_categories` | Per-cardholder spend by category | `cardholder_uuid*` path string; `distributor_uuid` query string/uuid; `period` query string (day/week/month/quarter/year/all) default `month` | `200` {`spend_categories*`:array[spend_category_bucket]} | `404`; `400`; `403`; `401` |
| `GET` | `/api/distributors/v1/cardholders/{cardholder_uuid}/stats/spending_trend` | Per-cardholder spending trend | `cardholder_uuid*` path string; `distributor_uuid` query string/uuid; `months` query integer default `6` | `200` {`spending_trend*`:array[cardholder_spending_trend_bucket]} | `404`; `400`; `403`; `401` |
| `GET` | `/api/distributors/v1/cardholders/{cardholder_uuid}/transactions` | List transactions for a cardholder | `cardholder_uuid*` path string/uuid; `distributor_uuid` query string/uuid; `marketer_uuid` query string/uuid; `distributor_card_uuid` query string/uuid; `location_uuid` query string/uuid; `mcc` query string; `merchant_category` query string; `status` query string; `from` query string/date-time; `to` query string/date-time; `sort` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`transactions*`:array[transaction_response], `pagination*`:pagination} | `404`; `403`; `401` |

#### Dashboard

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/dashboard/distributed` | Windowed total distributed (flat route) | `distributor_uuid` query string; `from*` query string; `to*` query string | `200` {`distributed*`:object} | `400`; `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/distributors/{distributor_uuid}/dashboard/distributed` | Windowed total distributed (nested route — backward compatible) | `distributor_uuid*` path string; `from*` query string; `to*` query string | `200` | `404` |
| `GET` | `/api/distributors/v1/dashboard/recent_activity` | Recent activity feed (flat route) | `distributor_uuid` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`recent_activity*`:array[object], `pagination*`:object} | `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/dashboard/stats` | Dashboard statistics (flat route) | `distributor_uuid` query string; `period` query string (all/day/week/month/year) default `all` | `200` {`dashboard_stats*`:object} | `404`; `400`; `403`; `401` |
| `GET` | `/api/distributors/v1/distributors/{distributor_uuid}/dashboard/recent_activity` | Recent activity feed | `distributor_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`recent_activity*`:array[object], `pagination*`:object} | `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/distributors/{distributor_uuid}/dashboard/stats` | Dashboard statistics | `distributor_uuid*` path string; `period` query string (all/day/week/month/year) default `all`; `from` query string/date-time; `to` query string/date-time | `200` {`dashboard_stats*`:object} | `400`; `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/dashboard/top_locations` | Top locations by spend or transaction count | `distributor_uuid` query string/uuid; `distributor_card_uuid` query string/uuid; `period` query string (day/week/month/quarter/year/all) default `month`; `from` query string/date; `to` query string/date; `limit` query integer default `10`; `order_by` query string (spend/count) default `spend` | `200` | `403`; `400` |
| `GET` | `/api/distributors/v1/dashboard/transactions_summary` | Windowed transactions summary | `distributor_uuid` query string/uuid; `distributor_card_uuid` query string/uuid; `period` query string (day/week/month/quarter/year/all) default `all`; `from` query string/date; `to` query string/date | `200` {`summary*`:object, `window*`:object} | `400`; `403`; `401` |

#### Dashboard Stats

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/cardholder_growth` | Cardholder growth | `distributor_card_uuid*` path string; `months` query integer default `6` | `200` {`cardholder_growth*`:array[object]} | `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/overview` | Dashboard overview stats | `distributor_card_uuid*` path string; `period` query string (all/day/week/month/quarter/year) default `month`; `from` query string/date-time; `to` query string/date-time | `200` {`overview*`:object} | `400`; `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/revenue_trend` | Revenue trend | `distributor_card_uuid*` path string; `months` query integer default `6` | `200` {`revenue_trend*`:array[object]} | `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/spend_categories` | Spend by category | `distributor_card_uuid*` path string; `period` query string (all/day/week/month/quarter/year) default `month`; `from` query string/date-time; `to` query string/date-time | `200` {`spend_categories*`:array[object]} | `400`; `404`; `403`; `401` |

#### Campaign Items

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns/{card_campaign_uuid}/campaign_items` | List campaign items for a card campaign | `distributor_card_uuid*` path string; `card_campaign_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `40` | `200` | `404`; `403`; `401` |
| `POST` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns/{card_campaign_uuid}/campaign_items` | Create campaign items (bare-array body) | `distributor_card_uuid*` path string; `card_campaign_uuid*` path string; body (optional): application/json array[object] | `201` | `422`; `404`; `403`; `401` |

#### Card Campaigns

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns` | List card campaigns for a distributor card | `distributor_card_uuid*` path string; `status` query string (published/unpublished); `search` query string; `page` query integer default `1`; `per_page` query integer default `40` | `200` {`card_campaigns*`:array[dc_card_campaign], `pagination*`:pagination} | `404`; `403`; `401` |
| `POST` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns` | Create a card campaign | `distributor_card_uuid*` path string; body (optional): application/json {`card_campaign`:object} | `201` {`card_campaign*`:dc_card_campaign} | `422`; `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns/{card_campaign_uuid}/location_restrictions` | List location_restrictions for a card campaign | `distributor_card_uuid*` path string; `card_campaign_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `40` | `200` | `404`; `403`; `401` |
| `POST` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns/{card_campaign_uuid}/location_restrictions` | Append location_restrictions to a card campaign | `distributor_card_uuid*` path string; `card_campaign_uuid*` path string; body (optional): application/json {`location_restrictions*`:array[object]} | `201` | `422`; `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns/{card_campaign_uuid}` | Get a card campaign | `distributor_card_uuid*` path string; `card_campaign_uuid*` path string | `200` {`card_campaign*`:dc_card_campaign} | `404`; `403`; `401` |
| `PUT` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/card_campaigns/{card_campaign_uuid}` | Update a card campaign (status toggle) | `distributor_card_uuid*` path string; `card_campaign_uuid*` path string; body (optional): application/json {`card_campaign*`:object} | `200` {`card_campaign*`:dc_card_campaign} | `422` {`errors`:array[object]}; `404`; `403`; `401` |

#### Distributor Cards

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/distributor_cards` | List distributor cards | `page` query integer default `1`; `per_page` query integer default `20` | `200` {`distributor_cards*`:array[distributor_card], `pagination*`:pagination} | `403`; `401` |
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}` | Get distributor card | `distributor_card_uuid*` path string | `200` {`distributor_card*`:distributor_card} | `404`; `403`; `401` |

#### Features & Styling

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `POST` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling/mcash_icon` | Upload mCash currency icon | `distributor_card_uuid*` path string; body (required): multipart/form-data mcash_icon_upload | `200` mcash_icon_upload_response | `400`; `401`; `404`; `403` |
| `POST` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling/splash_screen_image` | Upload splash screen image | `distributor_card_uuid*` path string; body (required): multipart/form-data splash_screen_image_upload | `200` splash_screen_image_response | `400`; `401`; `403`; `404` |
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling` | Get card styling | `distributor_card_uuid*` path string | `200` {`styling*`:distributor_card_styling} | `404`; `403`; `401` |
| `PATCH` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/styling` | Update card styling (text fields) | `distributor_card_uuid*` path string; body (optional): application/json distributor_card_styling | `200` {`styling*`:distributor_card_styling} | `400`; `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features` | List per-card features | `distributor_card_uuid*` path string; `filter` query string; `category` query string; `search` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`card_features*`:array[object], `pagination*`:object} | `404`; `403`; `401` |
| `POST` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features` | Bulk-add features to a card | `distributor_card_uuid*` path string; body (optional): application/json {`feature_uuids`:array[string], `bundled`:boolean} | `200` {`results`:array[object]} | `422`; `403`; `401` |
| `PATCH` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features/{bundled_feature_uuid}` | Toggle a feature bundle between assigned and bundled | `distributor_card_uuid*` path string; `bundled_feature_uuid*` path string; body (optional): application/json {`bundled`:boolean} | `200` | `404`; `403`; `401` |
| `DELETE` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features/{bundled_feature_uuid}` | Remove a feature bundle | `distributor_card_uuid*` path string; `bundled_feature_uuid*` path string | `204` | `404`; `403`; `401` |
| `PATCH` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/features/order` | Atomic reorder of card features | `distributor_card_uuid*` path string; body (optional): application/json {`bundled_feature_uuids`:array[string]} | `200` | `422`; `403`; `401` |

#### Stats

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/stats/campaigns` | Campaign stats for a distributor card | `distributor_card_uuid*` path string; `from` query string/date-time; `to` query string/date-time | `200` | `400`; `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/stats/overview` | Library-wide overview stats | `period` query string (day/week/month/quarter/year/all) default `all`; `distributor_uuid` query string/uuid; `marketer_uuid` query string/uuid | `200` {`total_volume*`:number/float, `total_transactions*`:integer, `total_cardholders*`:integer, `active_distributor_cards_count*`:integer, `avg_transaction_amount*`:number/float, `today_transactions*`:integer, `today_volume*`:number/float, `active_campaigns_count*`:integer, `delivered_count*`:integer, `activated_count*`:integer} | `400`; `404`; `403`; `401` |

#### Distributors

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/distributors` | Get distributors | `page` query integer default `1`; `per_page` query integer default `20` | `200` {`distributors*`:array[distributor], `pagination*`:pagination} | `403`; `401` |
| `GET` | `/api/distributors/v1/distributors/{distributor_uuid}` | Get a distributor | `distributor_uuid*` path string | `200` {`distributor_uuid*`:string, `distributor_name*`:string, `distributor_operations_account*`:operations_account} | `404`; `403`; `401` |

#### Feature Catalog

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/features` | List features (catalog) | `unrestricted_only` query boolean; `category` query string; `search` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`features*`:array[object], `pagination*`:object} | `403`; `401` |
| `GET` | `/api/distributors/v1/features/{feature_uuid}` | Feature detail (catalog) | `feature_uuid*` path string | `200` {`feature*`:object} | `404`; `403`; `401` |

#### Issue Card

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `POST` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/issue_card` | Issue a card with full cardholder PII and identity verification | `distributor_card_uuid*` path string; body (optional): application/json issue_card_request | `201` issue_card_success | `422`; `409`; `400`; `404`; `403`; `401` |

#### Locations

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/locations/{location_uuid}/cardholders` | Cardholders who transacted at a location | `location_uuid*` path string/uuid; `search` query string; `from` query string/date-time; `to` query string/date-time; `sort` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` | `404`; `403`; `401` |
| `GET` | `/api/distributors/v1/locations` | List locations | `search` query string; `mcc` query string; `merchant_category` query string; `distributor_uuid` query string/uuid; `marketer_uuid` query string/uuid; `distributor_card_uuid` query string/uuid; `cardholder_uuid` query string/uuid; `from` query string/date-time; `to` query string/date-time; `sort` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`locations*`:array[location], `pagination*`:pagination} | `400`; `403`; `401` |
| `GET` | `/api/distributors/v1/locations/{location_uuid}` | Show a location | `location_uuid*` path string/uuid | `200` {`location*`:location_detail} | `404`; `401` |
| `GET` | `/api/distributors/v1/locations/{location_uuid}/transactions` | Transactions at a single location | `location_uuid*` path string/uuid; `cardholder_uuid` query string/uuid; `distributor_card_uuid` query string/uuid; `marketer_uuid` query string/uuid; `distributor_uuid` query string/uuid; `mcc` query string; `merchant_category` query string; `status` query string; `from` query string/date-time; `to` query string/date-time; `sort` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`transactions*`:array[transaction_response], `pagination*`:pagination} | `404`; `403` |

#### Location Stats

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/locations/{location_uuid}/stats/overview` | Per-location overview stats | `location_uuid*` path string/uuid; `period` query string (day/week/month/quarter/year/all) | `200` {`total_volume`:number, `total_transactions`:integer, `total_cardholders`:integer, `avg_transaction_amount`:number, `visit_frequency`:number, `last_transaction_at`:string} | `400`; `404`; `401` |
| `GET` | `/api/distributors/v1/locations/{location_uuid}/stats/top_categories` | Per-location spend by friendly category | `location_uuid*` path string/uuid; `period` query string (day/week/month/quarter/year/all) default `all` | `200` {`top_categories*`:array[spend_category_bucket]} | `404`; `400`; `403` |

#### Locations, Terminals

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/locations/{location_uuid}/terminals` | Terminals at a single location | `location_uuid*` path string/uuid; `acquirer_id` query string; `merchant_id` query string; `sort` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`terminals*`:array[terminal], `pagination*`:pagination} | `400`; `404`; `401` |

#### Marketers

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/marketers` | List marketers | `page` query integer default `1`; `per_page` query integer default `20`; `search` query string; `sort` query string | `200` {`marketers*`:array[marketer], `pagination*`:pagination} | `400`; `403`; `401` |
| `GET` | `/api/distributors/v1/marketers/{marketer_uuid}` | Get a marketer | `marketer_uuid*` path string | `200` {`marketer*`:marketer} | `404`; `403`; `401` |

#### Merchant Categories

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/merchant_categories` | List merchant categories | `page` query integer; `per_page` query integer | `200` {`categories*`:array[merchant_category], `pagination*`:pagination} | `401` |

#### Round-Up Configurations

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/round_up_configurations` | List round-up configurations for a cardholder card | `cardholder_uuid*` path string; `card_uuid*` path string | `200` {`round_up_configurations*`:array[round_up_configuration]} | `404`; `403`; `401` |
| `POST` | `/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/round_up_configurations` | Create a round-up configuration | `cardholder_uuid*` path string; `card_uuid*` path string; body (optional): application/json round_up_configuration_create_request | `201` {`round_up_configuration*`:round_up_configuration} | `422`; `409`; `403`; `401` |
| `GET` | `/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/round_up_configurations/{uuid}` | Fetch a round-up configuration | `cardholder_uuid*` path string; `card_uuid*` path string; `uuid*` path string | `200` {`round_up_configuration*`:round_up_configuration} | `404`; `403`; `401` |
| `PUT` | `/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/round_up_configurations/{uuid}` | Update a round-up configuration | `cardholder_uuid*` path string; `card_uuid*` path string; `uuid*` path string; body (optional): application/json round_up_configuration_update_request | `200` {`round_up_configuration*`:round_up_configuration} | `422`; `403`; `401` |
| `DELETE` | `/api/distributors/v1/cardholders/{cardholder_uuid}/cards/{card_uuid}/round_up_configurations/{uuid}` | Cancel a round-up configuration | `cardholder_uuid*` path string; `card_uuid*` path string; `uuid*` path string | `204` | `403`; `401` |

#### Round-Up Settings

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/round_up_settings` | Read distributor-card round-up settings | `distributor_card_uuid*` path string | `200` {`round_up_setting*`:round_up_setting} | `404`; `403`; `401` |
| `PUT` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/round_up_settings` | Update distributor-card round-up settings | `distributor_card_uuid*` path string; body (optional): application/json round_up_setting_update_request | `200` {`round_up_setting*`:round_up_setting} | `422`; `403`; `401` |

#### Send Card

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `POST` | `/api/distributors/v1/distributor_cards/{distributor_card_uuid}/send_card` | Send a card to a single recipient | `distributor_card_uuid*` path string; body (optional): application/json {`recipient`:object} | `201` {`campaign_item*`:campaign_item} | `400`; `422`; `404`; `403`; `401` |

#### Terminals

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/terminals` | List terminals accessible to the caller | `location_uuid` query string/uuid; `acquirer_id` query string; `merchant_id` query string; `sort` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`terminals*`:array[terminal], `pagination*`:pagination} | `404`; `400`; `403`; `401` |
| `GET` | `/api/distributors/v1/terminals/{terminal_uuid}` | Show a single terminal | `terminal_uuid*` path string/uuid | `200` {`terminal*`:terminal} | `404`; `401` |

#### Transactions

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/transactions` | List transactions | `distributor_uuid` query string/uuid; `marketer_uuid` query string/uuid; `distributor_card_uuid` query string/uuid; `cardholder_uuid` query string/uuid; `location_uuid` query string/uuid; `mcc` query string; `merchant_category` query string; `status` query string; `from` query string/date-time; `to` query string/date-time; `sort` query string; `page` query integer default `1`; `per_page` query integer default `20`; `include` query string (round_up_events) | `200` {`transactions*`:array[transaction_response], `pagination*`:pagination} | `400`; `403`; `401` |
| `GET` | `/api/distributors/v1/transactions/{transaction_uuid}` | Get transaction detail | `transaction_uuid*` path string | `200` {`transaction*`:transaction_response} | `404`; `403`; `401` |

#### Round-Up Events

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors/v1/transactions/{transaction_uuid}/round_up_events` | List a transaction's round-up events | `transaction_uuid*` path string | `200` {`round_up_events*`:array[round_up_event]} | `404`; `403`; `401` |

### Webhooks API v2


#### Webhook

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/webhook/webhooks` | Webhooks | `page` query integer; `per_page` query integer | `200` object | `403`; `401` |
| `POST` | `/api/webhook/webhooks` | Creates Webhook with entitlement check | body (optional): application/json webhooks | `200` object | `400`; `403`; `401` |
| `GET` | `/api/webhook/webhooks/{webhook_uuid}` | Show Webhook | `webhook_uuid*` path string | `200` object | `404`; `403`; `401` |
| `PUT` | `/api/webhook/webhooks/{webhook_uuid}` | Updates Webhook with entitlement check | `webhook_uuid*` path string; body (optional): application/json update_webhook | `200` object | `404`; `400`; `403`; `401` |
| `DELETE` | `/api/webhook/webhooks/{webhook_uuid}` | Webhooks | `webhook_uuid*` path string | `200` object | `404`; `403`; `401` |
| `GET` | `/api/webhook/supported_event_types` | Supported Event Types | — | `200` object | `403`; `401` |

### Admin API v1


#### Feature Banner Images

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/admin_api/v1/features/{feature_uuid}/banner_images` | List banner images | `feature_uuid*` path string | `200` {`banner_images*`:array[admin_banner_image]} | `403`; `401` |
| `POST` | `/api/admin_api/v1/features/{feature_uuid}/banner_images` | Create banner image | `feature_uuid*` path string; body (required): multipart/form-data image_file_upload | `201` {`banner_image*`:admin_banner_image} | `400`; `403`; `401` |
| `DELETE` | `/api/admin_api/v1/features/{feature_uuid}/banner_images/{banner_image_uuid}` | Remove banner image | `feature_uuid*` path string; `banner_image_uuid*` path string | `204` | `403`; `401` |

#### Feature Distribution

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `PUT` | `/api/admin_api/v1/features/{feature_uuid}/distribution` | Update distribution settings | `feature_uuid*` path string; body (optional): application/json {`distribution_mode*`:string, `marketer_assignment_mode*`:string} | `200` admin_distribution | `403`; `401` |

#### Feature Images

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `POST` | `/api/admin_api/v1/features/{feature_uuid}/display_icon` | Upload display icon | `feature_uuid*` path string; body (required): multipart/form-data image_file_upload | `200` admin_image_upload | `400`; `403`; `401` |
| `POST` | `/api/admin_api/v1/features/{feature_uuid}/feature_campaign_image` | Upload feature campaign image | `feature_uuid*` path string; body (required): multipart/form-data image_file_upload | `200` admin_image_upload | `400`; `403`; `401` |
| `POST` | `/api/admin_api/v1/features/{feature_uuid}/secondary_display_icon` | Upload secondary display icon | `feature_uuid*` path string; body (required): multipart/form-data image_file_upload | `200` admin_image_upload | `400`; `403`; `401` |

#### Feature Syndications

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/admin_api/v1/features/{feature_uuid}/syndications` | List syndications | `feature_uuid*` path string | `200` {`syndications*`:array[admin_syndication]} | `403`; `401` |
| `POST` | `/api/admin_api/v1/features/{feature_uuid}/syndications` | Create syndication | `feature_uuid*` path string; body (optional): application/json {`business_uuid*`:string, `assignment_mode`:string} | `201` {`syndication*`:admin_syndication} | `403`; `401` |
| `PATCH` | `/api/admin_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}` | Update syndication | `feature_uuid*` path string; `syndication_uuid*` path string; body (optional): application/json {`assignment_mode`:string, `status`:string} | `200` {`syndication*`:admin_syndication} | `403`; `401` |
| `DELETE` | `/api/admin_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}` | Remove syndication | `feature_uuid*` path string; `syndication_uuid*` path string | `204` | `403`; `401` |

#### Features

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/admin_api/v1/features` | List features | `marketer_uuid` query string; `status` query string; `category` query string; `distribution_mode` query string; `search` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`features*`:array[admin_feature], `pagination*`:pagination} | `403`; `401` |
| `POST` | `/api/admin_api/v1/features` | Create feature | body (optional): application/json {`marketer_uuid*`:string, `type*`:string, `subtype*`:string, `display_title*`:string, `display_subtitle`:string, `display_description`:string, `category*`:string, `status*`:string, `sort_order`:integer, `unrestricted`:boolean, `display_icon_bg_color`:string, `display_icon_to_use`:string, `display_activation_toggle_title`:string, `distribution_mode`:string, `marketer_assignment_mode`:string, `info_page_url`:string, `external_api_url`:string, `redirect_url`:string, `offer_type*`:string, `url`:string, `webkit_url`:string, `include_fm_token`:boolean, `sso_aud`:string, `free_money_enabled`:boolean} | `201` {`feature*`:admin_feature} | `403`; `401` |
| `GET` | `/api/admin_api/v1/features/{feature_uuid}` | Show feature | `feature_uuid*` path string | `200` admin_feature | `404`; `403`; `401` |
| `PATCH` | `/api/admin_api/v1/features/{feature_uuid}` | Update feature | `feature_uuid*` path string; body (optional): application/json {`display_title`:string, `display_subtitle`:string, `display_description`:string, `category`:string, `status`:string, `sort_order`:integer, `unrestricted`:boolean, `display_icon_bg_color`:string, `display_icon_to_use`:string, `display_activation_toggle_title`:string, `distribution_mode`:string, `marketer_assignment_mode`:string, `info_page_url`:string, `external_api_url`:string, `redirect_url`:string, `offer_type`:string, `url`:string, `webkit_url`:string, `include_fm_token`:boolean, `sso_aud`:string, `free_money_enabled`:boolean} | `200` {`feature*`:admin_feature} | `403`; `401` |

#### Reference Data

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/admin_api/v1/distributor_cards` | List distributor cards | `distributor_uuid` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`distributor_cards*`:array[admin_distributor_card_reference], `pagination*`:pagination} | `403`; `401` |
| `GET` | `/api/admin_api/v1/distributors` | List distributors | `marketer_uuid` query string; `search` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`distributors*`:array[admin_distributor_reference], `pagination*`:pagination} | `403`; `401` |
| `GET` | `/api/admin_api/v1/marketers` | List marketers | `search` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`marketers*`:array[admin_marketer_reference], `pagination*`:pagination} | `403`; `401` |

### Marketer API v1


#### Assignment Cards

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments/{assignment_uuid}/cards` | List assignment cards | `feature_uuid*` path string; `syndication_uuid*` path string; `assignment_uuid*` path string | `200` {`cards*`:array[marketer_assignment_card]} | `401` |
| `GET` | `/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments/{assignment_uuid}/summary` | Show assignment summary | `feature_uuid*` path string; `syndication_uuid*` path string; `assignment_uuid*` path string | `200` marketer_assignment_summary | `401` |

#### Distributor Assignments

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments` | List assignments | `feature_uuid*` path string; `syndication_uuid*` path string | `200` {`assignments*`:array[marketer_assignment], `pagination*`:pagination} | `401` |
| `POST` | `/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments` | Create assignment | `feature_uuid*` path string; `syndication_uuid*` path string; body (optional): application/json {`distributor_uuid*`:string, `card_assignment_mode`:string} | `201` {`assignment*`:marketer_assignment} | `401` |
| `PATCH` | `/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments/{assignment_uuid}` | Update assignment | `feature_uuid*` path string; `syndication_uuid*` path string; `assignment_uuid*` path string; body (optional): application/json {`card_assignment_mode`:string} | `200` {`assignment*`:marketer_assignment} | `401` |
| `DELETE` | `/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments/{assignment_uuid}` | Remove assignment | `feature_uuid*` path string; `syndication_uuid*` path string; `assignment_uuid*` path string | `204` | `401` |

#### Feature Catalog

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/marketer_api/v1/features` | List features | `search` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`features*`:array[marketer_feature], `pagination*`:pagination} | `401` |
| `GET` | `/api/marketer_api/v1/features/{feature_uuid}` | Show feature | `feature_uuid*` path string | `200` marketer_feature | `404`; `401` |

#### Feature Syndications

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/marketer_api/v1/features/{feature_uuid}/syndications` | List syndications | `feature_uuid*` path string | `200` {`syndications*`:array[marketer_syndication], `pagination*`:pagination} | `401` |

#### Reference Data

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/marketer_api/v1/distributor_cards` | List distributor cards | `distributor_uuid` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`distributor_cards*`:array[marketer_distributor_card_reference], `pagination*`:pagination} | `401` |
| `GET` | `/api/marketer_api/v1/distributors` | List distributors | `marketer_uuid` query string; `search` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`distributors*`:array[marketer_distributor_reference], `pagination*`:pagination} | `401` |
| `GET` | `/api/marketer_api/v1/marketers` | List marketers | `search` query string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`marketers*`:array[marketer_reference], `pagination*`:pagination} | `401` |

#### Syndication Settings

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `PUT` | `/api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/settings` | Update syndication settings | `feature_uuid*` path string; `syndication_uuid*` path string; body (optional): application/json {`assignment_mode*`:string} | `200` {`syndication*`:marketer_syndication} | `401` |

### Currency API v2


#### Balances

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `POST` | `/api/currency/cardholder_cards/{cardholder_card_uuid}/balances/{currency_uuid}/convert` | Convert a specific currency on a cardholder card | `currency_uuid*` path string; `cardholder_card_uuid*` path string; body (required): application/json {`converted_amount*`:number/float, `update_to_available_balance`:number/float, `update_to_current_balance`:number/float, `increment_to_available_balance`:number/float, `increment_to_current_balance`:number/float} | `200` {`cardholder_card_uuid*`:string/uuid, `converted_amount*`:number, `balance*`:balance} | `400`; `404`; `403`; `401` |
| `POST` | `/api/currency/cardholder_cards/{cardholder_card_uuid}/balances/{currency_uuid}/increment` | Increment balance for a specific currency | `currency_uuid*` path string; `cardholder_card_uuid*` path string; body (required): application/json {`increment_to_current_balance*`:number/float, `increment_to_available_balance*`:number/float, `card_transaction_uuid*`:string/uuid} | `200` {`cardholder_card_uuid*`:string/uuid, `balance*`:balance} | `404`; `400`; `403`; `401` |
| `GET` | `/api/currency/cardholder_cards/{cardholder_card_uuid}/balances` | Get balances for a cardholder card | `cardholder_card_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`balances*`:array[balance], `pagination*`:pagination} | `404`; `403`; `401` |
| `GET` | `/api/currency/cardholder_cards/{cardholder_card_uuid}/balances/{currency_uuid}` | Get balance for a specific currency | `currency_uuid*` path string; `cardholder_card_uuid*` path string | `200` balance | `404`; `400`; `403`; `401` |
| `PUT` | `/api/currency/cardholder_cards/{cardholder_card_uuid}/balances/{currency_uuid}/update` | Update balance for a specific currency | `currency_uuid*` path string; `cardholder_card_uuid*` path string; body (required): application/json {`update_to_available_balance*`:number/float, `update_to_current_balance*`:number/float} | `200` {`cardholder_card_uuid*`:string/uuid, `balance*`:balance} | `404`; `400`; `403`; `401` |

#### Transactions

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/currency/cardholder_cards/{cardholder_card_uuid}/transactions` | Get cardholder card transactions via Currency library | `cardholder_card_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20`; `start_date` query string/date; `end_date` query string/date; `updated_since` query string/date-time; `sort` query string (created_at_desc/created_at_asc) default `created_at_desc` | `200` {`transactions*`:array[currency_cardholder_card_transaction], `pagination*`:pagination} | `404`; `400`; `403`; `401` |

#### Currencies

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/currency/currencies` | Get currencies | `page` query integer default `1`; `per_page` query integer default `20` | `200` {`currencies*`:array[currency], `pagination*`:pagination} | `403`; `401` |
| `GET` | `/api/currency/currencies/{currency_uuid}` | Get currency details | `currency_uuid*` path string | `200` currency | `404`; `403`; `401` |

#### Currency Location Restrictions

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/currency/currencies/{currency_uuid}/location_restrictions` | List location restrictions for a currency | `currency_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `40` | `200` {`location_restrictions*`:array[currency_location_restriction], `pagination*`:pagination} | `404`; `403`; `422`; `401` |
| `POST` | `/api/currency/currencies/{currency_uuid}/location_restrictions` | Append location restrictions to a currency | `currency_uuid*` path string; body (required): application/json {`location_restrictions*`:array[object]} | `201` {`location_restrictions*`:array[object]} | `404`; `403`; `401`; `422` |
| `PUT` | `/api/currency/currencies/{currency_uuid}/location_restrictions/{location_restriction_uuid}` | Update a location restriction on a currency | `currency_uuid*` path string; `location_restriction_uuid*` path string; body (required): application/json update_currency_location_restriction | `200` {`location_restriction*`:currency_location_restriction} | `404`; `403`; `401`; `422` |
| `DELETE` | `/api/currency/currencies/{currency_uuid}/location_restrictions/{location_restriction_uuid}` | Remove a location restriction from a currency | `currency_uuid*` path string; `location_restriction_uuid*` path string | `200` {`location_restriction*`:currency_location_restriction} | `422`; `404`; `403`; `401` |

#### Currency Providers

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/currency/currency_providers` | Get currency providers | `page` query integer default `1`; `per_page` query integer default `20` | `200` {`currency_providers*`:array[currency_provider], `pagination*`:pagination} | `403`; `401` |
| `GET` | `/api/currency/currency_providers/{currency_provider_uuid}` | Get currency provider details | `currency_provider_uuid*` path string | `200` {`currency_provider`:currency_provider} | `404`; `403`; `401` |

#### Cardholder cards

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/currency/distributor_cards/{distributor_card_uuid}/cardholder_cards` | Get cardholder cards for a distributor card | `distributor_card_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`cardholder_cards*`:array[cardholder_card], `pagination*`:pagination} | `404`; `403`; `401` |

#### Distributor Cards

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/currency/currencies/{currency_uuid}/distributor_cards` | Get distributor cards for a currency | `currency_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`distributor_cards*`:array[distributor_card], `pagination*`:pagination} | `404`; `403`; `401` |

### Payment API v2


#### Payment Accounts

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `POST` | `/api/payments/cardholder_cards/{cardholder_card_uuid}/payment_accounts` | Create payment account | `cardholder_card_uuid*` path string; body (optional): application/json {`payment_gateway_uuid*`:string, `payment_account_title`:string, `payment_account_subtitle`:string, `payment_account_status`:string, `payment_account_icon`:string, `payment_account_webhooks`:object} | `200` {`payment_account`:payment_account} | `404`; `400`; `403`; `401` |
| `GET` | `/api/payments/payment_accounts` | Get payment accounts | `page` query integer default `1`; `per_page` query integer default `20` | `200` {`payment_accounts*`:array[payment_account], `pagination*`:pagination} | `403`; `401` |
| `GET` | `/api/payments/payment_accounts/{payment_account_uuid}` | Get payment account details | `payment_account_uuid*` path string | `200` {`payment_account`:payment_account} | `404`; `403`; `401` |
| `PUT` | `/api/payments/payment_accounts/{payment_account_uuid}` | Update payment account | `payment_account_uuid*` path string; body (optional): application/json {`payment_account_title`:string, `payment_account_subtitle`:string, `payment_account_status`:string, `payment_account_icon`:string} | `200` {`payment_account`:payment_account} | `404`; `403`; `401` |

#### Payment Gateways

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/payments/payment_gateways` | Get currency providers | `page` query integer default `1`; `per_page` query integer default `20` | `200` {`payment_gateways*`:array[payment_gateway], `pagination*`:pagination} | `403`; `401` |
| `GET` | `/api/payments/payment_gateways/{payment_gateway_uuid}` | Get payment gateway details | `payment_gateway_uuid*` path string | `200` {`payment_gateway`:payment_gateway} | `404`; `403`; `401` |

### Card Distribution API v1


#### Billing Entity

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `POST` | `/api/billing_entities` | Creates Billing Entity | body (optional): application/json billing_entity | `200` | `400`; `403` |

#### Business

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/marketers` | Businesses | `page` query integer; `per_page` query integer | `200` | `403`; `401` |

#### Campaign Item

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `POST` | `/api/campaigns/{campaign_uuid}/items` | Creates campaign item | `campaign_uuid*` path string; body (optional): application/json campaign_item | `200` | `400`; `403`; `401` |

#### Campaign

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/campaigns` | Campaigns | `page` query integer; `per_page` query integer | `200` | `403`; `401` |

#### Cardholder

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cardholders` | Cardholders | `status` query string; `from_date` query string; `to_date` query string; `search_text` query string; `page` query integer; `per_page` query integer | `200` object | `403`; `401` |

#### Card

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cardholders/cards` | Cardholders cards | `page` query integer; `per_page` query integer | `200` object | `403`; `401` |
| `PUT` | `/api/cardholders/{cardholder_uuid}/cards/{card_uuid}/disable` | Disable card | `cardholder_uuid*` path string; `card_uuid*` path string | `200` object | `403`; `401` |
| `PUT` | `/api/cardholders/{cardholder_uuid}/cards/{card_uuid}/enable` | Enable card | `cardholder_uuid*` path string; `card_uuid*` path string | `200` object | `403`; `401` |

#### Payment Accounts

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts/{payment_account_uuid}/transactions/linked_bank_account_transactions` | Get linked bank account transactions | `cardholder_card_uuid*` path string; `payment_account_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20`; `start_date` query string/date; `end_date` query string/date; `updated_since` query string/date-time; `sort` query string (created_at_desc/created_at_asc) default `created_at_desc` | `200` {`linked_bank_account_transactions*`:array[linked_bank_account_transaction], `pagination*`:linked_bank_account_transaction_pagination} | `404`; `400`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts` | List payment accounts | `cardholder_card_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`payment_accounts*`:array[payment_account_summary], `pagination*`:payment_accounts_pagination} | `404`; `400`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts/{payment_account_uuid}` | Show payment account | `cardholder_card_uuid*` path string; `payment_account_uuid*` path string | `200` {`payment_account*`:payment_account_summary} | `404`; `400`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts/{payment_account_uuid}/transactions` | List payment account transactions | `cardholder_card_uuid*` path string; `payment_account_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20`; `start_date` query string/date; `end_date` query string/date; `updated_since` query string/date-time; `sort` query string (created_at_desc/created_at_asc) default `created_at_desc` | `200` {`payment_account_transactions*`:array[payment_account_transaction], `pagination*`:payment_account_transactions_pagination} | `404`; `400`; `403`; `401` |

#### Cardholder Cards

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cards/v1/distributor_cards/{distributor_card_uuid}/cardholder_cards` | Get cardholder cards for a distributor card | `distributor_card_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`cardholder_cards*`:array[cards_v1_cardholder_card], `pagination*`:cards_v1_cardholder_card_pagination} | `404`; `400`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}` | Get a cardholder card | `cardholder_card_uuid*` path string | `200` {`cardholder_card*`:cards_v1_cardholder_card} | `404`; `400`; `403`; `401` |

#### Transactions

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/transactions/{cardholder_card_transaction_uuid}` | Get a single cardholder card transaction | `cardholder_card_uuid*` path string; `cardholder_card_transaction_uuid*` path string | `200` {`transaction*`:cardholder_card_transaction} | `404`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/transactions` | Get cardholder card transactions | `cardholder_card_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20`; `start_date` query string/date; `end_date` query string/date; `updated_since` query string/date-time; `sort` query string (created_at_desc/created_at_asc) default `created_at_desc` | `200` {`transactions*`:array[cardholder_card_transaction], `pagination*`:cardholder_card_transaction_pagination} | `404`; `400`; `403`; `401` |

#### Distributor Cards

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cards/v1/distributor_cards` | Get distributor cards | `page` query integer default `1`; `per_page` query integer default `20` | `200` {`distributor_cards*`:array[distributor_card], `pagination*`:distributor_card_pagination} | `403`; `401` |
| `GET` | `/api/cards/v1/distributor_cards/{distributor_card_uuid}` | Get a distributor card | `distributor_card_uuid*` path string | `200` distributor_card | `404`; `403`; `401` |

#### Distributor

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/distributors` | Distributors | `page` query integer; `per_page` query integer | `200` object | `403`; `401` |

### Cards API v1


#### Cardholder Cards

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cards/v1/distributor_cards/{distributor_card_uuid}/cardholder_cards` | Get cardholder cards for a distributor card | `distributor_card_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`cardholder_cards*`:array[cards_v1_cardholder_card], `pagination*`:cards_v1_cardholder_card_pagination} | `404`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}` | Get a cardholder card | `cardholder_card_uuid*` path string | `200` {`cardholder_card*`:cards_v1_cardholder_card} | `404`; `403`; `401` |

#### Distributor Cards

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cards/v1/distributor_cards` | Get distributor cards | `page` query integer default `1`; `per_page` query integer default `20` | `200` {`distributor_cards*`:array[distributor_card], `pagination*`:distributor_card_pagination} | `403`; `401` |
| `GET` | `/api/cards/v1/distributor_cards/{distributor_card_uuid}` | Get a distributor card | `distributor_card_uuid*` path string | `200` distributor_card | `404`; `403`; `401` |

#### Payment Accounts

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts/{payment_account_uuid}/transactions/linked_bank_account_transactions` | Get linked bank account transactions | `cardholder_card_uuid*` path string; `payment_account_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20`; `start_date` query string/date; `end_date` query string/date; `updated_since` query string/date-time; `sort` query string (created_at_desc/created_at_asc) default `created_at_desc` | `200` {`linked_bank_account_transactions*`:array[linked_bank_account_transaction], `pagination*`:linked_bank_account_transaction_pagination} | `404`; `400`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts/{payment_account_uuid}/transactions` | List payment account transactions | `cardholder_card_uuid*` path string; `payment_account_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20`; `start_date` query string/date; `end_date` query string/date; `updated_since` query string/date-time; `sort` query string (created_at_desc/created_at_asc) default `created_at_desc` | `200` {`payment_account_transactions*`:array[payment_account_transaction], `pagination*`:payment_account_transactions_pagination} | `404`; `400`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts` | List payment accounts | `cardholder_card_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20` | `200` {`payment_accounts*`:array[payment_account_summary], `pagination*`:payment_accounts_pagination} | `404`; `400`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/payment_accounts/{payment_account_uuid}` | Show payment account | `cardholder_card_uuid*` path string; `payment_account_uuid*` path string | `200` {`payment_account*`:payment_account_summary} | `404`; `403`; `401` |

#### Transactions

| Method | Path | Purpose | Contracted inputs | Success | Other statuses |
|---|---|---|---|---|---|
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/transactions/{cardholder_card_transaction_uuid}` | Get a single cardholder card transaction | `cardholder_card_uuid*` path string; `cardholder_card_transaction_uuid*` path string | `200` cardholder_card_transaction | `404`; `403`; `401` |
| `GET` | `/api/cards/v1/cardholder_cards/{cardholder_card_uuid}/transactions` | Get cardholder card transactions | `cardholder_card_uuid*` path string; `page` query integer default `1`; `per_page` query integer default `20`; `start_date` query string/date; `end_date` query string/date; `updated_since` query string/date-time; `sort` query string (created_at_desc/created_at_asc) default `created_at_desc` | `200` {`transactions*`:array[cardholder_card_transaction], `pagination*`:cardholder_card_transaction_pagination} | `404`; `400`; `403`; `401` |

## 9. Component schema directory

This directory preserves every declared component name, required-property list, and top-level property shape. Nested objects are summarized as `object`; the detailed domain notes above and the source Swagger remain authoritative for their nested fields. An asterisk marks a required property. Duplicate schema names in different APIs are separate contracts and may have different shapes.

### Distributors API v1 schemas

| Component | Required properties | Property shapes |
|---|---|---|
| `distributor` | `distributor_uuid`, `distributor_name`, `distributor_operations_account`, `marketer` | `distributor_uuid*` string/uuid; `distributor_name*` string; `distributor_operations_account*` operations_account; `marketer*` marketer_summary |
| `marketer` | `marketer_uuid`, `name` | `marketer_uuid*` string/uuid; `name*` string/nullable; `created_at` string/date-time; `updated_at` string/date-time |
| `marketer_summary` | `marketer_uuid`, `name` | `marketer_uuid*` string/uuid; `name*` string/nullable |
| `distributor_summary` | `distributor_uuid`, `distributor_name` | `distributor_uuid*` string/uuid; `distributor_name*` string; `marketer` marketer_summary |
| `distributor_card_summary` — Slim reference to a distributor card; embedded wherever a card is referenced. | `distributor_card_uuid`, `distributor_card_title` | `distributor_card_uuid*` string/uuid; `distributor_card_title*` string; `distributor_card_image_url` string/uri/nullable; `distributor` distributor_summary |
| `location_summary` — Slim location reference for the Distributor API. Same shape as the +location+ block embedded in +transaction_response+. | `location_uuid` | `location_uuid*` string/uuid; `name` string/nullable; `full_address` string/nullable; `latitude` number/float/nullable; `longitude` number/float/nullable; `phone` string/nullable; `website` string/uri/nullable; `google_place_id` string/nullable; `rating` number/float/nullable |
| `cardholder_card` — A specific card instance held by a cardholder. | `cardholder_card_uuid`, `status`, `distributor_card` | `cardholder_card_uuid*` string/uuid; `last_four` string/nullable; `status*` string [active/inactive/disabled]; `activated_at` string/date-time/nullable; `distributor_card*` distributor_card_summary |
| `cardholder` — A cardholder (end user) who may hold one or more cards across one or more distributor card programs the caller can access. | `cardholder_uuid`, `first_name`, `last_name`, `cardholder_cards` | `cardholder_uuid*` string/uuid; `first_name*` string/nullable; `last_name*` string/nullable; `email` string/email/nullable; `phone` string/nullable; `joined_at` string/date-time/nullable; `status` string/nullable; `cardholder_cards*` array[cardholder_card]; `stats` allOf(cardholder_stats) |
| `cardholder_stats` — Lightweight per-row stats block for a cardholder (opt-in via ?include_stats=true). | — | `total_spend` number/float; `total_transactions` integer; `active_cards_count` integer; `last_transaction_at` string/date-time/nullable |
| `cardholder_overview` | `total_spend`, `total_transactions`, `period` | `total_spend*` number/float; `total_spend_growth_pct` number/float; `total_transactions*` integer; `transaction_count_growth_pct` number/float; `avg_transaction_amount` number/float; `avg_transaction_change` number/float; `last_transaction_at` string/date-time/nullable; `period*` string [day/week/month/quarter/year/all_time] |
| `spend_category_bucket` | `category`, `total_spend`, `transaction_count`, `percentage` | `category*` string; `total_spend*` number/float; `transaction_count*` integer; `percentage*` number/float |
| `cardholder_spending_trend_bucket` | `period`, `total_spend`, `transaction_count` | `period*` string; `total_spend*` number/float; `transaction_count*` integer |
| `transaction_response` | `transaction_uuid`, `amount`, `occurred_at` | `transaction_uuid*` string/uuid; `amount*` number/float/nullable; `currency` string/nullable; `occurred_at*` string/date-time; `status` string/nullable; `cardholder` object/nullable; `cardholder_card` cardholder_card; `merchant` object/nullable; `location` object/nullable; `round_up_events` array[round_up_event] |
| `operations_account` | — | `account_status` string [inactive/active]; `available_balance` number/float/nullable; `current_balance` number/float/nullable |
| `pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `terminal` | `terminal_uuid`, `created_at`, `updated_at` | `terminal_uuid*` string/uuid; `terminal_id` string/nullable; `acquirer_id` string/nullable; `merchant_id` string/nullable; `user_friendly_name` string/nullable; `location_uuid` string/uuid/nullable; `created_at*` string/date-time; `updated_at*` string/date-time |
| `merchant_category` | `category`, `mccs` | `category*` string; `mccs*` array[string] |
| `location` | `location_uuid`, `name` | `location_uuid*` string/uuid; `name*` string; `full_address` string/nullable; `latitude` number/float/nullable; `longitude` number/float/nullable; `phone` string/nullable; `website` string/uri/nullable; `google_place_id` string/nullable; `rating` number/float/nullable; `created_at` string/date-time; `updated_at` string/date-time |
| `location_detail` | — | allOf(location, object) |
| `card_campaign` | `card_campaign_uuid`, `name`, `status` | `card_campaign_uuid*` string/uuid; `name*` string; `status*` string [draft/published/deleted]; `distributor_card_uuid` string/uuid/nullable; `image_url` string/uri/nullable; `total_budget` number/float; `redeemed_budget` number/float; `cards_delivered_count` integer; `cards_delivered_amount` number/float; `total_activated` integer; `total_activated_last_week` integer; `delivery_statistics` delivery_statistics; `location_restrictions` array[location_restriction]/nullable; `created_at` string/date-time; `updated_at` string/date-time |
| `delivery_statistics` | — | `sent_count` integer; `queued_count` integer; `error_count` integer; `delivery_count` integer |
| `dc_card_campaign` | `card_campaign_uuid`, `name`, `status`, `item_count`, `delivered_count`, `activated_count`, `total_mcash_amount`, `total_mcards_points`, `location_restriction_count` | `card_campaign_uuid*` string/uuid; `name*` string; `status*` string [published/unpublished]; `item_count*` integer; `delivered_count*` integer; `activated_count*` integer; `total_mcash_amount*` number/float; `total_mcards_points*` integer; `location_restriction_count*` integer; `created_at` string/date-time; `updated_at` string/date-time |
| `location_restriction` | — | `location_restriction_uuid` string/uuid; `restriction_type` string; `match_filter` string; `value` string/nullable |
| `campaign_item` | `campaign_item_uuid`, `first_name`, `last_name`, `status` | `campaign_item_uuid*` string/uuid; `first_name*` string; `last_name*` string; `phone` string/nullable; `email` string/email/nullable; `mcash_amount` number/float/nullable; `status*` string [activated/pending/voided/failed]; `delivery_method` string/nullable [sms/automatic_balance_update]; `delivery_option` string/nullable [instant/scheduled]; `delivery_date` string/date-time/nullable; `sent_at` string/date-time/nullable; `cardholder_card_uuid` string/uuid/nullable; `created_at` string/date-time |
| `distributor_card` | `distributor_card_uuid`, `distributor_card_title` | `distributor_card_uuid*` string/uuid; `distributor_card_title*` string; `distributor_card_image_url` string/uri/nullable; `status` string; `styling` distributor_card_styling; `feature_bundle` object/nullable; `available_features` array[object] |
| `distributor_card_styling` — Card-level styling and branding metadata returned by the Distributors API. Contains only fields the distributor can configure - mCash currency branding, gradient stops for generated card artwork, and the splash-screen image URL. The card-face image is not exposed here (it is returned by the distributor card show endpoint as distributor_card_image_url). Landing-page theme color is owned by a separate landing_page_styling resource. | — | `mcash_title` string/nullable maxLength `64`; `mcash_icon_url` string/uri/nullable; `gradient_start` string/nullable pattern `^#[0-9a-fA-F]{6}$`; `gradient_middle` string/nullable pattern `^#[0-9a-fA-F]{6}$`; `gradient_end` string/nullable pattern `^#[0-9a-fA-F]{6}$`; `splash_screen_image_url` string/uri/nullable |
| `mcash_icon_upload` | `file` | `file*` string/binary |
| `mcash_icon_upload_response` | `mcash_icon_url` | `mcash_icon_url*` string/uri |
| `splash_screen_image_upload` | `file` | `file*` string/binary |
| `splash_screen_image_response` | `splash_screen_image_url` | `splash_screen_image_url*` string/uri |
| `error` | — | `errors` array[object] |
| `transaction` | `cardholder_card_transaction_uuid`, `total_amount`, `created_at`, `updated_at` | `cardholder_card_transaction_uuid*` string/uuid; `transaction_title` string/nullable; `transaction_icon_url` string/uri/nullable; `total_amount*` number/float; `created_at*` string/date-time; `updated_at*` string/date-time; `merchant` object/nullable; `location` object/nullable; `payment_account_transactions` array[object] |
| `features_list` | `features`, `pagination` | `features*` array[object]; `pagination*` pagination |
| `issue_card_request` | `cardholder` | `cardholder*` object; `options` object |
| `identity_verification` — Per-check identity verification results | — | `ofac_pep` string [passed/failed/not_run]; `registered_address` string [passed/failed/not_run]; `prove` string [passed/failed/not_run] |
| `issue_card_success` | `cardholder`, `identity_verification` | `cardholder*` cardholder; `identity_verification*` identity_verification |
| `round_up_mcc_scope` — Category-based MCC filter. +include+ rounds up only the listed merchant categories; +exclude+ rounds up everything except them. | `mode`, `categories` | `mode*` string [include/exclude]; `categories*` array[string] |
| `round_up_configuration` | `uuid`, `cardholder_card_uuid`, `distributor_card_uuid`, `status`, `mode`, `collected_to_date_cents`, `destination_account_uuid` | `uuid*` string/uuid; `cardholder_card_uuid*` string/uuid; `distributor_card_uuid*` string/uuid; `status*` string [active/disabled]; `mode*` string [to_next_dollar/to_next_five/custom]; `custom_increment_cents` integer/nullable; `collection_cap_cents` integer/nullable; `collected_to_date_cents*` integer; `destination_account_uuid*` string; `mcc_scope` round_up_mcc_scope; `created_at` string/date-time; `updated_at` string/date-time |
| `round_up_configuration_create_request` | `round_up_configuration` | `round_up_configuration*` object |
| `round_up_configuration_update_request` | `round_up_configuration` | `round_up_configuration*` object |
| `round_up_setting` | `distributor_card_uuid`, `status`, `fee_percentage` | `distributor_card_uuid*` string/uuid; `status*` string [active/inactive]; `fee_percentage*` string; `revenue_account_uuid` string/nullable; `created_at` string/date-time/nullable; `updated_at` string/date-time/nullable |
| `round_up_setting_update_request` | `round_up_setting` | `round_up_setting*` object |
| `round_up_event_payment_account` — A funding source (payment account) that funded part of the round-up. | — | `uuid` string/uuid/nullable; `amount_cents` integer |
| `round_up_event` — A single round-up applied to one transaction from one configuration (RU-4). Created at clearing whether it succeeds or fails. | `uuid`, `card_transaction_uuid`, `round_up_configuration_uuid`, `status` | `uuid*` string/uuid; `card_transaction_uuid*` string/uuid; `round_up_configuration_uuid*` string/uuid/nullable; `original_amount_cents` integer; `rounded_amount_cents` integer; `round_up_amount_cents` integer; `fee_percentage_snapshot` string/nullable; `fee_cents` integer; `net_destination_cents` integer; `destination_account_uuid` string; `revenue_account_uuid` string/nullable; `payment_accounts` array[round_up_event_payment_account]; `status*` string [pending/held/paid_out/failed/reversed/cancelled]; `failure_reason` string/nullable [insufficient_funds/incremental_auth_declined/cap_exhausted/config_disabled/distributor_card_inactive]; `created_at` string/date-time |

### Webhooks API v2 schemas

| Component | Required properties | Property shapes |
|---|---|---|
| `webhooks` | `webhook_event_type`, `webhook_url`, `basic_auth_username`, `basic_auth_secret`, `hmac_secret`, `webhook_name` | `webhook_url*` string; `webhook_name*` string; `originator_identifier` string; `status` string [active/inactive]; `webhook_event_type*` string [location/transaction/claimed_offer/payment.hold/payment.capture/payment.release_hold/payment.hold_and_capture/payment.get_balance]; `basic_auth_username*` string; `basic_auth_secret*` string; `hmac_secret*` string |
| `update_webhook` | `webhook_event_type`, `webhook_url`, `basic_auth_username`, `basic_auth_secret`, `hmac_secret`, `webhook_name`, `status`, `originator_identifier` | `webhook_url*` string; `webhook_name*` string; `originator_identifier*` string; `status*` string [active/inactive]; `webhook_event_type*` string; `basic_auth_username*` string; `basic_auth_secret*` string; `hmac_secret*` string |
| `transaction_webhook_delivery` — Webhook delivery payload sent for transaction events | — | `webhook_event_type` string; `idempotency_key` string; `transaction` transaction_event |
| `transaction_event` | — | `card_transaction_uuid` string; `transaction_amount` number; `currency_code` string; `created_at` string/date-time; `updated_at` string/date-time; `cardholder_card_uuid` string; `merchant` object; `location` object; `transaction_state` string [authorized/cleared/cancelled/declined/reversed] |
| `claimed_offer_event` | — | `card_transaction_uuid` string; `transaction_amount` number; `created_at` string/date-time; `updated_at` string/date-time; `cardholder_card_uuid` string; `claimed_offer_state` string [hold/hold_release/clear]; `claimed_offers` array[claimed_offers_attributes]; `location` object |
| `claimed_offers_attributes` | — | `claimed_offer_uuid` string; `offer_uuid` string; `offer_sponsor_uuid` string; `title` string; `claimed_offer_amount` number; `amount_type` string; `currency_code` string |
| `hold_funds_response` | — | `status` string; `authorized_at` string; `operation_id` number; `external_reference` string; `decision` string; `fx_conversion_rate` number |
| `capture_funds_response` | — | `status` string; `completed_at` string; `operation_id` number; `external_reference` string; `fx_conversion_rate` number |

### Admin API v1 schemas

| Component | Required properties | Property shapes |
|---|---|---|
| `pagination` — Pagination metadata for list responses. | `page`, `per_page`, `count`, `total_count` | `page*` integer; `per_page*` integer; `count*` integer; `total_count*` integer |
| `admin_banner_image` — A feature banner image. | — | `uuid` string; `url` string; `created_at` string/date-time/nullable |
| `admin_feature` — Full admin-facing marketer feature resource. | — | `feature_uuid` string; `display_title` string/nullable; `display_subtitle` string/nullable; `display_description` string/nullable; `category` string/nullable; `status` string; `type` string; `subtype` string/nullable; `sort_order` integer/nullable; `unrestricted` boolean; `display_icon_url` string/nullable; `secondary_display_icon_url` string/nullable; `display_icon_bg_color` string/nullable; `display_icon_to_use` string; `feature_campaign_image_url` string/nullable; `display_activation_toggle_title` string/nullable; `distribution_mode` string; `marketer_assignment_mode` string/nullable; `info_page_url` string/nullable; `external_api_url` string/nullable; `redirect_url` string/nullable; `offer_type` string/nullable; `url` string/nullable; `webkit_url` string/nullable; `include_fm_token` string/nullable; `sso_aud` string/nullable; `free_money_enabled` boolean/nullable; `banner_images` array[object]; `marketer_uuid` string/nullable; `created_at` string/date-time/nullable; `updated_at` string/date-time/nullable |
| `admin_syndication` — A marketer syndication of a feature to a business. | — | `syndication_uuid` string; `feature_uuid` string/nullable; `business_uuid` string/nullable; `business_name` string/nullable; `assignment_mode` string; `status` string; `created_at` string/date-time/nullable; `updated_at` string/date-time/nullable |
| `admin_distribution` — Distribution settings for a feature. | — | `feature_uuid` string; `distribution_mode` string; `marketer_assignment_mode` string/nullable |
| `admin_image_upload` — Result of an image upload. | `url` | `url*` string |
| `image_file_upload` — Raw image bytes (PNG, JPEG, or GIF; 5 MB max). | — | string/binary |
| `admin_marketer_reference` — Reference data for a marketer (Business). | — | `uuid` string; `name` string/nullable; `status` string |
| `admin_distributor_reference` — Reference data for a distributor (Marketer). | — | `uuid` string; `name` string/nullable; `status` string; `business_uuid` string/nullable |
| `admin_distributor_card_reference` — Reference data for a distributor card (MarketerCard). | — | `uuid` string; `name` string/nullable; `status` string; `distributor_uuid` string/nullable |
| `error_response` — Error envelope. | — | `errors` array[object] |

### Marketer API v1 schemas

| Component | Required properties | Property shapes |
|---|---|---|
| `pagination` — Pagination metadata for list responses. | `page`, `per_page`, `count`, `total_count` | `page*` integer; `per_page*` integer; `count*` integer; `total_count*` integer |
| `marketer_feature` — Marketer-facing view of a feature. | — | `feature_uuid` string; `display_title` string/nullable; `display_subtitle` string/nullable; `display_description` string/nullable; `category` string/nullable; `status` string; `type` string; `sort_order` integer/nullable; `unrestricted` boolean; `display_icon_url` string/nullable; `secondary_display_icon_url` string/nullable; `display_icon_bg_color` string/nullable; `display_icon_to_use` string; `feature_campaign_image_url` string/nullable; `display_activation_toggle_title` string/nullable; `distribution_mode` string; `marketer_assignment_mode` string/nullable; `marketer_uuid` string/nullable; `created_at` string/date-time/nullable; `updated_at` string/date-time/nullable |
| `marketer_syndication` — Read-only syndication visible to the marketer. | — | `syndication_uuid` string; `feature_uuid` string/nullable; `business_uuid` string/nullable; `business_name` string/nullable; `assignment_mode` string; `status` string; `created_at` string/date-time/nullable; `updated_at` string/date-time/nullable |
| `marketer_assignment` — A distributor assignment on a syndication. | — | `assignment_uuid` string; `syndication_uuid` string/nullable; `distributor_uuid` string/nullable; `distributor_name` string/nullable; `card_assignment_mode` string; `status` string; `created_at` string/date-time/nullable; `updated_at` string/date-time/nullable |
| `marketer_assignment_card` — A distributor card bundled with the feature. | — | `distributor_card_uuid` string/nullable; `distributor_card_name` string/nullable; `sort_order` integer/nullable; `status` string |
| `marketer_assignment_summary` — Assignment detail with card bundling stats. | — | `assignment_uuid` string; `distributor_uuid` string/nullable; `distributor_name` string/nullable; `card_assignment_mode` string; `total_cards` integer; `bundled_cards` integer |
| `marketer_reference` — Reference data for a marketer (Business). | — | `marketer_uuid` string; `name` string/nullable; `status` string |
| `marketer_distributor_reference` — Reference data for a distributor (Marketer). | — | `distributor_uuid` string; `name` string/nullable; `marketer_uuid` string/nullable; `status` string |
| `marketer_distributor_card_reference` — Reference data for a distributor card (MarketerCard). | — | `distributor_card_uuid` string; `name` string/nullable; `distributor_uuid` string/nullable; `status` string |
| `error_response` — Error envelope. | — | `errors` array[object] |

### Currency API v2 schemas

| Component | Required properties | Property shapes |
|---|---|---|
| `currency` | `currency_uuid`, `currency_name`, `currency_status`, `currency_type` | `currency_uuid*` string/uuid; `currency_icon` string/uri/nullable; `currency_name*` string; `currency_status*` string [active/inactive]; `currency_type*` string [payment/nonpayment] default `nonpayment`; `balance_operating_mode` string/nullable [mcards_system_of_record/currency_provider_system_of_record] |
| `update_currency_location_restriction` | — | `match_filter` string [allow/disallow]; `value` string |
| `currency_provider` | `currency_provider_uuid`, `currency_provider_name`, `currency_provider_operations_account` | `currency_provider_uuid*` string/uuid; `currency_provider_name*` string; `currency_provider_operations_account*` object |
| `distributor_card` | `distributor_card_image_url`, `distributor_card_title`, `distributor_card_uuid` | `distributor_card_uuid*` string/uuid; `distributor_card_image_url*` string/uri; `distributor_card_title*` string |
| `balance` | `currency_uuid`, `available_balance` | `currency_uuid*` string/uuid; `available_balance*` number/float; `current_balance` number/float |
| `cardholder_card` | `cardholder_card_uuid` | `cardholder_card_uuid*` string/uuid |
| `currency_cardholder_card_transaction` | `cardholder_card_transaction_uuid`, `total_amount`, `created_at`, `updated_at` | `cardholder_card_transaction_uuid*` string/uuid; `transaction_title` string/nullable; `transaction_icon_url` string/uri/nullable; `total_amount*` number/float; `created_at*` string/date-time; `updated_at*` string/date-time; `merchant` object/nullable; `location` object/nullable |
| `currency_location_restriction` | `location_restriction_uuid`, `restriction_type`, `match_filter`, `value`, `created_at`, `updated_at` | `location_restriction_uuid*` string/uuid; `restriction_type*` string [location_restriction/merchant_trade_name_restriction/location_group_restriction/mcc_restriction/google_place_id_restriction]; `match_filter*` string [allow/disallow]; `value*` string; `created_at*` string/date-time; `updated_at*` string/date-time |
| `pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |

### Payment API v2 schemas

| Component | Required properties | Property shapes |
|---|---|---|
| `payment_gateway` | `payment_gateway_uuid`, `payment_gateway_name`, `payment_gateway_status`, `payment_gateway_syndicated_distributor_cards` | `payment_gateway_uuid*` string/uuid; `payment_gateway_name*` string; `payment_gateway_category` string/nullable; `payment_gateway_status*` string [active/inactive]; `payment_gateway_onboarding_url` string/uri/nullable; `payment_gateway_icon` string/uri/nullable; `payment_gateway_syndicated_distributor_cards*` array[distributor_card]; `payment_gateway_operations_account` object/nullable |
| `distributor_card` | `distributor_card_title`, `distributor_card_uuid` | `distributor_card_uuid*` string/uuid; `distributor_card_image_url` string/uri/nullable; `distributor_card_title*` string |
| `payment_account` | `payment_account_uuid`, `payment_account_title`, `payment_account_status` | `payment_account_uuid*` string/uuid; `payment_account_title*` string; `payment_account_subtitle` string; `payment_account_status*` string; `payment_account_icon` string/uri/nullable; `payment_account_webhooks` object; `cardholder` object/nullable; `created_via_cardholder_card` object/nullable; `available_on_cardholder_cards` array[object] |
| `pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |

### Card Distribution API v1 schemas

| Component | Required properties | Property shapes |
|---|---|---|
| `address_attributes` — Address data; the source says identical addresses may be reused, matching may use UUID or originator identifier when supplied, and Google Place ID may enrich the record. | `long_address` | `name` string; `long_address*` string; `street_number` string; `street` string; `city` string; `state` string; `country` string; `email` string/email; `phone` string; `post_code` string; `google_place_id` string; `latitude` number/double; `longitude` number/double |
| `campaign_item` | — | `first_name` string; `last_name` string; `phone` string; `email` string; `title` string; `message` string; `delivery_method` string; `address_line_1` string; `address_line_2` string; `city` string; `state` string; `country` string; `postcode` string; `balances_attributes` array[balances_attributes]; `delivery_options_attributes` object |
| `balances_attributes` | — | `type` string; `value` integer |
| `billing_entity` | — | `uuid` string; `originator_identifier` string; `name` string; `address_attributes` object; `status` string [active/inactive] default `inactive`; `created_at` string/date-time; `updated_at` string/date-time |
| `cardholder` | — | `uuid` string; `name` string; `status` string [active/inactive] default `inactive`; `email` string/email; `phone` string; `created_at` string/date-time; `updated_at` string/date-time |
| `card` | — | `uuid` string; `status` string; `disabled` boolean; `last4` string; `currency` string; `expiry_date` string/date-time; `total_spent` integer; `total_transactions` integer; `created_at` string/date-time; `updated_at` string/date-time |
| `cardholder_card` | — | `uuid` string; `name` string; `status` string [active/inactive] default `inactive`; `email` string/email; `phone` string; `picture` string; `cards` array[card]; `created_at` string/date-time; `updated_at` string/date-time |
| `distributor` | — | `uuid` string; `business_uuid` string; `business_name` string |
| `cardholder_card_transaction` | `cardholder_card_transaction_uuid`, `total_amount`, `created_at`, `updated_at` | `cardholder_card_transaction_uuid*` string/uuid; `transaction_title` string/nullable; `transaction_icon_url` string/uri/nullable; `total_amount*` number/float; `created_at*` string/date-time; `updated_at*` string/date-time; `merchant` object/nullable; `location` object/nullable; `payment_account_transactions` array[object] |
| `cardholder_card_transaction_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `linked_bank_account_transaction` | `transaction_id`, `amount`, `date` | `transaction_id*` string; `amount*` number/float; `currency` string/nullable; `date*` string/date; `authorized_date` string/date/nullable; `name` string/nullable; `merchant_name` string/nullable; `merchant_logo_url` string/uri/nullable; `category` string/nullable; `subcategory` string/nullable; `pending` boolean; `transaction_type` string/nullable; `location` object/nullable |
| `linked_bank_account_transaction_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `distributor_card` | `distributor_card_uuid`, `distributor_card_title` | `distributor_card_uuid*` string/uuid; `distributor_card_title*` string; `distributor_card_image_url` string/uri/nullable |
| `distributor_card_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `cards_v1_cardholder_card` | `cardholder_card_uuid` | `cardholder_card_uuid*` string/uuid; `distributor_card_uuid` string/uuid; `title` string; `card_image_url` string/uri; `created_at` string/date-time; `locked` boolean |
| `cards_v1_cardholder_card_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `mcards_currency` | — | `title` string; `image` string/uri/nullable; `mcards_currency_balance_type` string [prepaid_balance/campaign_balance/mcash_balance]; `available_balance` number/float |
| `partner_currency` | — | `payment_currency_type` string; `available_balance` number/float |
| `payment_gateway` | — | `payment_currency_type` string; `payment_gateway_type` string [linked_bank_account/linked_payment_card/crypto/dda/heloc/hsa]; `available_balance` number/float |
| `payment_account_summary` | `payment_account_uuid`, `payment_account_type` | `payment_account_uuid*` string/uuid; `payment_account_type*` string [mcards_payment_currency/partner_payment_currency/payment_gateway]; `mcards_currency` mcards_currency; `partner_currency` partner_currency; `payment_gateway` payment_gateway |
| `payment_account_transaction` | `payment_account_transaction_uuid`, `amount`, `created_at`, `updated_at` | `payment_account_transaction_uuid*` string/uuid; `payment_account_uuid` string/uuid/nullable; `amount*` number/float; `created_at*` string/date-time; `updated_at*` string/date-time; `cardholder_card_transaction_uuid` string/uuid/nullable |
| `payment_accounts_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `payment_account_transactions_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |

### Cards API v1 schemas

| Component | Required properties | Property shapes |
|---|---|---|
| `cardholder_card_transaction` | `cardholder_card_transaction_uuid`, `total_amount`, `created_at`, `updated_at` | `cardholder_card_transaction_uuid*` string/uuid; `transaction_title` string/nullable; `transaction_icon_url` string/uri/nullable; `total_amount*` number/float; `created_at*` string/date-time; `updated_at*` string/date-time; `merchant` object/nullable; `location` object/nullable; `payment_account_transactions` array[object] |
| `cardholder_card_transaction_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `linked_bank_account_transaction` | `transaction_id`, `amount`, `date` | `transaction_id*` string; `amount*` number/float; `currency` string/nullable; `date*` string/date; `authorized_date` string/date/nullable; `name` string/nullable; `merchant_name` string/nullable; `merchant_logo_url` string/uri/nullable; `category` string/nullable; `subcategory` string/nullable; `pending` boolean; `transaction_type` string/nullable; `location` object/nullable |
| `linked_bank_account_transaction_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `distributor_card` | `distributor_card_uuid`, `distributor_card_title` | `distributor_card_uuid*` string/uuid; `distributor_card_title*` string; `distributor_card_image_url` string/uri/nullable |
| `distributor_card_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `cards_v1_cardholder_card` | `cardholder_card_uuid` | `cardholder_card_uuid*` string/uuid; `distributor_card_uuid` string/uuid; `title` string; `card_image_url` string/uri; `created_at` string/date-time; `locked` boolean |
| `cards_v1_cardholder_card_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `mcards_currency` | — | `title` string; `image` string/uri/nullable; `mcards_currency_balance_type` string [prepaid_balance/campaign_balance/mcash_balance]; `available_balance` number/float |
| `partner_currency` | — | `payment_currency_type` string; `available_balance` number/float |
| `payment_gateway` | — | `payment_currency_type` string; `payment_gateway_type` string [linked_bank_account/linked_payment_card/crypto/dda/heloc/hsa]; `available_balance` number/float |
| `payment_account_summary` | `payment_account_uuid`, `payment_account_type` | `payment_account_uuid*` string/uuid; `payment_account_type*` string [mcards_payment_currency/partner_payment_currency/payment_gateway]; `mcards_currency` mcards_currency; `partner_currency` partner_currency; `payment_gateway` payment_gateway |
| `payment_account_transaction` | `payment_account_transaction_uuid`, `amount`, `created_at`, `updated_at` | `payment_account_transaction_uuid*` string/uuid; `payment_account_uuid` string/uuid/nullable; `amount*` number/float; `created_at*` string/date-time; `updated_at*` string/date-time; `cardholder_card_transaction_uuid` string/uuid/nullable |
| `payment_accounts_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |
| `payment_account_transactions_pagination` | `count`, `page`, `per_page`, `total_count` | `count*` integer; `page*` integer; `per_page*` integer; `total_count*` integer |

## 10. Snapshot fingerprints

Use these SHA-256 hashes to identify the exact Swagger content reviewed for this document:

| API | SHA-256 |
|---|---|
| Admin | `aed4b25cdec83e888987f848b62c5ba6d18c85b5d48bc470c72064ec85d0cdea` |
| Card Distribution | `f20e6a298d0c36b670c42758b74c36ca0bd9c18b2b555a11cd0f1949aec716ed` |
| Cards | `294befc569b7a713412dd1fd12489fe8436d2817ca1382ebe88dbd1e6a5fba30` |
| Currency | `5416648ea684dd9c683e325285dbb9bb811b976611e24a9f742efb4256495d40` |
| Distributors | `b41019a7ca8860875ed10503d8279a1e8f24e0ad9681e7752a522128936560f3` |
| Marketer | `a643d66af775330122cf3c496b0e25d20856e508db820297920484d07264f746` |
| Payment | `4a38133f43cf7b054c827d25cf9d97c88001bc8ec1efd89ef5941fa22a00365e` |
| Webhooks | `8b1dcc54d6775d284518f368d59ecd10b1efcceb734d3bd53e485e920d711ada` |

When a source hash changes, re-run contract review rather than assuming the change is editorial.
