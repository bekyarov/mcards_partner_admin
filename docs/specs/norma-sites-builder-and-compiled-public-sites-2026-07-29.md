# Norma Sites — Site Builder and Compiled Public Sites

## Document status

- Status: Proposed focused implementation plan
- Date: July 29, 2026
- Product: Partner Admin
- Parent plan: [Architecture-Aligned mCards Implementation Phases](architecture-aligned-mcards-implementation-phases-2026-07-23.md)
- Source scope: [Architecture-Aligned Maximum mCards Capability Scope](architecture-aligned-mcards-capability-scope-2026-07-23.md)
- Detailed architecture: [Site Builder, Sections, Publishing, and Domains](../architecture/08-site-builder-publishing-and-domains.md)
- Product specifications: [Site Builder Architecture and Publishing](site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md) and [Custom Domains for Public Sites](custom-domains-public-sites-2026-07-15_12-32-39_EEST.md)

## 1. Purpose

This document extracts Norma phases N02 and N03 into one independently deliverable product slice:

> Authorized Agency and Distributor users can build, preview, compile, publish, route, recover, and operate public sites without implementing the rest of Norma.

The slice is named **Norma Sites**. It owns the site builder and the immutable public-site runtime. It does not own Distributor applications, contact management, enrollment, campaigns, communication delivery, cardholder identity, or card issuance.

This is a completion-boundary plan, not a time estimate. Each `NS` phase is intended to be small enough for one persistent implementation goal.

## 2. Review of the parent Norma plan

The parent plan correctly places the core capability in:

- **N02:** site document model, section registry, drafts, and builder;
- **N03:** assets, moderation, publication, routes, and custom domains.

The focused plan keeps those boundaries and makes five details explicit:

1. **Agency and Distributor page profiles differ.** The shared engine must not imply identical public sites.
2. **Compiled output is a named artifact.** Public rendering consumes an immutable compiled site bundle, not a draft or an editor-shaped document.
3. **Builder views and public pages are enumerated.** The parent phases describe capabilities but not the complete product surface.
4. **Form execution is an integration boundary.** The builder may present and bind application, signup, and contact experiences, but this slice does not persist or process their submissions.
5. **Prototype retirement is route-by-route.** Existing public and builder fallbacks are removed only after the corresponding compiled route is verified.

## 3. Outcome and release boundary

Norma Sites is complete when:

- an existing Agency or Distributor organization can receive a site from an approved preset;
- an authorized user can edit a durable working draft with recoverable optimistic concurrency;
- every supported public page can be assembled from the typed twenty-section registry;
- exact draft revisions can be previewed privately on desktop, tablet, and mobile;
- publication compiles an immutable, reproducible, validated site bundle;
- direct and Agency-moderated publication both preserve the exact approved revision;
- public requests resolve only an active route claim or verified hostname to the current published bundle;
- a previous version can be previewed and republished as a new rollback version;
- unknown hosts, unknown paths, unpublished sites, private assets, and drafts fail closed;
- the Agency and Distributor public page and routing matrices pass end to end.

Norma Sites does not require an mCards API call. Public operational data, when enabled, comes only from approved local public projections.

## 4. In scope

### 4.1 Authoring and governance

- Agency and Distributor site capability profiles.
- One first-release Agency acquisition preset.
- One first-release general Distributor preset.
- Typed pages and the approved twenty section types.
- Section variants, semantic theme, navigation, footer, SEO, and social metadata.
- One shared optimistic-concurrency working draft per site.
- Page and section creation, editing, ordering, visibility, and removal within profile rules.
- Reusable content, immutable content-entry versions, and usage inspection.
- Agency-governed packages with inherited, overrideable, and locked field ownership.
- Public-safe data-binding contracts and explicit missing/degraded behavior.
- Private assets, signed upload, validation, scan state, derivatives, and reference protection.
- Validation, accessibility diagnostics, exact-revision preview, direct publication, moderation, history, and rollback-by-republication.

### 4.2 Compilation and public delivery

- Deterministic compilation from a validated revision into an immutable published site bundle.
- Stable content hashing and exact renderer/schema version references.
- Platform route claims, slug reservations, aliases, redirects, and tombstones.
- Default public origins and verified custom domains.
- Exact-host lookup, primary-domain redirects, canonical URLs, and TLS/domain state.
- Public rendering from the compiled bundle only.
- Sitemap, robots, canonical, Open Graph, and optional FAQ structured-data output.
- Cache keys, invalidation, reconciliation, diagnostics, and recovery.

### 4.3 Existing route replacement

The slice replaces prototype authority behind these existing entry points:

| Existing entry point | Norma Sites responsibility |
|---|---|
| `/networks/admin/landing` | Agency builder entry |
| `/networks/admin/landing/live` | Agency preview/version inspection entry |
| `/networks/[distributor]/admin/landing` | Distributor builder entry |
| `/networks/[distributor]` | Distributor published home |
| `/networks/[distributor]/sign-up` | Distributor published Signup page and form-runtime handoff |
| `/networks/sign-up` | Agency published Application page and form-runtime handoff |
| `/networks/sign-up/onboarding` | Preserve as an external application-flow handoff; its workflow is outside this slice |

