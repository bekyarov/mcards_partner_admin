# Feature Syndication and App Marketplace

## Document status

- Status: Proposed implementation specification
- Date: July 29, 2026
- Revision: August 3, 2026 — expanded to use the complete contracted feature
  distribution chain across the Admin, Marketer, and Distributors APIs
- Product: Partner Admin
- Scope: Agency feature assignment, Distributor app composition, mCards feature syndication, and production replacement of the hardcoded marketplace prototype
- API snapshot: [mCards API Contract Reference — July 23, 2026](../mcards-api-reference-2026-07-23.md)
- Source contracts:
  - [Admin API](../contracts/mcards/2026-07-23/admin.swagger.yaml)
  - [Marketer API](../contracts/mcards/2026-07-23/marketer.swagger.yaml)
  - [Distributors API](../contracts/mcards/2026-07-23/distributors.swagger.yaml)
- Related roadmap:
  - [Architecture-Aligned mCards Implementation Phases](architecture-aligned-mcards-implementation-phases-2026-07-23.md)
  - [Architecture-Aligned Maximum mCards Capability Scope](architecture-aligned-mcards-capability-scope-2026-07-23.md)
- Prototype UI source: `main` at commit `d04db624d45cefeb70e49a330d826f92e11252b8`

This specification defines how an Agency filters the features available to a
Distributor, how a Distributor decides which allowed apps are available to
install or pre-installed for its cardholders, and how that desired state is
reconciled through the mCards Admin, Marketer, and Distributors APIs.

The prototype UI on `main` is the visual and interaction baseline. Its
hardcoded catalog and browser-local state are not implementation authority and
must be replaced with server-provided catalog, entitlement, configuration, and
provider reconciliation state.

## 1. Product outcome

The finished capability has one narrowing distribution chain:

```text
mCards feature catalog
  → Admin syndication to the mapped Agency/Marketer business
  → Agency assignment to a locally governed Distributor
  → Distributor selection for the cardholder experience
       hidden
       available to install
       pre-installed
  → published and reconciled Distributor-card feature bundle
  → the same catalog/defaults for all cardholders in scope
```

The product boundary is:

- The Agency decides which apps a Distributor is allowed to offer.
- The Distributor cannot expand beyond the Agency-allowed set.
- The Distributor decides whether an allowed app is hidden, available for a
  cardholder to install, or pre-installed.
- This release does not provide Agency or Distributor feature selection for an
  individual cardholder.
- Cardholders inherit the published app policy for their Distributor card
  program. If the product keeps one Distributor-wide app policy, it must be
  reconciled to every mapped card program rather than an arbitrary first card.

## 2. Terms and state model

The words used in the local UI must not blur distinct provider resources.

| Term | Meaning |
|---|---|
| Catalog feature | A provider feature identified by `feature_uuid`, mapped to one stable local `featureKey`. |
| Syndication | The Admin-created relationship that makes one feature available to a business/Marketer, identified by `syndication_uuid`. |
| Distributor assignment | The Marketer relationship that makes one syndicated feature available to one Distributor, identified by `assignment_uuid`. |
| Card feature entry | The association between a catalog feature and a Distributor card, identified locally by `feature_uuid` and on the card by `bundled_feature_uuid`. |
| Agency allowed | Local Agency policy allows the Distributor to receive the feature and the provider assignment is desired. |
| Hidden | The Distributor does not offer the app to cardholders. The card feature should be unassigned. |
| Available | The Distributor offers the app for cardholder installation, but it is not part of the default installed bundle. |
| Pre-installed | The Distributor includes the app in the default cardholder bundle. |

The local Distributor app state is explicitly three-valued:

```ts
type AppInstallState = 'hidden' | 'available' | 'preinstalled';
```

The effective-state truth table is:

| Agency policy | Distributor intent | Provider card state | Cardholder result |
|---|---|---|---|
| Not allowed | Any stale value | Unassigned after cleanup | Unavailable and locked |
| Allowed | Hidden | Unassigned | Unavailable |
| Allowed | Available | Assigned with `bundled: false` | Available to install |
| Allowed | Pre-installed | Assigned with `bundled: true` | Pre-installed |

`available` and `preinstalled` are Distributor choices within the Agency
ceiling. An Agency removal overrides either choice immediately in the local
effective projection and queues downstream cleanup.

### 2.1 Operational modules are separate

The New Distributor prototype shows both operational modules and cardholder
apps in the Features step. They must remain separate concepts:

- Campaigns, Messages, Reports, and similar admin capabilities are local
  Partner Admin product entitlements unless explicitly mapped to an mCards
  feature.
- Home, Rewards, Partners, Wallet, QR Pay, and similar cardholder-facing apps
  are candidates for the mCards feature chain.
- A capability such as Round-up may have both an operator module and a
  cardholder app. Each side requires an explicit stable local key and mapping;
  visual similarity must not make them the same entitlement.

## 3. mCards API behavior

### 3.0 Contract-utilization policy

Partner Admin should use every contracted capability that contributes to the
feature distribution chain, but it must use each capability at the authority
level where mCards exposes it:

- Admin operations discover and maintain the upstream catalog, distribution
  settings, Marketer references, and feature syndications.
- Marketer operations discover the mapped Marketer's visible catalog,
  Distributors, cards, syndications, assignments, assignment-card coverage,
  and assignment summaries, and maintain assignment-level state.
