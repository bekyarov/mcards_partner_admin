# Site Builder Architecture, Presets, Branding, and Publishing

## Document status

- Status: Proposed implementation specification
- Created: 2026-07-15 16:29:09 EEST
- Scope: Partner and Distributor public-site builder
- Primary focus: Distributor site pages, structured sections, branding, custom content, drafts, preview, and publishing
- Intended audience: Product, UX, front-end, back-end, platform, QA, and security engineering

## 1. Executive summary

Build one tenant-aware site-builder platform that supports multiple site products through explicit presets, page definitions, section catalogs, permissions, and publishing policies.

The current builder UX is product-design input only. Its hardcoded data structures, components, browser state, and preview mechanics must not constrain the production architecture. The production system should be driven by persisted, versioned site documents and a registry of supported page and section capabilities.

The primary Distributor-site use case is:

1. A Partner provisions a Distributor.
2. The system creates a Distributor site from an applicable preset.
3. The Distributor customizes its logo, colors, typography, images, and permitted content.
4. Structured sections can display either editorial content or approved operational data such as card details, benefits, offers, and campaigns.
5. Changes autosave to a private working draft.
6. The Distributor previews the complete draft safely.
7. The draft is validated and either published directly or submitted for Partner approval.
8. Publishing creates an immutable site version and atomically makes it public.
9. Previous published versions remain available for audit and rollback.

The essential separation is:

```text
Preset creates initial structure
Section definitions constrain supported behavior
Theme controls site-wide branding
Content and data bindings populate section instances
Drafts hold private mutable work
Published versions control public output
```

## 2. Goals

- Provide one builder engine for Partner and Distributor sites.
- Give each site type its own page presets, section catalog, rules, and publishing policy.
- Support Distributor-specific branding without duplicating rendering implementations.
- Support custom Distributor copy, imagery, navigation, metadata, and structured content.
- Support sections with predefined business purposes and functional behavior.
- Allow multiple instances of compatible section types.
- Connect selected sections to operational product data without copying it manually.
- Maintain a private autosaved draft independently of public content.
- Render secure draft previews without exposing unpublished content.
- Publish immutable, reproducible site-version snapshots.
- Support direct publishing and Partner-moderated publishing.
- Preserve previous versions and permit controlled rollback.
- Provide stable public URLs, safe slug management, and future custom-domain support.
- Make authorization, tenant ownership, validation, publishing, and audit behavior explicit.
- Permit schema evolution without invalidating existing published sites.

## 3. Non-goals for the first release

- An unrestricted visual web-design canvas.
- Arbitrary HTML, JavaScript, CSS, or third-party script injection.
- Free-positioned elements or pixel-level responsive design controls.
- A plugin marketplace for customer-authored section code.
- Arbitrary page nesting.
- Collaborative real-time multi-cursor editing.
- Full localization workflow.
- Automated DNS-provider modification.
- Editing operational product facts from the website builder.
- Automatically replacing customer content when a preset is updated.
- Rendering drafts on a public or custom domain.

## 4. Product principles

### 4.1 Controlled flexibility

Users choose from purpose-built sections and variants. They may customize content and branding within a validated schema, but cannot create unsafe or unsupported document structures.

### 4.2 Purpose before layout

The builder should describe sections by what they accomplish—such as `Explain benefits`, `Show the card`, or `Collect signups`—before asking the user to choose a visual variant.

### 4.3 Content, design, and data are distinct

- Content is the message: headings, descriptions, FAQs, images, and CTAs.
- Design is the presentation: theme tokens, spacing, variant, and emphasis.
- Data is connected product state: card configuration, benefits, offers, campaigns, or metrics.

### 4.4 Public output is versioned

The public site must never render directly from an in-progress mutable draft. It renders only an explicitly published immutable version.

### 4.5 Tenant boundaries are structural

Every site, draft, asset, domain, publication, and content entry must be scoped to its Partner and, for Distributor sites, its Distributor.

### 4.6 Presets initialize; they do not retain ownership

Applying a preset creates concrete pages and section instances. Updating the preset later must not silently overwrite customer-edited content.

## 5. Domain hierarchy

```text
mCards Platform
└── Partner
    ├── Partner public site
    ├── Partner builder policy
    ├── Presets and governed content
    └── Distributors
        └── Distributor
            ├── Distributor public site
            ├── Distributor brand
            ├── Working draft
            ├── Published versions
            ├── Assets and content library
            ├── Publication workflow
            └── Domains and slug aliases
```

Use immutable UUIDs as record identities. Names, slugs, paths, and domains are mutable addresses or attributes, never identities.

## 6. Aggregate boundaries

### 6.1 Site aggregate

The `Site` aggregate owns:

- Tenant ownership and site type.
- Current platform slug.
- Lifecycle state.
- Active working draft pointer.
- Published-version pointer.
- Preset provenance.
- Publishing policy reference.
- Site-level status and timestamps.

It does not directly own operational card, campaign, reward, or cardholder records.

### 6.2 Site document

A site document contains the editable/renderable configuration:

- Schema version.
- Theme.
- Navigation.
- Pages.
- Ordered section instances.
- Site-owned content entries.
- SEO and social metadata.
- Footer and global settings.
- References to assets and supported data bindings.

### 6.3 Published version