The final platform URL structure is implemented through route claims. These legacy paths may remain active aliases; they are not site identities.

## 5. Explicitly out of scope

- Public application persistence, review, approval, and Distributor provisioning from N01.
- Contact/person records, consent ledgers, suppressions, and imports from N04.
- Enrollment, verification, cardholder identity binding, and issuance from N05.
- Campaign, offer, and journey authoring or provider publication from N06–N07.
- Cardholder app and self-service from N08.
- Payment, round-up, and acquisition execution lanes from N09.
- Arbitrary HTML, JavaScript, CSS, third-party scripts, plugins, or customer-authored renderers.
- A free-positioned canvas, arbitrary page nesting, or real-time multi-cursor editing.
- Per-tenant Next.js builds or deployments.
- DNS registrar automation.
- Editing operational facts from the site builder.

If an out-of-scope module does not yet provide a required public binding, the builder displays the dependency as unavailable and blocks only the section or publication that requires it. It must not synthesize fixture data in production.

## 6. Dependencies

### 6.1 Required before production enablement

- Local organization identity and stable Agency/Distributor ownership.
- Server-created request context and deny-by-default authorization.
- Membership permissions for site read, edit, preview, submit, review, publish, rollback, asset, slug, and domain actions.
- Audit, idempotency, outbox, leased jobs, and support diagnostics.
- Moderation policy/version support from Mensa M01.
- Object storage, scanning adapter, derivative worker, cache, and domain-provider adapter.

Development may begin against stable ports before every infrastructure adapter is live. Public enablement may not.

### 6.2 Optional upstream projections

These inputs are consumed only if their owning module has published a public-safe immutable projection:

- card product and wallet availability;
- benefits, offers, and campaigns;
- eligibility summary;
- approved public impact metrics;
- immutable application, signup, or contact flow versions.

The site module stores a pinned reference or an explicitly allowlisted dynamic binding. It does not own the upstream resource.

### 6.3 Transfer behavior

A Distributor owns its site, route claims, assets, content, versions, and custom domains through its stable organization ID. A change of governing Agency:

- does not change the site ID or public route automatically;
- does not transfer ownership to the new Agency;
- preserves published history;
- reevaluates inherited/locked package references and moderation policy;
- blocks affected edits or publication until incompatible governed references are resolved;
- never silently rewrites the current published bundle.

## 7. Meaning of “compiled public site”

A compiled site is not a tenant-specific application deployment. It is an immutable runtime artifact created by the publication command.

```text
Persisted draft or submitted revision
        │
        ├── capability/profile validation
        ├── page/section/schema validation
        ├── ownership and moderation validation
        ├── content/package resolution
        ├── asset and binding resolution
        ├── route and metadata compilation
        └── canonical serialization + content hash
        ▼
Immutable PublishedSiteBundle
        │
        ├── platform route
        ├── default tenant domain
        └── verified custom domain
```

### 7.1 Compiler input

- stable site and owner identity;
- site type and exact capability-profile version;
- exact draft or submitted revision;
- site-document schema version;
- exact section definition and renderer versions;
- pinned local, library, inherited, and locked content;
- validated immutable asset identities;
- allowlisted binding definitions and public DTOs;
- moderation policy and decision provenance;
- primary route/domain metadata used for canonical generation.

### 7.2 Compiler output

```ts
type PublishedSiteBundle = {
  siteId: string;
  siteType: "agency" | "distributor";
  versionId: string;
  versionNumber: number;
  schemaVersion: number;
  capabilityProfileVersion: number;
  contentHash: string;
  compiledAt: string;
  pagesByPath: Record<string, CompiledPage>;
  navigation: CompiledNavigation;
  footer: CompiledFooter;
  theme: CompiledTheme;
  assetManifest: CompiledAssetReference[];
  bindingManifest: CompiledBindingReference[];
  metadataManifest: CompiledMetadata;
  rendererManifest: CompiledRendererReference[];
  provenance: CompiledSiteProvenance;
};
```

The stored bundle contains enough information to reproduce all editorial output. Dynamic bindings are exceptions: the bundle records their exact resolver contract, cache policy, freshness policy, and degraded output.

### 7.3 Compilation invariants

- The same normalized inputs produce the same canonical content hash.
- The compiler never reads browser local storage.
- Unknown page, section, variant, binding, renderer, schema, or asset states fail compilation.
- Published assets are immutable identities; delivery URLs are resolved separately.
- Publication and the `published_version_id` pointer update commit atomically.
- Cache invalidation and optional pre-render warming run after commit through the outbox.
- A compilation or cache failure never exposes the draft or replaces the last good version.
- Runtime rendering never falls back to a preset, fixture, or synthesized tenant.

The first release may render the bundle through server rendering and caching. Pre-rendered HTML is an optimization, not a correctness requirement.

## 8. Site capability profiles

### 8.1 Agency acquisition site

The Agency site recruits and informs prospective Distributor organizations.