- Distributors operations provide card-facing catalog detail and maintain the
  final assigned/bundled feature state and order for each Distributor card.
- List operations are fully paginated. A first page of 100 is never treated as
  complete provider state.
- Bulk operations are used where contracted. Adds with the same `bundled`
  target may be grouped per card, while patch and delete operations remain
  keyed by `bundled_feature_uuid`.
- Provider reads enrich evidence and presentation but never create local
  authorization. Provider writes require local authority, immutable desired
  state, preflight, operation-specific flags, and authoritative read-back.

"Use every capability" does not mean inventing enum values or claiming
unsupported mutations. Operations whose vocabularies, lifecycle semantics, or
actor authority remain undocumented are implemented behind a hard gate and
become dispatchable only after the corresponding contract decision is
approved.

### 3.1 Admin feature and syndication

The Admin API owns feature metadata, distribution policy, and syndication.

Relevant operations:

| Operation | Purpose |
|---|---|
| `GET /api/admin_api/v1/features` | Discover Admin-visible features. |
| `GET /api/admin_api/v1/features/{feature_uuid}` | Read authoritative feature detail and distribution metadata. |
| `GET /api/admin_api/v1/marketers` | Resolve provider Businesses/Marketers for reviewed local mappings. |
| `POST /api/admin_api/v1/features` and feature metadata/image operations | Create or maintain upstream catalog features through Platform Admin authority, not through Agency or Distributor self-service. |
| `PUT /api/admin_api/v1/features/{feature_uuid}/distribution` | Set `distribution_mode` and `marketer_assignment_mode`. |
| `GET /api/admin_api/v1/features/{feature_uuid}/syndications` | Read current syndications. |
| `POST /api/admin_api/v1/features/{feature_uuid}/syndications` | Syndicate a feature to `business_uuid`. |
| `PATCH /api/admin_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}` | Change syndication `assignment_mode` or `status`. |
| `DELETE /api/admin_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}` | Remove a syndication. |

The `business_uuid` is a provider identifier and must come from an approved,
connection-scoped Agency-to-Marketer mapping. A local Agency UUID, name, or
email is never substituted for it.

Upstream feature authoring and assets remain Platform Admin capabilities. An
Agency consumes the reviewed catalog and cannot create or rewrite provider
features merely to grant itself or a Distributor access.

The Admin contract does not enumerate distribution modes, assignment modes, or
syndication lifecycle rules. Partner Admin must not publish invented values.
Reads, status-only operations whose lifecycle is confirmed, and local desired
state remain usable. Distribution, assignment-mode, feature creation, and
syndication creation dispatch remain behind operation-specific gates until the
required vocabulary, duplicate behavior, lifecycle, and actor authority are
confirmed. Once confirmed, the adapter uses the exact Admin request shape and
reads back the feature and complete syndication collection.

### 3.2 Marketer assignment

The Marketer API carries a syndicated feature to a Distributor.

Relevant operations:

| Operation | Purpose |
|---|---|
| `GET /api/marketer_api/v1/features` | Read features visible to the mapped Marketer. |
| `GET /api/marketer_api/v1/features/{feature_uuid}` | Read the Marketer-visible feature detail. |
| `GET /api/marketer_api/v1/features/{feature_uuid}/syndications` | Read Marketer-visible syndications. |
| `GET /api/marketer_api/v1/marketers` | Confirm the authenticated Marketer reference. |
| `GET /api/marketer_api/v1/distributors` | Verify the provider Distributor belongs to the mapped Marketer. |
| `GET /api/marketer_api/v1/distributor_cards` | Discover Marketer-visible card programs for mapping and coverage checks. |
| `GET /api/marketer_api/v1/features/{feature_uuid}/syndications/{syndication_uuid}/assignments` | Read Distributor assignments. |
| `POST .../assignments` | Create an assignment with `distributor_uuid` and optional `card_assignment_mode`. |
| `PATCH .../assignments/{assignment_uuid}` | Change `card_assignment_mode`. |
| `DELETE .../assignments/{assignment_uuid}` | Remove the Distributor assignment. |
| `GET .../assignments/{assignment_uuid}/cards` | Read cards currently associated with the assignment. |
| `GET .../assignments/{assignment_uuid}/summary` | Read total and bundled card counts. |
| `PUT .../syndications/{syndication_uuid}/settings` | Change the syndication `assignment_mode` when the confirmed mode vocabulary and actor policy allow it. |

The schema example shows `card_assignment_mode: selected_cards`, but mode
values are not enumerated. Assignment-card endpoints are read-only: the
published contract has no operation for adding or removing an individual card
from an assignment.

Therefore:

- Agency selection can safely express Distributor-level desired assignment.
- Reference reads are used to prove the Marketer, Distributor, and card chain;
  names or browser-supplied UUIDs never substitute for reviewed mappings.
- Any provider workflow that claims explicit selected-card mutation is blocked
  until mCards supplies or confirms the missing contract.
- `selectedCardIds` may be stored as local desired-state or coverage evidence,
  but it is never serialized into a Marketer write that does not contract that
  field.
- Assignment-card and summary reads are reconciliation evidence. They do not
  authorize local access and do not imply that Partner Admin can mutate the
  returned card collection.
- Every assignment write must verify that the provider Distributor belongs to
  the mapped Marketer and maps to the locally governed Distributor.