A published version is an immutable snapshot of the validated site document plus publication metadata. It must contain enough information to render the editorial site consistently even if the working draft changes.

## 7. Site types

```ts
type SiteType = "partner" | "distributor";
```

The builder engine is shared, but each site type has an explicit capability profile:

```ts
type SiteCapabilityProfile = {
  siteType: SiteType;
  allowedPageTypes: PageType[];
  allowedSectionTypes: SectionTypeKey[];
  requiredPageTypes: PageType[];
  defaultPresetKey: string;
  publishingPolicyOptions: PublishingPolicyMode[];
  supportedDataBindings: DataBindingType[];
};
```

Do not implement site behavior using scattered `siteType === ...` checks. Resolve a capability profile and use registries and policies.

## 8. Preset architecture

### 8.1 Preset definition

```ts
type SitePreset = {
  key: string;
  version: number;
  siteType: SiteType;
  name: string;
  description: string;
  vertical?: DistributorVertical;
  status: "draft" | "active" | "retired";
  defaultTheme: SiteThemeInput;
  navigation: NavigationPreset;
  pages: PagePreset[];
  allowedSectionTypes: SectionTypeKey[];
  requiredCapabilities: string[];
  migrationNotes?: string;
};
```

Preset identity is the pair `(key, version)`. Existing sites record the preset version from which they were created.

### 8.2 Distributor presets

Initial preset families may include:

- General card program.
- Nonprofit and community.
- Membership organization.
- Retail loyalty.
- Sports club.
- Faith organization.

Only one general-purpose Distributor preset is required for the first release. The architecture must support additional presets without changing the builder document format.

### 8.3 Applying a preset

Applying a preset must:

1. Verify the preset is active and compatible with the site.
2. Generate stable UUIDs for pages and section instances.
3. Materialize preset content as editable site content.
4. Record preset key and version as provenance.
5. Apply Partner-governed fields using inheritance metadata.
6. Validate the resulting site document.
7. Save it as the first working draft.
8. Audit the operation.

### 8.4 Reapplying or changing presets

Changing a preset after editing is destructive enough to require an explicit comparison and confirmation flow.

The system should support:

- Replace the complete draft with a new preset.
- Merge missing recommended pages or sections.
- Cancel without modifying the draft.

Never overwrite overridden Distributor content silently.

## 9. Page model

### 9.1 Supported Distributor pages

| Page type | Required | Purpose |
|---|---:|---|
| Home | Yes | Introduce the program and drive the primary conversion |
| Card | Recommended | Explain card features, usage, wallet support, and eligibility |
| Benefits | Recommended | Present rewards, perks, offers, or community impact |
| About | Optional | Explain the Distributor and its relationship to the program |
| FAQ | Recommended | Answer qualification, usage, security, and support questions |
| Signup | Yes | Run the cardholder acquisition workflow |
| Contact | Optional | Provide support and alternative conversion routes |
| Legal | Yes | Present privacy, terms, disclosures, and governed content |

### 9.2 Page definition

```ts
type SitePage = {
  id: string;
  pageType: PageType;
  name: string;
  path: string;
  enabled: boolean;
  includeInNavigation: boolean;
  navigationLabel?: string;
  order: number;
  seo: PageSeo;
  sections: SectionInstance[];
};
```

### 9.3 Page constraints

- A site may have only one `home` page.
- The home page path is `/`.
- Page paths are unique within a site.
- Required pages cannot be deleted; they may be disabled only if policy permits it.
- Functional page types retain their behavior when renamed.
- `signup` and `legal` functionality is determined by page type, not by URL text.
- Reserved paths include admin, API, preview, internal rendering, and authentication prefixes.
- Page paths must be normalized server-side.

### 9.4 Custom pages

Custom editorial pages may be added after the initial release using `pageType: "content"`. Arbitrary functional page types should not be customer-created.

## 10. Section registry

### 10.1 Section definition

```ts
type SectionDefinition<TContent, TSettings> = {
  type: SectionTypeKey;
  version: number;
  name: string;
  purpose: string;
  category: SectionCategory;
  allowedSiteTypes: SiteType[];
  allowedPageTypes: PageType[];
  contentSchema: ZodSchema<TContent>;
  settingsSchema: ZodSchema<TSettings>;
  variants: SectionVariantDefinition[];
  supportedBindings: DataBindingType[];
  defaultContent: TContent;
  constraints?: SectionConstraints;
  renderer: RegisteredSectionRenderer;
};
```

The server and client must use compatible schemas. Runtime validation remains authoritative on the server.

### 10.2 Section instance

```ts
type SectionInstance = {
  id: string;
  type: SectionTypeKey;
  definitionVersion: number;
  variant: string;
  enabled: boolean;
  content: Record<string, unknown>;
  bindings?: Record<string, DataBinding>;
  appearance: SectionAppearance;
  inheritance?: Record<string, FieldOwnership>;
};
```

Section instance IDs remain stable through editing, reordering, publishing, comparison, and analytics.

### 10.3 Section categories

- Introduce.
- Explain.
- Demonstrate.
- Prove.
- Promote.
- Convert.
- Support.
- Legal and structural.

### 10.4 Distributor section catalog

#### Hero

Purpose: Establish audience, proposition, and primary next action.

Capabilities:

- Eyebrow, heading, description, and supporting points.
- Primary and optional secondary CTA.
- Image, card visual, video poster, or app visual.
- Trust badge or network attribution.
- Left, centered, split, and product-focus variants.

Constraints:

- At most one hero on the home page.
- Primary CTA must resolve to a permitted internal page or validated external URL.

#### Program introduction

Purpose: Explain what the program is and who it is for.

- Heading, body, highlights, supporting media.
- Editorial content only.
- Split and centered variants.

#### Card showcase

Purpose: Demonstrate the Distributor card product.

- Bind to published or preview-safe card configuration.
- Display artwork, program name, wallet availability, and approved features.
- Optional custom supporting copy.
- Never display sensitive cardholder or operational card data.

#### App showcase

Purpose: Explain the cardholder application experience.

- Approved screenshots or generated preview imagery.
- Feature list.
- App-store links when configured.
- Phone, gallery, and split variants.

#### Benefits grid

Purpose: Explain cardholder or member outcomes.

- Manual benefits or references to content-library benefit entries.
- Icon, image, and compact-list variants.
- Configurable item limit enforced per variant.

#### How it works

Purpose: Reduce uncertainty through ordered steps.

- Three to six steps.
- Optional step icons and links.
- Horizontal, vertical, and alternating variants.

#### Eligibility

Purpose: Qualify visitors before signup.

- Requirements, exclusions, geography, age, membership, or invitation rules.
- May bind to approved program eligibility configuration.
- Required legal text may be locked.

#### Rewards and perks

Purpose: Display current program benefits.

- Bind to selected published offers, campaigns, or perks.
- Support manual fallback content.
- Define empty, expired, and unavailable states.
- Never expose unpublished operational records.

#### Community impact

Purpose: Explain or quantify program impact.

- Narrative, allocation model, or approved aggregate metrics.
- Manual metrics must be labeled and dateable.
- Bound metrics require a public-safe aggregation service.

#### Statistics and proof

Purpose: Establish credibility.

- Manual or public-safe bound metrics.
- Optional source label and `as of` date.
- Minimum and maximum item counts.

#### Testimonials

Purpose: Provide social proof.

- Quote, author, role, organization, image, and consent metadata.
- Manual ordering.
- Grid, carousel, and feature-quote variants.

#### Logo strip

Purpose: Display affiliations or participating organizations.

- Asset references and optional accessible labels/links.
- Contrast-safe monochrome option.

#### FAQ

Purpose: Resolve common objections and support questions.

- Ordered question-and-answer entries.
- Local entries or content-library references.
- Optional FAQ structured metadata when content is public and valid.

#### Signup form

Purpose: Convert visitors into applicants or cardholders.

- Bind to a supported signup-flow definition.
- Display configured fields, consent, validation, and success routing.
- Form submissions use a dedicated public API, not the site document.
- Only one primary signup form per signup page.

#### Lead or contact form

Purpose: Provide an alternative contact path.

- Approved field definitions.
- Spam mitigation, consent, rate limiting, and notification routing.
- No arbitrary webhook URLs entered by ordinary users.

#### CTA banner

Purpose: Focus attention on one conversion action.

- Heading, body, one or two CTAs.
- Light, dark, brand, and image variants.

#### Rich content

Purpose: Support bounded editorial content.

- Structured rich text, headings, lists, links, and approved media.
- No raw HTML or executable embeds.
- Server-side sanitization and schema validation.

#### Media and text

Purpose: Combine editorial content with an image or video.

- Left/right media placement.
- Captions and required alternative text.

#### Contact information

Purpose: Display support channels and locations.

- Content-library binding preferred.
- Phone, email, address, hours, and social links.

#### Legal disclosure

Purpose: Display required terms, disclosures, and attribution.

- Governed content may be locked or inherited.
- Required sections cannot be removed when policy requires them.
- Version and effective date should be retained.

## 11. Section variants

A variant changes presentation without changing the section's business meaning or primary content schema.

```ts
type SectionVariantDefinition = {
  key: string;
  name: string;
  thumbnailAsset: string;
  supportedContentFeatures: string[];
  itemLimits?: { min?: number; max?: number };
  allowedAppearances?: string[];
};
```

Changing a variant must preserve compatible content. If a target variant cannot represent existing content, the UI must explain the incompatibility before discarding or hiding anything.

## 12. Content model

### 12.1 Content modes

```ts
type ContentValue<T> =
  | { mode: "local"; value: T }
  | { mode: "library"; entryId: string }
  | { mode: "bound"; binding: DataBinding };
```

### 12.2 Distributor-editable content

- Headlines and descriptions.
- Images and approved media.
- CTA labels and destinations.
- About content.
- Testimonials.
- FAQ entries.
- Contact information.
- Navigation labels.
- SEO descriptions and social images.

### 12.3 Operational data

- Card product and approved design.
- Program benefits.
- Published rewards, perks, offers, and campaigns.
- Wallet availability.
- Approved eligibility rules.
- Public-safe aggregate impact or activity metrics.

Operational records are not edited through the site builder. The builder selects, filters, or presents them through controlled bindings.

### 12.4 Governed content

- Legal disclosures.
- Partner or network attribution.
- Mandatory support information.
- Required eligibility language.
- Regulated claims and terms.

Governed content uses explicit field ownership rather than relying on disabled UI controls alone.

## 13. Content library

The site content library provides reusable structured entries:

- Contact profile.
- Social links.
- Benefit entries.
- Testimonials.
- FAQ entries.
- Media assets.
- Legal documents.
- CTA destinations.
- Distributor profile details.

```ts
type SiteContentEntry = {
  id: string;
  siteId: string;
  entryType: ContentEntryType;
  name: string;
  value: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};
```

Deleting a referenced entry must be blocked or require replacing/removing every reference. The builder should show where each reusable entry is used.

## 14. Branding and theme

### 14.1 Theme definition

```ts
type SiteTheme = {
  logos: {
    primary: AssetReference;
    alternate?: AssetReference;
    mark?: AssetReference;
    favicon?: AssetReference;
  };
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    surface: string;
    elevatedSurface: string;
    text: string;
    mutedText: string;
    border: string;
    success: string;
    warning: string;
    danger: string;
  };
  typography: {
    headingFont: FontReference;
    bodyFont: FontReference;
    scale: TypographyScale;
    headingWeight: number;
    bodyWeight: number;
  };
  shape: {
    radius: "none" | "small" | "medium" | "large";
    buttonStyle: "square" | "rounded" | "pill";
    cardStyle: "flat" | "bordered" | "elevated";
  };
  spacing: {
    density: "compact" | "comfortable" | "spacious";
  };
};
```

### 14.2 Semantic tokens

Renderers consume semantic tokens such as `primary`, `surface`, and `text`. Section documents must not embed raw brand colors except for a narrowly supported override field.

### 14.3 Theme editor behavior

- Upload primary, alternate, mark, and favicon assets.
- Suggest colors extracted from the logo without applying them automatically.
- Validate text/background contrast.
- Preview light, dark, and brand-emphasis sections.
- Select fonts only from an approved, licensed catalog.
- Preview desktop, tablet, and mobile sizes.
- Reset individual tokens to inherited or preset values.
- Explain which tokens are inherited, overridden, or locked.

## 15. Inheritance and ownership

### 15.1 Field ownership

```ts
type FieldOwnership =
  | { mode: "inherited"; sourceId: string; sourceVersion: number }
  | { mode: "overridden" }
  | { mode: "locked"; sourceId: string; sourceVersion: number };
```

### 15.2 Behavior

- Inherited fields receive approved upstream changes until overridden.
- Overridden fields remain Distributor-owned.
- Locked fields cannot be modified by Distributor roles.
- Published versions materialize the effective values so historical output remains stable.
- Changing a field from inherited to overridden requires no upstream mutation.
- Resetting an override restores the latest approved inherited value.

### 15.3 Partner updates

When Partner-governed defaults change:

1. Calculate affected site drafts.
2. Identify inherited, overridden, and locked fields.
3. Produce a change summary.
4. Apply changes only to eligible inherited or locked draft fields.
5. Mark affected drafts as changed.
6. Require validation and republishing.
7. Do not mutate already-published versions.

## 16. Data bindings

```ts
type DataBinding = {
  type: DataBindingType;
  sourceId?: string;
  filters?: Record<string, string | number | boolean>;
  sort?: BindingSort;
  limit?: number;
  emptyState?: "hide_section" | "show_message" | "use_fallback";
};
```

Supported initial binding types:

- `card_product`.
- `published_benefits`.
- `published_offers`.
- `published_campaigns`.
- `wallet_availability`.
- `eligibility_summary`.
- `public_impact_metrics`.

Binding resolution must:

- Enforce Partner and Distributor scope server-side.
- Return only public-safe fields.
- Exclude drafts and inactive operational records.
- Have deterministic ordering.
- Define missing, empty, expired, and unavailable states.
- Avoid exposing internal IDs unless required for stable rendering.

Editorial content and branding are snapshotted at publication. Operational bindings may be resolved dynamically if product requirements demand current information. Each binding type must explicitly declare snapshot or dynamic behavior.

## 17. Builder information architecture

### 17.1 Editor shell

```text
Top bar
Site status | Save status | Preview | Publish/Submit

Left panel
Pages
└── Ordered sections
    ├── Visibility
    ├── Reorder
    └── Add section

Canvas
Interactive responsive preview

Right inspector
Content | Design | Data | Visibility
```

### 17.2 Site-wide settings

Keep these outside section editing:

- Branding and theme.
- Navigation.
- SEO and social metadata.
- Domains and platform URL.
- Analytics and integrations.
- Publishing policy and history.
- Content library and media assets.

### 17.3 Adding a section

The insertion flow should:

1. Ask what the section should accomplish.
2. Filter by current site type and page type.
3. Show a preview thumbnail and description.
4. Show whether it uses custom content or connected data.
5. Ask for a compatible variant.
6. Insert the section with valid defaults.
7. Focus the first required editable field.

### 17.4 Save-state UX

Expose:

- `Unsaved changes` while local edits await persistence.
- `Saving…` while a request is in flight.
- `Saved just now` after success.
- `Save failed` with retry and retained local edits.
- `Draft differs from published` when applicable.
- Last published timestamp and publisher.

## 18. Draft architecture

### 18.1 One active working draft

Each site has one active shared working draft in the first release. The draft is a mutable versioned document with optimistic concurrency.

```ts
type SiteDraft = {
  id: string;
  siteId: string;
  revision: number;
  document: SiteDocument;
  basedOnPublishedVersionId?: string;
  updatedByUserId: string;
  updatedAt: string;
};
```