| Public page | Page type | Requirement | Default path | Main job |
|---|---|---:|---|---|
| Home | `home` | Required | `/` | Explain the Agency program and drive application/contact actions |
| How it works / About | `about` | Recommended | `/about` | Explain the model, qualification, launch process, and Agency relationship |
| FAQ | `faq` | Recommended | `/faq` | Answer organization-level commercial, eligibility, timing, and support questions |
| Application | `signup` | Required | `/apply` | Present an application-flow binding or approved external handoff |
| Contact | `contact` | Optional | `/contact` | Present a contact-flow binding or public contact information |
| Legal | `legal` | Required | `/legal` | Present privacy, terms, disclosures, and network attribution |

First-release Agency sites do not use `card`, `benefits`, or Distributor-specific operational bindings unless a later capability-profile version explicitly permits them.

### 8.2 Distributor acquisition site

The Distributor site recruits and informs prospective cardholders or members.

| Public page | Page type | Requirement | Default path | Main job |
|---|---|---:|---|---|
| Home | `home` | Required | `/` | Introduce the program and drive signup |
| Card | `card` | Recommended | `/card` | Explain the card, usage, wallet availability, and supported features |
| Benefits | `benefits` | Recommended | `/benefits` | Present benefits, rewards, offers, or community impact |
| About | `about` | Optional | `/about` | Explain the Distributor and its relationship to the program |
| FAQ | `faq` | Recommended | `/faq` | Answer eligibility, usage, security, and support questions |
| Signup | `signup` | Required | `/sign-up` | Present a pinned signup-flow binding or approved handoff |
| Contact | `contact` | Optional | `/contact` | Present a contact-flow binding or public contact information |
| Legal | `legal` | Required | `/legal` | Present privacy, terms, disclosures, and governed network content |

### 8.3 Shared public page rules

- One Home page exists and its path is `/`.
- One required Signup/Application page and one required Legal page exist.
- Functional behavior follows `pageType`, not the editable page name or path.
- Required pages cannot be deleted.
- Paths are normalized and unique within the site.
- Reserved admin, API, auth, preview, and internal-rendering prefixes are rejected.
- Disabled pages are omitted from navigation, sitemap, and public resolution.
- Internal links are origin-relative so they work on every active hostname.
- Unknown paths return the compiled site’s generic 404 without tenant leakage.
- An enabled form section must pin a compatible immutable flow version. Without one, the page may contain an approved CTA handoff, but the builder must not invent a form backend.

### 8.4 Default preset compositions

The presets provide useful initial structures without retaining ownership of customer-edited content.

| Agency page | Default section sequence |
|---|---|
| Home | Hero → Program introduction → How it works → Statistics/proof → Logo strip → CTA banner |
| How it works / About | Hero → Program introduction → How it works → Testimonials → CTA banner |
| FAQ | Hero → FAQ → Contact information → CTA banner |
| Application | Hero → Eligibility → Signup form or application handoff → FAQ → Legal disclosure |
| Contact | Hero → Lead/contact form or contact handoff → Contact information → FAQ |
| Legal | Legal disclosure → Rich content → Contact information |

| Distributor page | Default section sequence |
|---|---|
| Home | Hero → Card showcase → Benefits grid → How it works → Rewards/perks → CTA banner |
| Card | Hero → Card showcase → App showcase → Eligibility → FAQ → CTA banner |
| Benefits | Hero → Benefits grid → Rewards/perks → Community impact → Statistics/proof → CTA banner |
| About | Hero → Program introduction → Media/text → Testimonials → Logo strip |
| FAQ | Hero → FAQ → Contact information → CTA banner |
| Signup | Hero → Eligibility → Signup form or signup handoff → Benefits grid → FAQ → Legal disclosure |
| Contact | Hero → Lead/contact form or contact handoff → Contact information → FAQ |
| Legal | Legal disclosure → Rich content → Contact information |

### 8.5 Public system states

These are runtime states, not customer-editable pages:

| State | Public behavior |
|---|---|
| Unknown host or route claim | Generic platform 404 with no tenant lookup details |
| Known site, unknown or disabled page path | Site-branded generic 404 from the compiled bundle |
| Active route, no published version | Neutral “Site not published” response; never render the draft |
| Suspended or archived site | Generic unavailable response according to policy; no tenant-sensitive reason |
| Alias origin or path | Permanent or policy-selected redirect to the primary origin/path, preserving query |
| Preview | Private exact-revision render with preview chrome and `noindex` |
| Dynamic binding empty/degraded | Compile-declared hide, fallback, or unavailable presentation |
| Form success/error | Render the pinned form runtime’s safe result state inside the compiled page; submission state remains outside the site module |
| Unsupported/corrupt bundle | Fail closed, retain the last good pointer where possible, and alert support |

## 9. Section coverage

The first release implements the complete approved registry:

| Purpose | Section types |
|---|---|
| Introduce and explain | `hero`, `program_introduction`, `how_it_works`, `rich_content`, `media_text` |
| Demonstrate product | `card_showcase`, `app_showcase`, `benefits_grid`, `eligibility`, `rewards_perks`, `community_impact` |
| Establish proof | `statistics_proof`, `testimonials`, `logo_strip`, `faq` |
| Convert | `signup_form`, `lead_contact_form`, `cta_banner` |
| Support and legal | `contact_information`, `legal_disclosure` |