### 3.3 Distributor card feature state

The Distributors API supplies the final program-level feature controls.

| Operation | Meaning |
|---|---|
| `GET /api/distributors/v1/features` | Read the caller-visible feature catalog. |
| `GET /api/distributors/v1/features/{feature_uuid}` | Read extended title, description, category, icon, color, and banner detail for one visible feature. |
| `GET /api/distributors/v1/distributor_cards/{distributor_card_uuid}/features` | Read feature and card-entry state for one program. |
| `POST .../features` with `feature_uuids[]` and `bundled` | Add feature entries to the card. |
| `PATCH .../features/{bundled_feature_uuid}` with `bundled` | Toggle an existing entry between assigned and bundled. |
| `DELETE .../features/{bundled_feature_uuid}` | Unassign the feature and remove the card association. |
| `PATCH .../features/order` | Atomically order the complete bundled-feature UUID list. |

The contract describes the two provider states as:

- assigned/inactive: card association exists and `bundled` is false;
- bundled/active: card association exists and `bundled` is true.

This product specification maps assigned/inactive to **available to install**
and bundled/active to **pre-installed**. That cardholder-app behavior must be
verified with mCards before production rollout because the API does not expose
or describe the cardholder install action itself.

The cardholder installation endpoint and per-cardholder installed-feature
state are outside this API snapshot. Partner Admin configures the program-wide
catalog and defaults; it does not claim to own cardholder installation state.

The list catalog is used for bounded marketplace discovery and filtering. The
feature-detail operation is fetched on demand for descriptions and richer
presentation rather than issuing one detail request for every list row. Local
DTOs may cache safe observed presentation metadata with evidence and expiry,
but provider visibility still does not create an Agency entitlement.

For publication, the reconciler uses the bulk-add capability efficiently:

- group currently unassigned `available` features into one or more
  `bundled: false` requests per card;
- group currently unassigned `preinstalled` features into one or more
  `bundled: true` requests per card;
- patch existing entries whose bundled state changes;
- delete existing entries whose effective state becomes hidden;
- finally send the complete ordered pre-installed
  `bundled_feature_uuids[]` collection when order differs.

Provider request-size and pagination limits are treated as adapter-owned
limits. Batches are deterministic and every batch receives its own durable
one-attempt child command.

### 3.4 Identifier chain

One UI app must retain the complete provider identity chain without exposing it
to the browser as authority:

```text
local featureKey
  ↔ connection-scoped feature_uuid
  → syndication_uuid
  → assignment_uuid + distributor_uuid
  → distributor_card_uuid
  → bundled_feature_uuid when assigned
```

`feature_uuid` and `bundled_feature_uuid` are not interchangeable. All provider
IDs are scoped by connection and environment.

### 3.5 End-to-end capability coverage

| Chain stage | Contracted capability used | Local role |
|---|---|---|
| Catalog discovery | Admin, Marketer, and Distributors feature list/detail reads | Normalize provider identity and presentation into reviewed local feature keys. |
| Business mapping | Admin Marketer references and Marketer self/reference reads | Prove the connection-scoped Agency-to-Marketer mapping. |
| Syndication | Admin syndication list/create/update/delete and distribution settings | Maintain or observe upstream availability under Platform-controlled command gates. |
| Distributor assignment | Marketer assignment list/create/update/delete and syndication settings | Reconcile Agency desired allow state to the mapped provider Distributor. |
| Assignment coverage | Marketer Distributor/card references, assignment cards, and summary | Detect coverage, divergence, and newly visible programs without claiming card mutation. |
| Card catalog and defaults | Distributors catalog/detail and card feature add/patch/delete/order | Reconcile hidden, available, pre-installed, and ordered program defaults. |

The chain is intentionally not one distributed transaction. Each stage records
its own desired hash, command/evidence, read-back, and reconciliation state so
partial completion can be resumed without replaying an ambiguous mutation.

## 4. Authority and trickle-down rules

Partner Admin remains authoritative for human authorization, local Agency
governance, feature policy, moderation, desired configuration, audit, and
command intent. mCards remains authoritative for the externally published
syndication, assignment, and card-bundle state.

The effective feature set is:

```text
effective Distributor features
  = active local Agency allow
  ∩ supported active local/provider feature mapping
  ∩ active mapped Marketer syndication
  ∩ reconciled or reconcilable Distributor assignment

effective cardholder catalog
  = effective Distributor features
  ∩ Distributor published app composition
```

Rules:

1. A Distributor can never self-grant an Agency entitlement.
2. Provider visibility never creates local authority.
3. A feature not allowed by the Agency is read-only and locked in Distributor
   Admin.
4. Removing an Agency allow immediately removes the feature from the local
   effective cardholder projection, even if provider cleanup is pending.
5. Provider cleanup after revocation may only downgrade or remove. It may never
   expand access.
6. All local and provider mutations are audited and followed by authoritative
   read-back.
7. Partial completion is expected; no API supplies one transaction across the
   whole chain.

## 5. Prototype UI source of truth

The following `main`-branch files at commit
`d04db624d45cefeb70e49a330d826f92e11252b8` are the required UI baseline.