### 18.2 Autosave

- Debounce ordinary field changes, recommended 500–1,000 ms.
- Save structural operations immediately or with a shorter debounce.
- Include the expected draft revision on every update.
- Increment the revision transactionally.
- Return `409 Conflict` when the revision is stale.
- Do not silently use last-write-wins.
- Retain unsaved client state if the network request fails.
- Warn before navigating away only when changes have not reached the server.

### 18.3 Conflict handling

First release:

- Detect stale revision.
- Stop autosave.
- Explain that the draft changed elsewhere.
- Allow reloading the remote draft or exporting/copying current unsaved content.

Future release may support section-level merging or real-time collaboration.

## 19. Preview architecture

### 19.1 Requirements

- Preview renders the server-persisted draft revision.
- Draft content is never placed in query strings or browser local storage as the source of truth.
- Preview uses an authenticated route or an expiring signed preview token.
- Preview is excluded from search indexing.
- Preview never redirects to a custom domain.
- Preview can render desktop, tablet, and mobile viewports.
- Preview identifies the exact draft revision rendered.

### 19.2 Preview token

```ts
type PreviewGrant = {
  siteId: string;
  draftRevision: number;
  userId: string;
  expiresAt: string;
  nonce: string;
};
```

Tokens should be short-lived, signed, scoped, revocable where practical, and excluded from logs. An authenticated same-origin preview may be simpler for the first release.

## 20. Publishing architecture

### 20.1 Site state

```ts
type SitePublicationStatus =
  | "unpublished"
  | "published"
  | "changes_pending"
  | "in_review"
  | "publish_failed";
```

### 20.2 Publish command

Publishing must be a server-side application command:

1. Authorize the actor for the site and action.
2. Lock or revision-check the current draft.
3. Validate the complete effective document.
4. Resolve inherited content.
5. Validate all assets and bindings.
6. Materialize an immutable published snapshot.
7. Insert the new site-version record.
8. Update `sites.published_version_id` in the same transaction.
9. Record a publication and audit event.
10. Commit.
11. Invalidate site and metadata caches.
12. Dispatch non-critical post-publish jobs through an outbox.

### 20.3 Published version

```ts
type SiteVersion = {
  id: string;
  siteId: string;
  versionNumber: number;
  sourceDraftId: string;
  sourceDraftRevision: number;
  schemaVersion: number;
  document: PublishedSiteSnapshot;
  createdByUserId: string;
  createdAt: string;
  publishedAt: string;
  publishReason?: string;
};
```

Published versions are never modified. Corrections require publishing a new version.

### 20.4 Rollback

Rollback means republishing a prior snapshot as a new version:

1. Select a previous version.
2. Preview and validate it against current platform requirements.
3. Create a new version with rollback provenance.
4. Atomically update the published pointer.

Do not move the pointer backward without creating an audit-visible publication event.

### 20.5 Failure behavior

- Validation failure leaves the published site unchanged.
- Database failure leaves the published pointer unchanged.
- Cache-invalidation failure is retried through the outbox.
- Post-publish notification failure does not roll back a successful publication.
- Publish requests should accept an idempotency key.

## 21. Moderated publishing

```ts
type PublishingPolicy = {
  mode: "direct" | "partner_approval";
  requireApprovalFor: Array<
    "all_changes" | "branding" | "legal" | "forms" | "navigation" | "domains"
  >;
};
```

Moderated workflow:

```text
Distributor draft
      │
      ▼
Submit revision for review
      │
      ├── Changes requested ──► Distributor draft
      │
      └── Approved ───────────► Publish approved revision
```

A review request must reference an immutable submitted draft snapshot or exact revision. Editing the working draft after submission must not alter the review payload.

## 22. Validation

### 22.1 Validation levels

- Field validation: Immediate editor feedback.
- Section validation: Completeness and variant compatibility.
- Page validation: Paths, heading structure, functional requirements.
- Site validation: Navigation, branding, required pages, legal, domains.
- Publish validation: Authoritative server-side validation of the effective document.

### 22.2 Blocking errors

- Missing required page or governed section.
- Duplicate or invalid page path.
- Missing required content.
- Unknown section type or unsupported definition version.
- Invalid section content schema.
- Broken required asset.
- Invalid internal link.
- Missing signup-flow binding.
- Binding to an inaccessible or unpublished operational record.
- Required legal content missing or modified outside policy.
- Unsafe external URL.
- Theme values that prevent required accessible contrast where enforced.

### 22.3 Warnings

- Missing SEO description.
- Missing social image.
- Weak or duplicate page title.
- Missing alternative text on non-decorative imagery.
- Very long headings.
- Empty optional section.
- Navigation item pointing to a disabled page.
- Manual metric without an `as of` date.

Validation results should include site/page/section/field paths so the editor can navigate directly to each problem.

## 23. Assets

### 23.1 Asset record

```ts
type SiteAsset = {
  id: string;
  partnerId: string;
  distributorId?: string;
  siteId: string;
  kind: "image" | "logo" | "icon" | "video" | "document";
  storageKey: string;
  mimeType: string;
  byteSize: number;
  width?: number;
  height?: number;
  checksum: string;
  status: "processing" | "ready" | "rejected" | "deleted";
  metadata: Record<string, unknown>;
};
```