Each `(section type, definition version)` has:

- a bounded Zod content schema;
- a bounded appearance/settings schema;
- allowed site types and page types;
- stable variants and item limits;
- supported bindings;
- accessible editor controls;
- preview and public renderers;
- migration and renderer-retention rules;
- unit, accessibility, responsive, and visual-regression fixtures.

## 10. Builder page and view inventory

These are logical product views. They may be routes, tabs, drawers, or panels inside the editor shell, but each requires a directly testable state.

| Builder view | Agency user | Distributor user | Required behavior |
|---|---:|---:|---|
| Site overview | Yes | Yes | Status, public origins, current version, pending changes, last publication, primary actions |
| Preset/setup | Yes | Yes | Create initial site; compare before destructive replace/merge |
| Pages | Yes | Yes | Add allowed page, enable/disable, rename, path, navigation visibility, reorder |
| Section outline | Yes | Yes | Add by purpose, choose variant, enable, reorder, duplicate where allowed, remove |
| Content inspector | Yes | Yes | Typed fields, rich content, CTAs, links, inline validation |
| Design inspector | Yes | Yes | Variant, semantic appearance, spacing, width, tone, alignment |
| Data inspector | Yes | Yes | Select compatible public binding; show source, version, freshness, and degraded behavior |
| Theme and branding | Yes | Yes | Logo, approved fonts, semantic colors, typography, shape, density, contrast |
| Navigation and footer | Yes | Yes | Relative destinations, legal links, support content, attribution |
| SEO and social | Yes | Yes | Titles, descriptions, canonical preview, social image, indexability |
| Content library | Yes | Yes | Create new immutable entry version, inspect usage, explicitly adopt latest |
| Governed packages | Create/manage | Inspect/adopt/override if allowed | Pinned versions and visible inherited/locked provenance |
| Media library | Yes | Yes | Signed upload, processing state, alt text at usage, replace, protected deletion |
| Validation | Yes | Yes | Blocking errors and warnings grouped by page/section/field with focus action |
| Responsive preview | Yes | Yes | Exact saved revision, desktop/tablet/mobile, noindex, no custom-domain redirect |
| Publish or submit | Publish | Publish or submit by policy | Revision check, summary, reason, idempotency, policy explanation |
| Review detail | Review Distributor submissions | View own submission | Exact submitted snapshot, diff, approve, request changes, comments |
| Version history | Yes | Yes | Publisher, reason, hash, provenance, preview, compare, rollback eligibility |
| Routes and domains | Yes | If permitted | Platform URL, aliases, DNS instructions, verification, TLS, primary, disconnect |
| Recovery/diagnostics | Support/authorized admin | Read own safe status | Correlation IDs, jobs, last checks, retryable actions, no secrets |

### 10.1 Editor shell

```text
Top bar
Site status | Save status | Validation | Preview | Publish/Submit

Left panel
Pages
└── Ordered sections

Canvas
Interactive responsive preview

Right inspector
Content | Design | Data | Visibility

Site settings
Theme | Navigation/Footer | SEO | Content | Media | Domains | History
```

### 10.2 Required editor states

- Initializing and loading.
- Empty/unprovisioned site.
- Unsaved changes, saving, saved, and save failed.
- Stale revision conflict with retained local edits.
- Valid draft and invalid draft.
- Draft identical to published and changes pending.
- Direct publish available.
- Submit for review, in review, changes requested, and approved.
- Asset processing, ready, rejected, and protected from deletion.
- Binding unavailable, empty, stale, and degraded.
- Unpublished, published, suspended, and publish failed.
- Domain unconfigured, waiting for DNS, checking, creating certificate, active, needs attention, and disabled.

## 11. Key end-to-end flows

### F01 — create a site from a preset

1. Resolve the existing organization and site type.
2. Authorize site creation and verify the one-primary-site invariant.
3. Select the active compatible preset version.
4. Generate stable page, section, navigation, and item IDs.
5. Materialize content and pinned governed-field provenance.
6. Validate and save revision `1`.
7. Reserve the proposed platform route separately.
8. Audit creation.

No Distributor or Agency organization is created by this flow.

### F02 — edit and autosave

1. Load the server-persisted draft and revision.
2. Apply a bounded typed operation.
3. Include `expectedRevision`.
4. Normalize and validate the complete resulting document server-side.
5. Replace relational usage projections in the same transaction.
6. Increment revision and return normalized state.
7. On `409`, stop autosave and offer reload or retained-local-content recovery.

### F03 — add or change a page and section

1. Filter page and section options through the capability profile.
2. Add valid defaults and stable IDs.
3. Apply placement, count, variant, and page compatibility rules.
4. Focus the first required field.
5. Save structural changes immediately.
6. Prevent silent content loss when changing variants or presets.

### F04 — edit branding and governed fields