| Surface | Main-branch source | Required reuse |
|---|---|---|
| Agency Distributor details | `app/networks/admin/distributors/[distributor]/page.tsx` | Breadcrumb, Distributor header, status, public landing/admin actions, launch preview, and lower tab strip. |
| Distributor details tabs | `components/admin/distributor-detail-tabs.tsx` | Horizontal icon tabs, active underline, accessible tab/panel relationships, and responsive overflow. |
| New Distributor flow | `app/networks/admin/distributors/new/page.tsx` and `components/admin/distributor-wizard.tsx` | Five-step full-screen wizard, left progress rail, center editor, sticky navigation, and live card/app preview. |
| New Distributor Features step | `components/admin/distributor-wizard.tsx` | Operational modules, App Store Availability summary, searchable Manage Apps dialog, Pre-Installed Apps grid, locked Home app, counts, and phone preview. |
| Distributor App Marketplace | `app/networks/[distributor]/admin/features/page.tsx` and `components/distributor/features-editor.tsx` | Sticky phone preview, Selected Apps and All Apps panels, app cards, Add/Added/locked states, and responsive grids. |
| Shared app preview | `components/distributor/features-editor.tsx` | Cardholder phone shell and app grid behavior driven by real published/draft state. |

The implementation should extract reusable presentational components rather
than copy the hardcoded catalog into three production surfaces:

```text
components/features/
  app-catalog-card.tsx
  app-catalog-grid.tsx
  app-picker-dialog.tsx
  app-state-badge.tsx
  app-phone-preview.tsx
  agency-feature-manager.tsx
  distributor-marketplace-editor.tsx
```

Icons and safe local fallback colors may remain local presentation metadata.
Titles, descriptions, categories, feature availability, entitlements, and
provider state must come from server DTOs.

## 6. Agency UX

### 6.1 New Distributor — Features step

The production New Distributor experience must restore the main-branch wizard
layout. Step 3 remains **Features**.

The step contains two explicitly separated areas:

#### Operational modules

The Agency selects the Partner Admin capabilities enabled in the new
Distributor workspace. These create local product entitlements and do not
silently create mCards feature assignments.

#### Cardholder apps

**App Store Availability** is the Agency-authoritative selection of apps the
new Distributor is allowed to offer.

The Manage Apps dialog retains:

- search by title, description, or category;
- result and selected counts;
- complete-row click targets;
- `Required`, `Allowed`, and `Not allowed` states;
- locked Home/core behavior;
- keyboard focus, dialog scrolling, and accessible labels.

**Pre-Installed Apps** in the provisioning wizard represents initial
Distributor configuration seeded by the Agency during handoff. It is not an
additional Agency entitlement:

- only Agency-allowed apps may be pre-installed;
- removing an app from availability also removes it from the initial
  pre-installed set;
- after provisioning, the Distributor owns ongoing hidden/available/
  pre-installed choices subject to moderation and Agency ceilings;
- the review step separately reports allowed and pre-installed counts.

Provisioning commits the local organization, governance relationship,
invitation, baseline entitlements, initial configuration draft/version, audit,
and outbox intent atomically. Provider assignment occurs asynchronously after
the required mCards mapping is active.

The success state must distinguish:

```text
Distributor created
Owner invitation created
8 apps allowed locally
4 apps selected as initial pre-installed defaults
mCards assignment waiting for Distributor mapping
```

### 6.2 Agency Distributor details — Features tab

The main-branch Distributor details page remains the shell. Add a dedicated
**Features** tab between **Card benefits** and **Configuration**:

```text
Transactions | Cardholders | Card benefits | Features | Configuration
```

The tab is the Agency's canonical ongoing feature-management surface for that
Distributor. It must be addressable as `?tab=features` or an equivalent
route-backed state so links, refresh, and browser navigation preserve the
selection. Provider-heavy data should load only when the Features tab is
activated.

The tab contains:

1. **Summary row**
   - apps allowed by Agency;
   - apps used by Distributor;
   - apps pre-installed;
   - provider assignments reconciled;
   - last successful provider observation.
2. **App Store Availability**
   - the same Manage Apps dialog used during provisioning;
   - Agency can change only allowed/not-allowed policy;
   - required/core apps remain locked according to catalog policy.
3. **Downstream state**
   - Distributor choice shown as Hidden, Available, or Pre-installed;
   - provider state shown as Pending, Assigned, Synchronized, Divergent,
     Blocked, or Cleanup pending;
   - Agency changes never masquerade as already reconciled provider state.
4. **Impact and recovery**
   - removing an app currently available or pre-installed requires an impact
     confirmation;
   - partial failures show safe command/reconciliation IDs and a retry or
     operator-review path;
   - the tab links to the Distributor Admin Marketplace for users also
     authorized to enter that workspace.

Recommended row/card projection:

| App | Agency | Distributor | Provider |
|---|---|---|---|
| Rewards | Allowed | Pre-installed | Synchronized |
| Partners | Allowed | Available | Synchronized |
| Round-up | Allowed | Hidden | Assignment ready |
| Linked Bank | Not allowed | Locked | Not assigned |

When the Agency removes an app used downstream, confirmation copy explains
that Partner Admin will:

- lock further Distributor changes immediately;
- remove the app from the effective local cardholder catalog;
- queue card-bundle cleanup;
- remove the Marketer assignment only after downstream cleanup is safe;
- retain audit and provider evidence.

## 7. Distributor App Marketplace UX

The main-branch App Marketplace page is the visual target:

- Distributor Admin navigation and page heading;
- sticky cardholder phone preview on the left;
- marketplace configuration on the right;
- responsive collapse on narrower screens;
- app cards with icon, title, description, category, and state badge.