### 23.2 Asset rules

- Use object storage, not database blobs or base64 document fields.
- Validate MIME type, extension, signature, dimensions, and size.
- Generate responsive variants and optimized formats.
- Strip unsafe metadata where appropriate.
- Require alternative text at usage sites for meaningful images.
- Prevent cross-tenant asset references.
- Do not hard-delete assets referenced by drafts or published versions.
- Published snapshots retain stable asset references.

## 24. Navigation and links

### 24.1 Navigation model

```ts
type NavigationItem = {
  id: string;
  label: string;
  destination:
    | { type: "page"; pageId: string; anchor?: string }
    | { type: "external"; url: string }
    | { type: "action"; action: "signup" | "contact" | "login" };
  children?: NavigationItem[];
};
```

Initial release should support one nesting level at most, or no nesting if mobile UX is not ready.

Internal navigation must be generated relative to the current public origin so it works on platform and custom domains.

## 25. SEO and accessibility

### 25.1 SEO

- Site-level title template and default description.
- Page title and description.
- Canonical URL based on active primary public origin.
- Open Graph and social image settings.
- Sitemap generated from enabled indexable pages.
- Robots behavior for public, preview, and unpublished sites.
- Optional FAQ structured data from valid FAQ sections.
- Preserve page paths when the primary domain changes.

### 25.2 Accessibility

- Semantic heading hierarchy.
- Keyboard-accessible editor and public components.
- Visible focus states.
- Required alternative text for meaningful media.
- Sufficient color contrast.
- Form labels, errors, descriptions, and focus management.
- Reduced-motion support.
- Carousel controls that do not auto-advance without controls.
- Section variants tested at supported responsive breakpoints.

## 26. Slugs and public paths

### 26.1 Slug rules

- Slug is a mutable address; site UUID is identity.
- Normalize lowercase and hyphen separation server-side.
- Convert or reject unsupported Unicode according to one documented policy.
- Enforce length bounds.
- Reserve platform and application terms.
- Check availability transactionally.
- Do not change the slug automatically when the Distributor name changes.
- Require confirmation before changing a published slug.
- Preserve old slugs as redirect aliases.
- Retain released slug tombstones for a cooldown period.
- Audit reservation, activation, change, and release.

### 26.2 Slug uniqueness

If the public platform path is globally flat, Distributor slugs must be globally unique. If nested under a Partner, enforce uniqueness within the Partner. Do not leave this implicit in application logic; express it through a database constraint.

### 26.3 Aliases

```ts
type SiteSlugAlias = {
  id: string;
  siteId: string;
  slug: string;
  status: "active_redirect" | "reserved" | "tombstoned";
  createdAt: string;
  expiresAt?: string;
};
```

## 27. Public rendering

### 27.1 Rendering contract

Public rendering receives:

- Stable site identity.
- Published version identity.
- Published site snapshot.
- Resolved public-safe dynamic bindings.
- Request path and origin metadata.

The renderer does not load a draft or infer a tenant from unvalidated customer input.

### 27.2 Section rendering

- Resolve the registered renderer by type and definition version.
- Validate or migrate the section document before rendering.
- Unknown section types fail publication; they should not reach public rendering.
- Renderers must be deterministic for snapshotted content.
- Error boundaries may protect the full page, but production validation is the primary defense.

### 27.3 Caching

Cache by stable published identity:

```text
site:{siteId}
site-version:{versionId}
site-path:{siteId}:{path}
domain:{hostname}
```

Publishing invalidates the site pointer and relevant metadata/path caches. Immutable version payloads may use long-lived caching.

## 28. Persistence model

### 28.1 `sites`

```text
id                         uuid primary key
partner_id                 uuid not null
distributor_id             uuid null
site_type                  varchar not null
slug                       varchar not null
status                     varchar not null
preset_key                 varchar null
preset_version             integer null
draft_id                   uuid null
published_version_id       uuid null
publishing_policy_id       uuid null
created_at                 timestamp not null
updated_at                 timestamp not null
```

Constraints:

- Partner site has no Distributor ID.
- Distributor site has a Distributor belonging to the same Partner.
- At most one primary public site of a given type per tenant in the first release.
- Slug uniqueness follows the chosen platform URL structure.

### 28.2 `site_drafts`

```text
id                         uuid primary key
site_id                    uuid not null unique
revision                   bigint not null
schema_version             integer not null
document                   jsonb not null
based_on_version_id        uuid null
updated_by_user_id         uuid not null
created_at                 timestamp not null
updated_at                 timestamp not null
```

### 28.3 `site_versions`

```text
id                         uuid primary key
site_id                    uuid not null
version_number             integer not null
source_draft_id            uuid not null
source_draft_revision      bigint not null
schema_version             integer not null
document                   jsonb not null
created_by_user_id         uuid not null
created_at                 timestamp not null
published_at               timestamp not null
publish_reason             text null
provenance                 jsonb not null
```

Unique constraint: `(site_id, version_number)`.

### 28.4 Additional tables

- `site_assets`.
- `site_content_entries` if content is stored independently from the draft.
- `site_slug_aliases`.
- `site_domains`.
- `publishing_policies`.
- `site_review_requests`.
- `site_publication_events`.
- `audit_events`.
- `outbox_jobs`.

### 28.5 JSONB versus relational storage