1. Resolve editable, inherited, overrideable, and locked fields.
2. Apply theme changes only through semantic tokens and approved fonts.
3. Show source package/version for governed values.
4. Require explicit override or adoption where policy allows.
5. Save a new draft revision; never mutate a published version.

### F05 — upload and use an asset

1. Authorize a signed upload for the exact site.
2. Validate size, MIME type, extension, signature, and ownership.
3. Scan, strip unsafe metadata, and generate derivatives.
4. Permit draft use only when policy allows the current asset state.
5. Require meaningful-image alternative text at the usage field.
6. Block publication until every referenced asset is public-ready.
7. Block deletion while any supported draft or version references the asset.

### F06 — bind public-safe data or a form handoff

1. Filter bindings by site, page, section, and tenant ownership.
2. Select a published immutable source version or approved dynamic resolver.
3. Display source, freshness, empty, and degraded behavior.
4. Persist the closed typed binding.
5. At compilation, snapshot by default.
6. For a pinned form version, render presentation and submit to the owning module’s public API.

Form submissions, consent events, duplicate handling, notifications, and applicant/enrollment state are not written by the site module.

### F07 — validate and preview

1. Validate field, section, page, site, asset, binding, legal, SEO, link, and accessibility rules.
2. Return diagnostics with navigable document paths.
3. Create an authenticated or short-lived signed preview grant for an exact revision.
4. Render the persisted revision, never unsaved or query-string document content.
5. Apply `noindex`, prevent custom-domain redirects, and expose revision identity to the editor.

### F08 — direct publish and compile

1. Authorize publish and verify `expectedDraftRevision`.
2. Acquire the site publication lock and idempotency record.
3. Run authoritative full validation.
4. Resolve governed content, library values, assets, bindings, routes, and metadata.
5. Compile and hash the immutable bundle.
6. Insert the next site version and usage projections.
7. Atomically update `published_version_id`.
8. Write publication/audit events and outbox work.
9. Invalidate pointer, path, metadata, and domain caches after commit.
10. Leave the previous public version untouched on any pre-commit failure.

### F09 — submit, review, and publish

1. Distributor submits an exact revision.
2. Store an immutable moderation snapshot and policy version.
3. Later draft edits do not change the submitted payload.
4. Agency reviewer compares it with the current published version.
5. Requesting changes returns actionable comments to the Distributor.
6. Approval compiles only the approved snapshot.
7. If policy or referenced resources changed incompatibly, approval stops for revalidation.

### F10 — version history and rollback

1. Select and privately preview a prior version.
2. Validate it against the supported schema/renderer window and current safety rules.
3. Compile a new version with rollback provenance.
4. Atomically publish the new version.
5. Preserve the complete version and audit chain.

The published pointer is never silently moved backward.

### F11 — reserve or change the platform route

1. Normalize and validate the proposed slug.
2. Reject reserved terms and active, reserved, or cooling-down claims.
3. Claim availability transactionally.
4. On a published-site slug change, require confirmation.
5. Preserve the prior slug as a redirect alias.
6. Retain released claims as tombstones for the configured cooldown.

### F12 — connect and activate a custom domain

1. Normalize the hostname and reject schemes, paths, credentials, ports, IPs, wildcards, and reserved platform hosts.
2. Reserve the normalized hostname globally before provider registration.
3. Return provider-neutral DNS instructions.
4. Poll or manually recheck verification and TLS state through bounded jobs.
5. Activate routing only after ownership verification and certificate readiness.
6. Permit primary selection only for active hostnames on the same site.
7. Invalidate routing and canonical metadata caches.

### F13 — disconnect or reassign a domain

1. Confirm the target and replacement primary origin.
2. Disable application routing before provider removal.
3. Retain a takeover-protection tombstone.
4. Reconcile provider cleanup asynchronously.
5. Require the full reservation and ownership process before reassignment.

### F14 — serve a public request

1. Trust only the deployment platform’s normalized incoming host boundary.
2. Resolve an exact active hostname or canonical platform route.
3. Redirect an alias to the primary origin while preserving path and query.
4. Resolve the stable site ID and current published version ID.
5. Load the immutable compiled bundle.
6. Match an enabled compiled page path.
7. Resolve only allowlisted dynamic public bindings with bounded cache/fallback behavior.
8. Render without draft, admin, private asset, provider credential, or cardholder PII access.

Unknown hosts must not fall through to the application home, login, a fixture tenant, or another site.

### F15 — suspend, restore, and recover

- Suspension removes public resolution without deleting versions or claims.
- Restoration serves the last approved version only after authorization and validation.
- Cache/domain job failures are retryable from safe diagnostics.
- A corrupt or unsupported bundle fails closed and alerts support; it never loads the draft.
- Schema retirement requires compatible republishing before old renderer removal.

## 12. Management and runtime API surface