The production page replaces the two-state `Add`/`Added` prototype with the
three real states:

```text
Hidden | Available | Pre-installed
```

Recommended composition:

1. **Pre-installed apps**
   - cards shown in published order;
   - sortable with accessible move controls as an alternative to drag/drop;
   - rendered in the default phone preview.
2. **Available in App Store**
   - allowed apps assigned with `bundled: false`;
   - shown in the phone preview's marketplace/add flow, not as default apps.
3. **Hidden allowed apps**
   - Agency allows the app, but the Distributor has chosen not to offer it.
4. **Not included by Agency**
   - read-only locked cards with a concise explanation;
   - never actionable through client-only state.

The phone preview needs a switch or clearly separate presentation for:

- default/pre-installed apps;
- apps discoverable through Add/App Store.

The editor operates on a local versioned `app_composition` draft. It does not
call mCards directly. The existing lifecycle remains:

```text
edit
  → save draft with expected revision
  → submit immutable version
  → approve when moderation requires it
  → publish locally
  → reconcile published state to mCards
```

Normal Distributor users should see one product-oriented publish/reconcile
action, not a list of raw UUID operations. Provider diagnostics and individual
command recovery belong in a secondary status/details surface.

## 8. Local data and configuration model

### 8.1 Existing foundations to retain

The current implementation already provides:

- `feature_catalog`;
- immutable entitlement grants and grant events;
- effective entitlement and contributing-source projections;
- versioned, moderated, published `app_composition`;
- connection-scoped local feature-to-provider mappings;
- card-bundle projections keyed by mapped Distributor card;
- one-attempt provider command intent, read-back, reconciliation, audit, and
  command flags;
- read-only Agency distribution diagnostics.

These foundations should be extended rather than bypassed with prototype
storage or a second entitlement system.

### 8.2 App composition schema v2

The current `enabled: boolean` cannot represent all three states. Introduce a
schema-versioned v2 document:

```json
{
  "homeTitle": "Welcome to Nova Market Co.",
  "modules": [
    {
      "key": "mcards.rewards",
      "installState": "preinstalled",
      "order": 0
    },
    {
      "key": "mcards.partners",
      "installState": "available",
      "order": 1
    }
  ]
}
```

Rules:

- absent module means hidden;
- an included module must be Agency-allowed at save, submit, publish, and
  provider dispatch time;
- `installState` is `available` or `preinstalled`;
- ordering sent to mCards includes the complete pre-installed/bundled set;
- catalog title and description are not copied into the authoritative intent;
  immutable rendered projections may snapshot safe display metadata when
  required for public/cardholder consistency.

Compatibility conversion:

| v1 | v2 |
|---|---|
| module present and `enabled: true` | `preinstalled` |
| module present and `enabled: false` | `available` |
| module absent | `hidden` |

### 8.3 Agency desired assignment

Agency selection needs a revisioned local desired projection separate from
observed provider state. It must retain:

- Agency and Distributor organization IDs;
- stable local feature key;
- desired allowed/not-allowed state;
- source and provenance;
- current effective entitlement/grant IDs;
- connection and approved Agency-Marketer mapping IDs;
- provider feature, syndication, Distributor, and assignment IDs when known;
- desired revision and content hash;
- reconciliation status, last attempt, safe error, and evidence;
- transfer treatment.

The provider projection also records the exact operation capability expected
to converge the row: Admin syndication create/update/remove, Marketer
assignment create/update/remove, Distributor card cleanup/publication, or
read-only observation. This prevents one generic "pending" state from hiding
which authority or external decision is actually required.

An Agency selection creates or transitions local entitlement history and
upserts provider desired state in one local transaction. It does not claim the
Marketer assignment succeeded until read-back proves it.

### 8.4 Multiple Distributor cards

The product policy in this specification is Distributor-wide. The same
published app composition applies to all cardholders in the Distributor.

Therefore the reconciler must:

- resolve every active mapped `distributor_card_uuid`;
- compare reviewed local mappings with the fully paginated Marketer
  Distributor-card reference list and assignment-card coverage;
- compare each card's current feature state with the same published intent;
- create one durable child plan per card;
- surface newly provider-visible but unmapped cards for mapping review rather
  than adopting them from provider visibility alone;
- reconcile newly approved/mapped cards automatically;
- never silently select `mappedCards[0]`.

If future product requirements allow per-program catalogs, configuration roots
must gain an explicit local program scope. That expansion is not inferred in
this release.

## 9. Local API contracts

Purpose-built Partner Admin endpoints expose local DTOs and never proxy raw
mCards payloads.

### 9.1 Shared catalog

```http
GET /api/v1/features/catalog
```

Returns stable local catalog keys and safe presentation metadata filtered by
the caller's selected workspace and purpose.

### 9.2 New Distributor

Extend:

```http
POST /api/v1/organizations/{agencyId}/distributors
```

With:

```json
{
  "allowedFeatureKeys": ["mcards.rewards", "mcards.partners"],
  "initialAppComposition": {
    "modules": [
      {
        "key": "mcards.rewards",
        "installState": "preinstalled",
        "order": 0
      },
      {
        "key": "mcards.partners",
        "installState": "available",
        "order": 1
      }
    ]
  }
}
```

The idempotency request hash includes both fields.