Store the heterogeneous builder document in JSONB. Keep identity, tenancy, permissions, workflow, version pointers, domains, slugs, assets, and audit records relational.

## 29. Application services

Recommended commands:

- `CreateSiteFromPreset`.
- `UpdateSiteDraft`.
- `ApplySitePreset`.
- `CreatePage`.
- `UpdatePage`.
- `ReorderPages`.
- `AddSection`.
- `UpdateSection`.
- `ReorderSections`.
- `RemoveSection`.
- `UpdateSiteTheme`.
- `CreatePreviewGrant`.
- `ValidateSiteDraft`.
- `PublishSiteDraft`.
- `SubmitSiteForReview`.
- `ApproveSiteReview`.
- `RequestSiteChanges`.
- `RollbackSiteVersion`.
- `ChangeSiteSlug`.

The UI may send coarse document patches for autosave, but application services remain responsible for authorization, revision checks, normalization, and validation.

## 30. API outline

```text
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
POST   /api/v1/sites/{siteId}/review-requests/{requestId}/approve
POST   /api/v1/sites/{siteId}/review-requests/{requestId}/request-changes
POST   /api/v1/sites/{siteId}/assets
GET    /api/v1/sites/{siteId}/assets
PATCH  /api/v1/sites/{siteId}/slug
```

### 30.1 Draft update request

```json
{
  "expectedRevision": 17,
  "operations": [
    {
      "op": "replace",
      "path": "/pages/0/sections/2/content/title",
      "value": "Benefits for every member"
    }
  ]
}
```

The exact patch protocol may be JSON Patch or a typed command format. Restrict permitted paths and validate the resulting complete document.

### 30.2 Publish request

```json
{
  "expectedDraftRevision": 18,
  "idempotencyKey": "uuid",
  "reason": "Updated fall campaign content"
}
```

## 31. Authorization

Recommended permissions:

- `site.read`.
- `site.edit`.
- `site.theme.edit`.
- `site.governed_content.edit`.
- `site.preview`.
- `site.validate`.
- `site.submit`.
- `site.publish`.
- `site.review`.
- `site.rollback`.
- `site.slug.manage`.
- `site.domain.manage`.
- `site.asset.manage`.

Every authorization check includes the actor, Partner scope, optional Distributor scope, resource state, and requested operation. A site ID from the browser is never proof of access.

## 32. Audit and observability

Audit:

- Site creation and preset selection.
- Draft structural changes where operationally important.
- Theme and governed-content changes.
- Review submission and decision.
- Publish and rollback.
- Slug and domain changes.
- Asset deletion or rejection.
- Permission-sensitive preview access.

Operational metrics:

- Draft save latency and failure rate.
- Revision-conflict rate.
- Validation error frequency by rule.
- Publish success and duration.
- Cache invalidation failures.
- Public render error rate by section type/version.
- Preview creation and render failures.
- Sites with unpublished changes by age.

Logs should contain site/version/request identifiers but no preview tokens, customer form content, or provider secrets.

## 33. Schema evolution

### 33.1 Document schema version

Every draft and published document includes a top-level schema version.

### 33.2 Section definition version

Every section instance includes its definition version.

### 33.3 Migration policy

- Drafts may be migrated eagerly when opened or through a background migration.
- Published versions remain immutable.
- Renderers must support active published versions for the defined retention window.
- Removing old renderer support requires republishing or materializing a compatible archived representation.
- Migrations must be deterministic, testable, and idempotent.

## 34. Security requirements

- No arbitrary HTML, scripts, styles, iframes, or event handlers.
- Sanitize rich text on input and render.
- Validate external URLs and permitted protocols.
- Enforce tenant scope on every asset and binding.
- Rate-limit public forms and sensitive builder actions.
- Use CSRF-safe authenticated mutations.
- Exclude preview content from indexing and caches shared with public content.
- Do not expose unpublished operational data through bindings.
- Do not permit custom domains to reach admin, API, preview, or internal renderer routes.
- Use exact hostname and site resolution in future domain routing.
- Record and alert on repeated cross-tenant access failures.

## 35. Performance requirements

- Draft field edits should feel immediate locally.
- Typical autosave response target: p95 below 500 ms, excluding asset uploads.
- Builder initial load should request only the active draft and necessary registry metadata.
- Lazy-load heavy inspectors and asset libraries.
- Public sites should not ship builder code.
- Render public pages from the published snapshot and cache by version.
- Image delivery must use responsive optimized assets.
- Dynamic binding services should use bounded queries and public-safe caching.

## 36. Testing strategy

### 36.1 Unit tests

- Preset materialization.
- Slug and path normalization.
- Section schemas and defaults.
- Variant compatibility.
- Theme contrast validation.
- Field inheritance resolution.
- Data-binding scoping and filtering.
- Publish validation rules.
- Document migrations.

### 36.2 Integration tests

- Create site from preset.
- Autosave with expected revision.
- Stale revision conflict.
- Publish transaction and pointer update.
- Failed validation leaves public version unchanged.
- Rollback produces a new version.
- Moderated approval publishes the submitted revision only.
- Cross-tenant asset and binding denial.
- Slug reservation and alias creation.
- Cache invalidation outbox behavior.

### 36.3 End-to-end tests