```text
POST   /api/v1/sites
GET    /api/v1/sites/{siteId}
GET    /api/v1/sites/{siteId}/draft
PATCH  /api/v1/sites/{siteId}/draft
POST   /api/v1/sites/{siteId}/validate
POST   /api/v1/sites/{siteId}/preview-grants
POST   /api/v1/sites/{siteId}/publish

GET    /api/v1/sites/{siteId}/versions
GET    /api/v1/sites/{siteId}/versions/{versionId}
POST   /api/v1/sites/{siteId}/versions/{versionId}/rollback

POST   /api/v1/sites/{siteId}/review-requests
GET    /api/v1/sites/{siteId}/review-requests/{requestId}
POST   /api/v1/sites/{siteId}/review-requests/{requestId}/approve
POST   /api/v1/sites/{siteId}/review-requests/{requestId}/request-changes

GET    /api/v1/sites/{siteId}/assets
POST   /api/v1/sites/{siteId}/assets
POST   /api/v1/sites/{siteId}/assets/{assetId}/upload-grant
DELETE /api/v1/sites/{siteId}/assets/{assetId}

GET    /api/v1/sites/{siteId}/content
POST   /api/v1/sites/{siteId}/content
POST   /api/v1/sites/{siteId}/content/{entryId}/versions

PATCH  /api/v1/sites/{siteId}/slug
GET    /api/v1/sites/{siteId}/domains
POST   /api/v1/sites/{siteId}/domains
POST   /api/v1/sites/{siteId}/domains/{domainId}/verify
POST   /api/v1/sites/{siteId}/domains/{domainId}/make-primary
DELETE /api/v1/sites/{siteId}/domains/{domainId}
```

Runtime rendering uses an internal site/version resolver. Direct public access to internal render routes returns not found.

Every management endpoint:

- constructs a local request context;
- authorizes the action against stable organization ownership;
- repeats tenant/resource scoping in the repository;
- validates input and the resulting document;
- returns purpose-built DTOs and safe error codes;
- never treats a site ID, Distributor slug, hostname, or provider resource as proof of access.

## 13. Persistence boundary

### 13.1 Relational records

- `sites`
- `site_drafts`
- `site_versions`
- `site_assets`
- `site_content_entries`
- `site_content_entry_versions`
- `governed_site_packages`
- `governed_site_package_drafts`
- `governed_site_package_versions`
- asset, content, package, and binding usage projections
- moderation policy, submission, site snapshot, and decision records
- `site_preview_grants`
- `route_claims` and `route_claim_events`
- `custom_domains` and `domain_events`
- publication events and outbox jobs

### 13.2 JSONB records

The draft and immutable version bundle store:

- theme;
- navigation and footer;
- SEO/social settings;
- pages and ordered section instances;
- typed content and appearance;
- pinned content/package provenance;
- asset and binding manifests;
- renderer/schema manifest.

JSONB is not the sole reference index. Relational usage projections protect and query embedded references.

## 14. Dependency-ordered implementation phases

### NS00 — product contract, route audit, and compiler contract

**Outcome:** The slice has no unresolved structural decision that would force a data or public-URL rewrite.

**Deliverables:**

- Audit the current builder, public routes, fixtures, local storage, preview storage, and public renderers.
- Freeze version `1` Agency and Distributor capability profiles and presets.
- Freeze the twenty section keys and first variants.
- Approve page requirements, field ownership defaults, navigation depth, font catalog, asset limits, and accessibility blockers.
- Choose the platform URL pattern, legacy aliases, domain provider, object storage, scanning adapter, and cache.
- Define the canonical bundle serialization and hash fixtures.
- Record form-runtime and optional data-projection port contracts.
- Add source requirement → phase → test traceability.

**Exit gate:** Both presets and representative bundles validate against committed versioned fixtures, and every current prototype route has a named replacement phase.

### NS01 — site aggregate, registries, presets, permissions, and persistence

**Outcome:** Existing Agency and Distributor organizations can receive durable typed sites.

**Deliverables:**

- Add the site aggregate, one-draft invariant, immutable version model, usage projections, and migrations.
- Implement capability-profile, preset, page, section, variant, binding, and renderer registries.
- Implement the semantic theme, navigation, footer, SEO, content, ownership, and bundle schemas.
- Implement site creation and preset materialization.
- Add site permissions to the committed authorization catalog and tenant matrix.
- Declare Distributor transfer behavior for every site record.

**Exit gate:** Authorized actors create one Agency and one Distributor site from versioned presets; duplicate and cross-tenant creation fail.

### NS02 — core Agency and Distributor builder

**Outcome:** Both site types can be authored from durable state.

**Deliverables:**

- Implement overview, editor shell, Pages, section outline, inspectors, theme, navigation/footer, and SEO/social views.
- Implement bounded patch/command updates with full-result validation.
- Implement autosave states, immediate structural saves, revision conflicts, and retained local recovery.
- Implement preset comparison, replace, merge-missing, and cancel behavior.
- Implement keyboard-accessible section insertion and ordering.
- Remove page-builder local storage as authority for implemented fields.

**Exit gate:** Two browsers can safely edit each site type; stale edits never silently overwrite the shared draft.

### NS03 — content, governed packages, assets, and public bindings

**Outcome:** Complete site content can be assembled without unsafe or cross-tenant references.

**Deliverables:**