### 9.3 Agency Distributor Features tab

```http
GET /api/v1/organizations/{agencyId}/distributors/{distributorId}/features
```

Returns:

```ts
type AgencyDistributorFeatureModel = {
  revision: number;
  distributor: { id: string; name: string };
  summary: {
    allowed: number;
    used: number;
    preinstalled: number;
    providerReady: number;
    providerTotal: number;
  };
  features: Array<{
    featureKey: string;
    title: string;
    description: string | null;
    category: string | null;
    iconUrl: string | null;
    required: boolean;
    agencyAllowed: boolean;
    distributorState: 'hidden' | 'available' | 'preinstalled';
    providerState:
      | 'not_assigned'
      | 'pending'
      | 'assigned'
      | 'synchronized'
      | 'divergent'
      | 'blocked'
      | 'cleanup_pending';
    providerMessage: string | null;
  }>;
  observedAt: string | null;
};
```

```http
PUT /api/v1/organizations/{agencyId}/distributors/{distributorId}/features
Idempotency-Key: <uuid>
```

```json
{
  "expectedRevision": 4,
  "allowedFeatureKeys": [
    "mcards.rewards",
    "mcards.partners",
    "mcards.wallet"
  ]
}
```

The complete-set update makes removal explicit, rejects duplicate/unknown
keys, applies optimistic concurrency, records before/after hashes, and returns
the local result plus reconciliation status.

### 9.4 Distributor Marketplace

```http
GET /api/v1/distributors/{distributorId}/configuration/apps
PUT /api/v1/distributors/{distributorId}/configuration/apps
POST /api/v1/distributors/{distributorId}/configuration/apps/submit
POST /api/v1/distributors/{distributorId}/configuration/apps/publish
GET /api/v1/distributors/{distributorId}/configuration/apps/reconciliation
```

These may wrap the existing generic configuration services, but the browser
receives a marketplace DTO rather than editing raw JSON.

## 10. Provider command planning

For each Agency-allowed feature and mapped card, the desired transition is:

| Current provider state | Desired state | Command |
|---|---|---|
| Unassigned | Hidden | No-op |
| Unassigned | Available | Add with `bundled: false` |
| Unassigned | Pre-installed | Add with `bundled: true` |
| Assigned false | Hidden | Delete by `bundled_feature_uuid` |
| Assigned false | Available | No-op |
| Assigned false | Pre-installed | Patch `bundled: true` |
| Bundled true | Hidden | Delete by `bundled_feature_uuid` |
| Bundled true | Available | Patch `bundled: false` |
| Bundled true | Pre-installed | No-op |

After state convergence, send the complete ordered list of pre-installed
`bundled_feature_uuid` values when order differs.

The planner consumes all pages of catalog, card-feature, syndication, and
assignment collections before declaring absence or convergence. It uses
on-demand feature detail for rich marketplace presentation and uses Marketer
assignment-card and summary reads to compare reported coverage with the mapped
card set.

For each mapped card, commands are planned in dependency order:

1. bulk-add all currently unassigned available features with `bundled: false`;
2. bulk-add all currently unassigned pre-installed features with
   `bundled: true`;
3. patch existing card entries that must move between available and
   pre-installed;
4. delete card entries that are no longer effectively allowed or are hidden;
5. read back the complete card-feature collection;
6. send the complete bundled-feature order if it differs;
7. read back again and finalize the card child plan.

Bulk requests are split deterministically at the adapter's confirmed maximum.
A partial bulk response is reconciled by feature identity and never assumed to
have applied to every requested feature.

One publish may require multiple provider commands and can partially complete.
The orchestration record must retain:

- parent reconciliation ID;
- immutable published configuration version/hash;
- mapped card set and mapping revision;
- child command IDs and dependency order;
- preflight snapshot hashes;
- dispatched/no-op/failed/ambiguous/reconciled state;
- authoritative read-back evidence;
- safe resume and compensation state.

No provider mutation is automatically retried after transport ambiguity.

### 10.1 Agency assignment reconciliation

For each allowed feature:

1. Verify local governance, permission, and approved Agency-Marketer mapping.
2. Read the fully paginated Admin feature catalog and authoritative feature
   detail through the connection-scoped local feature mapping.
3. Confirm the mapped `business_uuid` against Admin Marketer references.
4. Read the complete Admin syndication collection for the feature.
5. When the reviewed syndication is absent, create it only through Platform
   Admin authority and only after the syndication-create gate is approved.
6. When distribution or syndication assignment modes differ, update them only
   from a provider-confirmed allowlist and approved immutable intent.
7. Read back the Admin feature and complete syndication collection.
8. Through the Marketer API, confirm the visible feature, syndication,
   Marketer, Distributor, and Distributor-card reference chain.
9. Read the complete assignment collection for the syndication.
10. Create the assignment only when absent and approved by the Marketer
    command gate; update `card_assignment_mode` only when a confirmed mode is
    required and differs.
11. Read back assignment identity/status, assignment cards, and summary.
12. Mark the local provider assignment projection reconciled only when the
    exact feature → business → syndication → Distributor chain matches.

For removal:

1. Apply the local Agency deny/lock immediately.
2. Queue card-bundle downgrade/removal for every mapped card.
3. Verify card cleanup through complete Distributors card-feature read-back
   and compare Marketer assignment-card/summary coverage.