- Distributor customizes logo, colors, copy, and images.
- Distributor adds, configures, reorders, hides, and removes sections.
- Draft preview matches the saved draft.
- Public site remains unchanged before publishing.
- Publishing updates all public pages atomically.
- Previous version can be previewed and rolled back.
- Required legal content cannot be removed.
- Signup form submits through the configured flow.
- Mobile navigation and all initial section variants are accessible.

### 36.4 Visual regression tests

Test every supported section variant across:

- Representative light and dark themes.
- Long and short content.
- Empty optional values.
- Desktop, tablet, and mobile widths.
- Logo aspect-ratio extremes.
- Minimum acceptable contrast themes.

## 37. Delivery phases

### Phase 0: Product contract

- Finalize initial Distributor pages.
- Finalize the first section catalog and variants.
- Define editable, inherited, locked, and bound fields.
- Finalize direct versus moderated publishing decision for the initial tenant cohort.
- Choose platform public URL and slug uniqueness scope.

### Phase 1: Builder foundation

- Implement shared TypeScript and runtime site-document schemas.
- Implement preset and section registries.
- Implement Distributor general preset.
- Build public renderers using the new document contract.
- Add site, draft, and version persistence.
- Add tenant-aware application services and policies.

### Phase 2: Draft editing

- Load and edit persisted Distributor drafts.
- Implement page and section structure operations.
- Implement theme and branding editor.
- Implement asset upload pipeline.
- Implement autosave, revision conflicts, and save-state UX.
- Implement content library basics.

### Phase 3: Preview and publishing

- Implement secure server-backed preview.
- Implement authoritative validation.
- Implement transactional publishing.
- Render public sites only from published versions.
- Add version history and rollback.
- Add audit and cache invalidation.

### Phase 4: Functional data and governance

- Add card, benefit, offer, campaign, eligibility, and metrics bindings.
- Add Partner-governed content and theme inheritance.
- Add required legal and attribution policies.
- Add optional Partner approval workflow.

### Phase 5: URLs and production hardening

- Add slug reservation, aliases, and redirect behavior.
- Add default domains and then custom domains using the separate domain specification.
- Complete SEO, sitemap, robots, monitoring, reconciliation, and isolation tests.
- Conduct accessibility and performance audits.

## 38. First-release acceptance criteria

- A provisioned Distributor receives a site created from the general Distributor preset.
- An authorized Distributor user can edit the site logo, colors, typography, copy, and imagery.
- The site contains Home, Card, Benefits, FAQ, Signup, and Legal page types.
- The builder exposes approximately twelve approved section types with compatible variants.
- Users can add multiple compatible section instances, reorder them, hide them, and remove non-required instances.
- Required pages and governed legal content cannot be removed outside policy.
- Changes autosave to a persisted draft with visible save state.
- A stale editor cannot overwrite a newer draft silently.
- Draft preview renders the exact saved draft without changing the public site.
- Publish validation identifies errors and navigates the user to them.
- Successful publishing creates an immutable version and updates the public site atomically.
- Failed publishing does not affect the existing public version.
- Version history identifies publisher, timestamp, source revision, and reason.
- Rollback republishes a prior snapshot as a new audited version.
- The public site renders no builder code and never reads draft state.
- Tenant isolation is enforced for sites, assets, content, bindings, previews, and publications.

## 39. Decisions required before implementation

1. Which Distributor pages are mandatory in the first preset?
2. Which exact section types and variants are included in the first release?
3. Which content fields are Partner-locked, inherited, or Distributor-owned?
4. Does the initial release use direct publishing, Partner approval, or configurable policy?
5. Are offers and campaigns dynamically resolved or snapshotted when publishing?
6. What platform public URL establishes Distributor slug uniqueness?
7. May Distributors change their public slug, or only Partner administrators?
8. Which font catalog and asset limits are supported?
9. Which accessibility issues block publishing versus produce warnings?
10. How long must historical section renderer versions remain supported?

## 40. Recommended initial decisions

- Start with one general Distributor preset.
- Require Home, Signup, and Legal; recommend Card, Benefits, and FAQ.
- Use controlled page types and no arbitrary functional pages.
- Include Hero, Program Introduction, Card Showcase, Benefits Grid, How It Works, Eligibility, Rewards/Perks, Statistics, FAQ, Signup Form, CTA Banner, Rich Content, Contact Information, and Legal Disclosure.
- Use direct publishing for trusted Distributor administrators while retaining a policy model capable of approval.
- Lock legal disclosures and network attribution; inherit selected Partner tokens; allow Distributor overrides for brand identity and editorial content.
- Snapshot editorial content and branding; dynamically resolve only explicitly public, published operational bindings.
- Use one mutable server draft with optimistic concurrency.
- Use immutable published versions and rollback-by-republication.
- Build platform paths first, then default domains, then custom domains.

## 41. Final architectural boundary

The builder is not the public site and the current UI state is not the content system. The builder is an editor for a persisted, validated site document.

```text
Builder UI
    │ edits
    ▼
Versioned working draft
    │ preview / validate
    ▼
Publish command
    │ creates
    ▼
Immutable published version
    │ rendered by
    ▼
Public Partner or Distributor site
```

This boundary provides safe drafts, predictable publishing, reproducible public output, extensible presets, structured section functionality, Distributor-specific branding, and future support for moderation and custom domains without coupling the production system to the current hardcoded prototype.