- Implement content library entries and immutable versions with explicit adoption.
- Implement governed package drafts/versions and field inheritance, override, and lock behavior.
- Implement signed asset upload, validation, scanning, derivatives, retention, usage, and protected deletion.
- Implement each public binding port, typed resolver contract, snapshot/dynamic decision, and degraded state.
- Implement pinned application/signup/contact flow presentation without owning submission state.

**Exit gate:** Cross-tenant assets/content/bindings fail; package updates and asset replacements never mutate a published version.

### NS04 — validation and exact-revision preview

**Outcome:** Authors can find and correct every publication blocker before affecting the public site.

**Deliverables:**

- Implement field, section, page, site, legal, asset, binding, link, SEO, and accessibility validation.
- Return navigable diagnostics with stable codes and document paths.
- Implement authenticated or expiring/revocable preview grants.
- Render the exact persisted revision at desktop, tablet, and mobile sizes.
- Enforce noindex, safe token logging, private-asset access, and no custom-domain redirect.

**Exit gate:** Invalid drafts cannot obtain a publishable result; preview proves exact revision identity and never creates a public route.

### NS05 — compiler, direct publication, public renderer, and rollback

**Outcome:** A validated revision becomes one immutable public bundle and is recoverable.

**Deliverables:**

- Implement the deterministic compiler and canonical content hash.
- Implement idempotent direct publication and atomic version-pointer update.
- Implement version list/detail, compare, preview, publication provenance, and rollback-by-republication.
- Implement the shared public renderer with explicit Agency/Distributor profile selection.
- Implement platform route resolution, enabled page matching, metadata, sitemap, robots, structured data, and generic 404.
- Implement cache keys, invalidation outbox work, warming where useful, and last-good-version failure behavior.

**Exit gate:** Publish, no-op retry, public serve, failed publish, and rollback pass for both site types with no draft exposure.

### NS06 — moderated Distributor publication

**Outcome:** Agency approval publishes exactly what the Distributor submitted.

**Deliverables:**

- Implement immutable submitted site snapshots and policy-version provenance.
- Implement Distributor submit/cancel where allowed, Agency review, diff, comments, approve, and request-changes.
- Revalidate ownership, assets, bindings, and policy at approval.
- Compile the approved snapshot, not the later working draft.
- Add review queues, stale/incompatible states, audit, and notifications through the outbox.

**Exit gate:** Editing after submission cannot change the review payload; unauthorized or stale approval cannot publish.

### NS07 — route claims, platform URLs, aliases, and redirects

**Outcome:** Every public site has a collision-safe platform address independent of its identity.

**Deliverables:**

- Implement normalized route claims, reservations, aliases, tombstones, cooldown, and audit events.
- Implement route change confirmation and path/query-preserving redirects.
- Prevent collision with application, admin, API, auth, preview, and internal routes.
- Migrate verified legacy Agency and Distributor paths into explicit claims/aliases.

**Exit gate:** Concurrency, reserved-name, rename, alias, cooldown, and unknown-route tests pass across both site types.

### NS08 — custom domains and exact-host routing

**Outcome:** Verified Agency and Distributor hostnames serve only their assigned compiled site.

**Deliverables:**

- Implement normalized domain lifecycle and global reservation.
- Implement provider registration/removal, provider-neutral DNS instructions, verification, TLS polling, activation, primary selection, and reconciliation.
- Implement exact-host cache resolution and primary-host redirects.
- Fail pending, failed, disabled, unknown, stale, and removed hosts closed.
- Add takeover protection, safe support diagnostics, alerts, and recovery jobs.

**Exit gate:** Custom-domain activation, primary change, disconnect, stale claim, reassignment protection, and unknown-host E2E tests pass.

### NS09 — page completion, prototype retirement, and production closure

**Outcome:** The complete focused slice is production-operable with no prototype authority on supported routes.

**Deliverables:**

- Complete every Agency and Distributor page in Section 8 and every builder view in Section 10.
- Replace fixture, synthetic-Distributor, localStorage, and public-preview fallbacks route by route.
- Add responsive and visual regression coverage for all section variants and public page profiles.
- Add accessibility, SEO, performance, cache, security, tenant, failure, migration, and renderer-retention suites.
- Exercise asset rejection, compile failure, cache failure, domain drift, suspension, restoration, and rollback recovery.
- Add dashboards, alerts, support diagnostics, runbooks, rollout flags, canary cohorts, and rollback plan.
- Update implementation progress, decisions, traceability, and route inventories.

**Exit gate:** The release definition in Section 3 and all E2E journeys in Section 15 pass; no supported public request can reach a draft, private asset, fixture tenant, admin route, or another tenant’s bundle.

## 15. Required end-to-end journey matrix