4. Delete the Marketer assignment when safe and approved.
5. Read back the complete assignment collection and verify absence.
6. Remove or deactivate the Admin syndication only when no other locally
   approved Distributor or downstream consumer requires it and Platform policy
   explicitly authorizes that operation.
7. Read back the Admin syndication collection and complete reconciliation.

Marketer syndication settings are used when the confirmed assignment policy
requires them. They are not used as a substitute for Admin syndication or for
missing assignment-card mutation.

A removal-only system compensation path may act after local entitlement
revocation. It is constrained to downgrade/delete, requires the revocation
event as evidence, and cannot add or bundle a feature.

## 11. Authorization and safety

Minimum local permissions:

| Action | Permission |
|---|---|
| View Agency Distributor Features tab | `partner.distributors.read` plus an active governance path; provider diagnostics additionally require `partner.integrations.read`. |
| Change Agency allowed features | Introduce or approve a dedicated critical Agency entitlement-management permission; do not rely on UI access alone. |
| Edit Distributor app composition | `distributor.configuration.write`. |
| Submit/publish Distributor app composition | `distributor.configuration.publish`, moderation rules, and effective entitlements. |
| Execute provider assignment writes | Approved Agency/Marketer policy, critical permission, active command flag, valid mapping, and no transfer ambiguity. |
| Execute Distributor feature writes | Existing Distributor publish permission, active feature command flag, entitlement, mapping, preflight, and approved published version. |

Every route:

- authenticates the user and selected workspace;
- validates current Agency governance or direct Distributor access;
- scopes the Distributor, connection, Marketer, and card mappings locally;
- rejects stale revisions and cross-tenant IDs;
- sends provider credentials only from server adapters;
- records audit, idempotency, command, and request correlation;
- returns stable safe errors without raw provider bodies or credentials.

Distributor transfer ambiguity blocks all expansion writes. Transfer
reconciliation explicitly treats Agency entitlements, Marketer assignments,
published configuration, and mapped card bundles.

## 12. UI states and accessibility

All three surfaces implement:

- initial loading skeleton;
- true empty catalog;
- no Agency-Marketer mapping;
- Distributor mapping required;
- local entitlement pending;
- provider assignment pending;
- provider unavailable/degraded without false empty state;
- unsupported/unmapped feature;
- locked by Agency;
- draft differs from published;
- moderation pending/rejected;
- provider synchronization pending;
- partial failure, ambiguity, divergence, and recovery;
- optimistic revision conflict;
- success confirmed by read-back.

Accessibility requirements:

- tabs use correct `tablist`, `tab`, `tabpanel`, `aria-selected`, and keyboard
  behavior;
- cards implemented as buttons expose their state in accessible names;
- the three-state control is keyboard operable and not color-only;
- dialog focus is trapped and returns to Manage Apps;
- result counts use a polite live region;
- locked states explain why;
- phone preview is supplementary and does not contain the only representation
  of current selections;
- drag/drop ordering always has move-up/move-down controls.

## 13. Implementation sequence

### Phase 1 — production UI extraction

1. Restore the main-branch Distributor details shell and wizard layout without
   restoring fixture authority.
2. Extract shared app catalog cards, picker dialog, state badges, and phone
   preview.
3. Add the Features tab to Distributor details.
4. Make the tab selection linkable and lazily load the feature projection.

### Phase 2 — local three-state model

1. Add app-composition schema v2.
2. Add v1-to-v2 compatibility parsing and migration tests.
3. Build purpose-specific Agency and Distributor marketplace DTOs.
4. Replace raw JSON editing on App Marketplace with the extracted UI.
5. Preserve draft, moderation, publication, and rollback behavior.

### Phase 3 — Agency entitlements

1. Add bulk Agency allow-set query/mutation services.
2. Extend New Distributor provisioning with allowed features and initial app
   composition in its idempotent local transaction.
3. Implement impact confirmation and append-only grant lifecycle.
4. Add Agency feature summary, history, and transfer treatment.

### Phase 4 — Distributor bundle reconciliation

1. Extend add commands to accept `bundled: false`.
2. Add fully paginated catalog/detail and per-card state reads.
3. Use deterministic bulk adds for available and pre-installed groups, then
   reconcile patch/delete/order transitions for every mapped card.
4. Add assignment-card/summary coverage comparison for mapped cards and flag
   newly visible unmapped programs for review.
5. Add parent orchestration, order convergence, partial resume, and
   removal-only compensation.
6. Replace row-by-row raw provider actions with one product-level
   publish/reconcile workflow.

### Phase 5 — Admin/Marketer chain

1. Complete paginated Admin/Marketer catalog, feature-detail, Marketer,
   Distributor, Distributor-card, syndication, assignment, assignment-card,
   and summary reads.
2. Confirm mode vocabularies, create/duplicate/lifecycle behavior, and Agency
   command authority.
3. Implement guarded Admin distribution settings and syndication
   create/update/status/remove operations required for mapped features.
4. Implement guarded Marketer syndication-settings and assignment
   create/update/delete operations.
5. Reconcile feature → business → syndication → Distributor assignment →
   assignment coverage → mapped cards → card bundle.
6. Keep upstream provider feature authoring in the existing Platform Admin
   feature lifecycle while Agency and Distributor surfaces consume its mapped
   results.
7. Add operation-specific command flags, diagnostics, runbooks, and cohort
   rollout rather than one flag that enables the entire chain.