| Journey | Agency site | Distributor site |
|---|---:|---:|
| Create from preset | Required | Required |
| Edit, autosave, reload | Required | Required |
| Two-browser revision conflict and recovery | Required | Required |
| Add/reorder/disable page and section | Required | Required |
| Theme, navigation, footer, SEO | Required | Required |
| Asset upload, processing, rejection, and protected deletion | Required | Required |
| Governed package adoption | Create/source | Adopt/inherit/override |
| Exact-revision desktop/tablet/mobile preview | Required | Required |
| Direct publish | Required | Policy-dependent |
| Submit, request changes, approve | Review side | Author side |
| Serve every required public page | Required | Required |
| Form binding or approved handoff | Application/contact | Signup/contact |
| Version preview and rollback-by-republication | Required | Required |
| Slug change and old-path redirect | Required | Required |
| Default platform origin | Required | Required |
| Custom-domain add, verify, TLS, primary, remove | Required | Required |
| Unknown route/host and unpublished site fail closed | Required | Required |
| Suspension and restoration | Required | Required |
| Distributor governance transfer reevaluation | Not applicable | Required |

## 16. Security, accessibility, and operational gates

### 16.1 Security

- Tenant tests cover two Agencies, multiple Distributors, direct access, inherited access, expired access, support elevation, and no access.
- Draft, preview, asset, content, version, domain, and route IDs are scoped independently.
- Preview grants are short-lived, scoped, revocable where practical, and excluded from logs.
- Rich text is structured and sanitized; executable content and unsafe URLs are rejected.
- Custom hosts cannot reach admin, API, auth, preview, internal-rendering, or cardholder-app routes.
- Public bundles contain no provider secrets, raw private DTOs, applicant/cardholder PII, or internal authorization state.
- Hostname takeover tests cover case, trailing dot, IDNA, ports, paths, credentials, IP literals, stale claims, removal, and reassignment.

### 16.2 Accessibility and SEO

- Builder and public components are keyboard accessible with visible focus.
- Heading hierarchy, landmarks, labels, errors, focus management, reduced motion, and responsive behavior pass.
- Meaningful images require alternative text; decorative media is marked explicitly.
- Theme validation enforces required contrast.
- Preview and unpublished sites are noindex.
- Enabled public pages generate correct canonical, sitemap, robots, Open Graph, and optional FAQ metadata for the active primary origin.

### 16.3 Reliability and observability

- Metrics cover save latency/failure, conflicts, validation, compilation, publication, public render errors, preview errors, cache invalidation, asset processing, and domain lifecycle.
- Logs contain correlation, site, version, job, route-claim, and domain IDs without tokens, secrets, or submitted form content.
- Support can inspect safe state and retry only explicitly retriable jobs.
- Route/domain caches contain active mappings only and are reconciled with PostgreSQL.
- Database restore exercises prove site/version/claim/domain consistency.
- Old renderer support is removed only after every reachable published version is migrated by republication or retired.

## 17. Working defaults to approve in NS00

These defaults make the plan executable without silently deciding broader Norma behavior:

1. One Agency acquisition preset and one general Distributor preset.
2. Agency pages use the smaller profile in Section 8.1; Distributor pages use the full profile in Section 8.2.
3. No navigation nesting in version `1`.
4. Bindings snapshot at publication unless explicitly allowlisted as dynamic.
5. Application, signup, and contact execution is supplied through pinned external module versions; the site module owns presentation only.
6. Agency publishers use direct publication.
7. Distributor publication policy is configurable; trusted cohorts may publish directly, otherwise Agency approval is required.
8. Legal disclosures and Agency/network attribution are locked or inherited.
9. Distributor brand identity and editorial content are overrideable within policy.
10. Fonts come from a curated catalog; no customer CSS or scripts.
11. Custom-domain UX recommends subdomains; apex domains are supported only if the selected provider returns valid instructions.
12. Public runtime uses one application deployment and immutable bundles; it does not build or deploy a separate Next.js application per tenant.
13. Platform route claims are canonical identities for addressing; current `/networks/...` paths are preserved only as explicit canonical claims or aliases.

## 18. Traceability to the parent plan

| Parent requirement | Norma Sites coverage |
|---|---|
| N02 sites, pages, drafts, versions, migrations, revisions | NS01–NS02 |
| N02 twenty-section registry, theme, navigation, SEO, footer, legal | NS01–NS02 and NS09 |
| N02 Agency/Distributor profiles and ownership | NS00–NS03 |
| N02 content library and governed packages | NS03 |
| N02 public-safe bindings | NS03 |
| N02 autosave, conflict, validation, preview, accessibility | NS02 and NS04 |
| N02 localStorage retirement | NS02 and NS09 |
| N03 private assets | NS03 |
| N03 preview grants | NS04 |
| N03 direct/moderated publication and immutable snapshots | NS05–NS06 |
| N03 rollback-by-republication | NS05 |
| N03 routes, slugs, aliases, canonical URLs, redirects | NS07 |
| N03 domains, DNS, TLS, primary, removal, reconciliation | NS08 |
| N03 immutable public-only rendering | NS05, NS08, and NS09 |
| N03 fixture/public-preview retirement | NS09 |

This focused plan does not change the parent Norma order for the remaining capabilities. After Norma Sites, applications, form runtimes, contact/enrollment, engagement, and cardholder experiences may integrate through the pinned ports defined here without becoming part of the site aggregate.