### Phase 6 — production closure

1. Remove hardcoded marketplace arrays and localStorage authority.
2. Test direct, inherited, platform, support, unrelated-tenant, suspended, and
   transfer-ambiguous authorization.
3. Add route, application, provider-adapter, reconciliation, accessibility,
   and end-to-end tests.
4. Prove provider outage, timeout ambiguity, partial completion, revocation,
   and recovery behavior.
5. Update implementation progress, traceability, operation registry, flags,
   and support documentation.

## 14. Acceptance criteria

1. Agency Admin can select initial allowed apps in the production New
   Distributor Features step using the main-branch UI pattern.
2. Provisioning atomically records local entitlements and initial Distributor
   app intent without claiming asynchronous mCards success.
3. Agency Distributor details contains a dedicated Features tab in the
   main-branch tab strip.
4. The Features tab edits Agency allowed/not-allowed state and displays
   Distributor and provider downstream state separately.
5. Distributor Admin uses the main-branch App Marketplace visual design backed
   by production APIs and versioned configuration.
6. Distributor can select hidden, available, or pre-installed only for
   Agency-allowed apps.
7. Adding an available app sends `bundled: false`; adding a pre-installed app
   sends `bundled: true`.
8. Available ↔ pre-installed transitions patch the existing
   `bundled_feature_uuid`; hidden removes the association.
9. Ordering sends the complete pre-installed bundle and reconciles read-back.
10. Agency revocation locks the app immediately and safely cleans every mapped
    card before removing the Marketer assignment.
11. No browser receives mCards credentials or treats provider visibility as
    local authority.
12. Partial provider failure is visible, resumable, audited, and never reported
    as complete.
13. A Distributor with multiple mapped cards receives the same published
    policy on every card in this release.
14. No endpoint or UI claims per-cardholder feature administration or exposes
    an uncontracted cardholder installation operation.
15. All paginated provider collections are exhausted before absence,
    assignment coverage, cleanup, or synchronization is reported as complete.
16. Unassigned available and pre-installed features use deterministic bulk
    adds with `bundled: false` and `bundled: true` respectively; partial
    responses are reconciled by feature identity.
17. Admin distribution/syndication and Marketer assignment/settings operations
    use exact approved provider values and remain independently gated.
18. Marketer assignment-card and summary operations are used as observation
    and reconciliation evidence and are never presented as card-mutation
    authority.
19. Provider-visible Distributor cards do not become locally governed or
    mapped without an explicit reviewed local mapping.
20. Upstream feature creation and metadata/assets remain Platform Admin
    operations; Agency and Distributor actors consume mapped catalog entries
    without gaining upstream authoring authority.

### 14.1 Implementation status — 2026-08-03

The application implementation now covers phases 1–5 behind fail-closed
server flags:

- migrations `0042`–`0047` add catalog, Agency policy/history, provider desired
  projections, operation-specific gates, and durable parent/card
  reconciliation;
- Agency provisioning and Distributor details use the production feature
  picker, impact confirmation, transfer treatment, immutable policy history,
  and the critical `partner.features.manage` permission;
- Distributor App Marketplace stores v2 hidden/available/pre-installed intent,
  publishes through moderation, and reconciles every mapped card;
- Admin distribution/syndication and Marketer assignment/settings adapters use
  immutable intents, exact operation flags, complete pagination, one-attempt
  dispatch, and authoritative read-back;
- Agency deny events run removal-only outbox compensation: all-card cleanup,
  then a Platform-reviewed Marketer removal intent. Admin syndication is
  retained by default because it may be shared;
- integration coverage includes multi-card replay, partial divergence,
  transport ambiguity, impact-confirmation conflicts, projection ordering, and
  stale assignment-removal rejection.

Production enablement is still a rollout action, not a code default. The
operation flags remain off until the provider contract decisions below and the
selected UAT cohort are approved.

## 15. Contract and product decisions still required

| Decision | Required before | Safe default |
|---|---|---|
| Confirm that assigned/inactive is the provider state surfaced as cardholder-installable. | Production use of `available`. | Persist local intent; keep provider publication off or limited to verified UAT cohort. |
| Enumerate Admin `distribution_mode`, `marketer_assignment_mode`, syndication `assignment_mode`, and Marketer `card_assignment_mode`. | Admin/Marketer writes. | Reads and local desired state only. |
| Confirm Admin feature and syndication creation duplicate/idempotency, lifecycle, and partial-failure behavior. | Provider feature or syndication creation. | Consume existing linked features/syndications; do not dispatch create. |
| Confirm whether Agency actors execute Marketer commands directly, request them, or require platform moderation. | Resolved for this release. | Agency requests immutable intent; Platform reviews and executes. |
| Confirm how newly created Distributor cards join an assignment when assignment-card mutation is absent. | Automatic multi-card rollout. | Block with a clear mapping/contract state; do not claim selected-card control. |
| Decide whether Home is a local core app, an mCards feature, or both. | Catalog seeding and required-state logic. | Keep Home locally required and do not invent a provider UUID. |
| Approve the dedicated Agency permission for feature entitlement management. | Resolved for this release. | `partner.features.manage` is critical and excluded from Partner Operator. |
| Confirm cardholder install/uninstall ownership and API, if Partner Admin must display installed-per-person state later. | Any per-cardholder feature claim. | Program-wide catalog/defaults only. |
