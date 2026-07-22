# Site Builder, Sections, Publishing, and Domains

## Status

- Status: Proposed detailed architecture
- Canonical sources: [Site Builder Architecture and Publishing](../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md), [Custom Domains](../specs/custom-domains-public-sites-2026-07-15_12-32-39_EEST.md)
- Related sources: [Data Architecture](04-data-architecture-persistence-and-ownership.md), [Transfer Specification](../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)

## 1. Purpose

Define the complete site aggregate, page and section document model, section registry, variants, local/library content, field ownership, operational data bindings, assets, relational persistence, draft/version references, publishing, schema evolution, and public rendering.

## 2. Core persistence decision

The site builder uses a hybrid relational/document model:

```text
Relational PostgreSQL rows
  sites, drafts, versions, assets, content entries, moderation submissions,
  usage projections, route claims, domains, publication events

JSONB site document
  theme, navigation, SEO, pages, ordered section instances,
  section content, appearance, bindings, and field ownership

Versioned application code
  site capability profiles, presets, section definitions,
  content/settings schemas, variants, renderers, and migrations
```

Pages and section instances are embedded in `site_drafts.document` and `site_versions.document`. They are not separate mutable SQL rows in the first release because the builder needs one atomic revision, deterministic ordering, coherent validation, and reproducible publication.

Relational usage projections record every referenced asset, content-entry version, governed-package version, and operational binding source. This permits deletion protection, impact analysis, security checks, and indexed queries without making the JSON document the only reference index.

## 3. Site aggregate

```ts
type SiteType = "partner" | "distributor";

type Site = {
  id: string;
  ownerOrganizationId: string;
  siteType: SiteType;
  status: "draft" | "active" | "suspended" | "archived";
  presetKey?: string;
  presetVersion?: number;
  publishedVersionId?: string;
  moderationPolicyId?: string;
};
```

- `ownerOrganizationId` points to a Partner for a Partner site and a Distributor for a Distributor site.
- A Distributor site never stores the current governing Partner as ownership.
- The site UUID is identity. Public slugs, aliases, and tombstones are owned by the cross-tenant `route_claims` registry, not duplicated on the site row.
- `site_drafts.site_id` is unique, so a second draft pointer on `sites` would be a redundant source of truth. Only the published-version pointer is retained for atomic reads.
- First release permits at most one primary public site for an organization/site type.

## 4. Site document model

```ts
type SiteDocument = {
  schemaVersion: number;
  theme: SiteTheme;
  navigation: NavigationItem[];
  seo: SiteSeo;
  pages: SitePage[];
  footer: FooterConfiguration;
  fieldOwnership: FieldOwnershipEntry[];
};

type FooterConfiguration = {
  navigation: NavigationItem[];
  legalPageIds: string[];
  supportContentEntry?: { entryId: string; entryVersionId: string };
  attribution?: string;
  copyrightText?: string;
};
```

The relational site row supplies identity, ownership, site type, preset provenance, lifecycle, and version pointers; these values are not duplicated or trusted from JSONB. The document stores only renderable/editable configuration. `site_drafts.schema_version` and `site_versions.schema_version` are indexed mirrors and must equal `document.schemaVersion` through the write path and a database check where practical.

### 4.1 Page model

```ts
type SitePage = {
  id: string;
  pageType:
    | "home"
    | "card"
    | "benefits"
    | "about"
    | "faq"
    | "signup"
    | "contact"
    | "legal"
    | "content";
  name: string;
  path: string;
  enabled: boolean;
  includeInNavigation: boolean;
  navigationLabel?: string;
  seo: PageSeo;
  sections: SectionInstance[];
};
```

Page constraints:

- Exactly one Home, Signup, and Legal page in the initial Distributor preset.
- At most one page for each functional page type unless a later capability profile explicitly allows more.
- Home path is `/`; page paths are normalized and unique within the site.
- Functional behavior comes from `pageType`, not the path or editable name.
- Required pages cannot be deleted. Policy determines whether they may be disabled.
- Paths may not collide with admin, API, preview, auth, or internal-rendering prefixes.
- Array position is the only canonical rendering order. Patch operations address stable page IDs and move array elements; no second persisted `order` field can drift.

### 4.2 Navigation and SEO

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

type PageSeo = {
  title?: string;
  description?: string;
  socialImage?: AssetReference;
  indexable: boolean;
};

type SiteSeo = {
  titleTemplate?: string;
  defaultDescription?: string;
  defaultSocialImage?: AssetReference;
};
```

Initial navigation supports no nesting or one level only. Internal links resolve relative to the current public origin so they work on platform and custom domains.

## 5. Section registry model

Section behavior lives in a versioned registry shared by server validation, editor controls, and public rendering.

```ts
type SectionTypeKey =
  | "hero"
  | "program_introduction"
  | "card_showcase"
  | "app_showcase"
  | "benefits_grid"
  | "how_it_works"
  | "eligibility"
  | "rewards_perks"
  | "community_impact"
  | "statistics_proof"
  | "testimonials"
  | "logo_strip"
  | "faq"
  | "signup_form"
  | "lead_contact_form"
  | "cta_banner"
  | "rich_content"
  | "media_text"
  | "contact_information"
  | "legal_disclosure";

type SectionConstraints = {
  minInstancesPerPage?: number;
  maxInstancesPerPage?: number;
  requiredOnPageTypes?: SitePage["pageType"][];
  mutuallyExclusiveWith?: SectionTypeKey[];
  requiredCapabilities?: string[];
};

type SectionDefinition<TContent, TAppearance> = {
  type: SectionTypeKey;
  version: number;
  name: string;
  purpose: string;
  category:
    | "introduce"
    | "explain"
    | "demonstrate"
    | "prove"
    | "promote"
    | "convert"
    | "support"
    | "legal_structural";
  allowedSiteTypes: SiteType[];
  allowedPageTypes: SitePage["pageType"][];
  contentSchema: ZodSchema<TContent>;
  settingsSchema: ZodSchema<TAppearance>;
  variants: SectionVariantDefinition[];
  supportedBindings: DataBindingType[];
  defaultContent: TContent;
  defaultAppearance: TAppearance;
  constraints?: SectionConstraints;
  renderer: RegisteredSectionRenderer;
};
```

Registry identity is `(type, version)`. A definition is immutable after a published site references it. A new content contract or renderer behavior that changes compatibility requires a new definition version.

The first release keeps definitions and presets in versioned TypeScript code. Tenant content is data; renderer code is not tenant-authored. A database-managed registry is deferred unless non-engineering platform staff later need to publish definitions independently of application releases.

## 6. Section instance model

```ts
type SectionInstance<K extends SectionTypeKey = SectionTypeKey> = {
  id: string;
  type: K;
  definitionVersion: number;
  variant: string;
  enabled: boolean;
  content: SectionContentMap[K];
  bindings?: Record<string, DataBinding>;
  appearance: SectionAppearance;
};
```

- `id` is a UUID generated when a preset is materialized or a section is added.
- IDs remain stable through editing, reordering, review, publication, rollback, and analytics.
- Array position inside `page.sections` is canonical order.
- `type` and `definitionVersion` select the exact schema and renderer.
- `variant` must exist in that definition and remain compatible with current content.
- `content` is validated by the definition's `contentSchema`.
- `appearance` is validated by the definition's `settingsSchema`.
- `bindings` may contain only binding types allowed by the definition.
- Field ownership is recorded once at the document root so page, theme, and section fields share one provenance model.

### 6.1 Section variants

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

A variant changes presentation without changing the section's purpose or primary content schema. Variant changes preserve compatible content. The server rejects a change that would silently discard required or populated content.

### 6.2 Appearance

```ts
type SectionAppearance = {
  tone?: "default" | "subtle" | "brand" | "contrast" | "image";
  width?: "contained" | "wide" | "full";
  spacing?: "none" | "compact" | "normal" | "spacious";
  alignment?: "left" | "center";
  anchorId?: string;
  backgroundAsset?: AssetReference;
};
```

This is the shared appearance envelope. A definition may restrict fields or add typed settings through its registry schema. Sections use semantic theme tokens; they do not store arbitrary CSS or raw brand colors.

## 7. Shared content types

### 7.1 Local and library values

```ts
type ContentValue<T> =
  | { mode: "local"; value: T }
  | { mode: "library"; entryId: string; entryVersionId: string };
```

Only editorial fields that support reuse use `ContentValue<T>`. Simple local-only fields remain ordinary typed values. Operational data has exactly one representation: the section's named `bindings` map. This prevents a field-level bound value and a section binding from competing as sources of truth. Every section content schema determines whether local and/or library modes are accepted.

### 7.2 Assets, links, and ordered items

```ts
type AssetReference = {
  assetId: string;
  alt?: string;
  decorative?: boolean;
  crop?: "cover" | "contain";
  focalPoint?: { x: number; y: number };
};

type LinkDestination =
  | { type: "page"; pageId: string; anchor?: string }
  | { type: "action"; action: "signup" | "contact" | "login" }
  | { type: "external"; url: string };

type CallToAction = {
  id: string;
  label: string;
  destination: LinkDestination;
  style?: "primary" | "secondary" | "text";
};
```

Items inside FAQs, steps, benefits, testimonials, statistics, logos, and CTAs receive stable IDs. Reordering changes array order rather than replacing item identity.

### 7.3 Field ownership

```ts
type FieldOwnershipSource = {
  resourceType: "governed_site_package";
  resourceId: string;
  versionId: string;
  sourcePath: string;
};

type FieldOwnership =
  | { mode: "inherited"; source: FieldOwnershipSource }
  | { mode: "overridden" }
  | { mode: "locked"; source: FieldOwnershipSource };

type FieldTarget =
  | { scope: "theme"; path: string }
  | { scope: "page"; pageId: string; path: string }
  | { scope: "section"; pageId: string; sectionId: string; path: string };

type FieldOwnershipEntry = {
  target: FieldTarget;
  ownership: FieldOwnership;
};
```

- Inherited fields receive explicitly adopted values from an approved upstream version until overridden.
- Overridden fields remain Distributor-owned.
- Locked fields cannot be changed by Distributor roles.
- Published snapshots contain effective values and provenance so upstream changes never rewrite history.
- A normalized target may appear at most once. Stable page and section IDs make ownership survive reordering; `path` is a JSON Pointer relative to the target object.
- Every inherited or locked value names the immutable upstream version and source path that supplied it. Applying an approved upstream change creates a new site draft revision.

## 8. Data bindings

```ts
type DataBindingType =
  | "card_product"
  | "published_benefits"
  | "published_offers"
  | "published_campaigns"
  | "wallet_availability"
  | "eligibility_summary"
  | "public_impact_metrics"
  | "signup_flow"
  | "contact_flow";

type BindingOptions = {
  emptyState?: "hide_section" | "show_message" | "use_fallback";
};

type PublishedOfferSelection =
  | { mode: "explicit"; offerVersionIds: string[] }
  | { mode: "query"; distributorOrganizationId: string; merchantCategoryIds?: string[]; activeAt: "publish_time" | "request_time"; limit: number; sort: "priority" | "ending_soon" };

type PublishedCampaignSelection =
  | { mode: "explicit"; campaignVersionIds: string[] }
  | { mode: "query"; distributorOrganizationId: string; activeAt: "publish_time" | "request_time"; limit: number };

type DataBinding =
  | ({ type: "card_product"; configurationVersionId: string } & BindingOptions)
  | ({ type: "published_benefits"; programConfigurationVersionId: string; categoryKeys?: string[]; limit?: number; sort: "priority" | "title" } & BindingOptions)
  | ({ type: "published_offers"; selection: PublishedOfferSelection } & BindingOptions)
  | ({ type: "published_campaigns"; selection: PublishedCampaignSelection } & BindingOptions)
  | ({ type: "wallet_availability"; appConfigurationVersionId: string } & BindingOptions)
  | ({ type: "eligibility_summary"; signupFlowVersionId: string } & BindingOptions)
  | ({ type: "public_impact_metrics"; distributorOrganizationId: string; metricKeys: string[]; asOfDate?: string; limit?: number } & BindingOptions)
  | ({ type: "signup_flow"; signupFlowVersionId: string } & BindingOptions)
  | ({ type: "contact_flow"; contactFlowVersionId: string } & BindingOptions);
```

Bindings are a closed discriminated union. Each variant names its immutable or stable source explicitly and exposes only approved filter and sort fields. Arbitrary `Record<string, unknown>` filters are prohibited because they weaken validation, cache-key stability, authorization review, and backwards compatibility.

Each binding resolver declares:

- Allowed site and section types.
- Source module and authorization rule.
- Public-safe output DTO/schema.
- Whether publication snapshots the resolved data or retains a dynamic binding.
- Deterministic filtering, ordering, and maximum item count.
- Missing, empty, expired, unavailable, and provider-degraded behavior.
- Cache key, freshness, and invalidation inputs.

Bindings never expose drafts, private operational fields, raw internal IDs unless required, cardholder data, or unapproved records.

`metricKeys` come from a registered public metric catalog and resolve against analytics projections; there is no undefined generic metric-set resource. Signup and contact bindings pin immutable flow versions. An older flow version remains executable only while it is referenced by the current published site version and inside the declared compatibility/retention window.

## 9. Initial section catalog and data shape

Stable type keys below are proposed implementation keys derived from the specification.

| Type key | Main content shape | Supported bindings | Important constraints |
|---|---|---|---|
| `hero` | Eyebrow, heading, description, supporting points, primary/secondary CTA, media, trust attribution | Card product or app preview where allowed | At most one on Home; CTA destination validated |
| `program_introduction` | Heading, rich body, highlights, media | None initially | Editorial only |
| `card_showcase` | Supporting heading/copy and display options | `card_product`, `wallet_availability` | Public/preview-safe card configuration only; no cardholder data |
| `app_showcase` | Heading, feature list, screenshots, store links | Wallet/app availability where defined | Approved assets and URLs only |
| `benefits_grid` | Heading and ordered benefit items or library references | `published_benefits` | Variant min/max item limits |
| `how_it_works` | Heading and ordered step items with optional icons/links | None initially | Three to six steps |
| `eligibility` | Heading, requirements, exclusions, governed disclosure | `eligibility_summary` | Required locked language preserved |
| `rewards_perks` | Heading, fallback content, selection/filter display settings | `published_offers`, `published_campaigns`, `published_benefits` | Exclude unpublished/expired data; explicit empty state |
| `community_impact` | Narrative, allocation explanation, metric items | `public_impact_metrics` | Manual metrics require label and as-of date |
| `statistics_proof` | Ordered statistic items with source/as-of fields | `public_impact_metrics` | Variant min/max and public-safe metrics |
| `testimonials` | Ordered quote, author, role, organization, image, consent metadata | Library entries | Consent metadata required by policy |
| `logo_strip` | Ordered asset, accessible label, optional link | Library entries | Contrast and alt-label validation |
| `faq` | Ordered question/answer items | Library entries | Valid content may generate FAQ structured data |
| `signup_form` | Heading/copy, field-display settings, consent presentation, success route | `signup_flow` | One primary form on Signup page; submissions use API, not document |
| `lead_contact_form` | Heading/copy, approved field set, consent, success route | `contact_flow` | No arbitrary webhook; spam/rate-limit policy required |
| `cta_banner` | Heading, body, one or two CTAs, optional image | None initially | CTA validation and item limit |
| `rich_content` | Structured rich-text document and approved media references | Library entry where supported | No HTML/scripts/iframes; sanitize server-side |
| `media_text` | Heading, body, media, caption, placement | None initially | Alt text for meaningful media |
| `contact_information` | Support channels, address, hours, social links | Contact-profile library entry | Public-approved fields only |
| `legal_disclosure` | Legal document/reference, version, effective date, attribution | Legal library/governed source | Required instances cannot be removed; locked/inherited policy |

Each type receives its own Zod content schema under the site module. Do not implement one permissive `Record<string, unknown>` schema across all types merely because JSONB stores the serialized result.

### 9.1 Initial section content contracts

These contracts define the first logical shape. Each list item has a stable ID; every string, collection size, URL, asset, and rich-text node receives bounded Zod validation.

```ts
type RichTextDocument = {
  schemaVersion: number;
  root: Record<string, unknown>; // validated structured document; never raw HTML
};

type MediaContent = {
  asset: AssetReference;
  caption?: string;
};

type BenefitItem = {
  id: string;
  title: string;
  description?: string;
  icon?: AssetReference;
  image?: AssetReference;
  destination?: LinkDestination;
};

type StatisticItem = {
  id: string;
  value: string;
  label: string;
  sourceLabel?: string;
  asOfDate?: string;
};

type ContactProfile = {
  email?: string;
  phone?: string;
  address?: string;
  hours?: string;
  socialLinks?: Array<{ id: string; label: string; url: string }>;
};

type LegalDocumentContent = {
  title: string;
  body: RichTextDocument;
  documentVersion: string;
  effectiveDate: string;
};

type SectionContentMap = {
  hero: {
    eyebrow?: string;
    heading: string;
    description: string;
    supportingPoints: Array<{ id: string; text: string }>;
    primaryCta: CallToAction;
    secondaryCta?: CallToAction;
    media?: MediaContent;
    trustAttribution?: string;
  };

  program_introduction: {
    heading: string;
    body: ContentValue<RichTextDocument>;
    highlights: Array<{ id: string; title: string; description?: string }>;
    media?: MediaContent;
  };

  card_showcase: {
    heading?: string;
    description?: string;
    featureLabels: Array<{ id: string; label: string }>;
    supportingCta?: CallToAction;
  };

  app_showcase: {
    heading: string;
    description?: string;
    features: Array<{ id: string; title: string; description?: string }>;
    screenshots: AssetReference[];
    appStoreLinks: Array<{ id: string; store: "apple" | "google"; url: string }>;
  };

  benefits_grid: {
    heading: string;
    description?: string;
    items: ContentValue<BenefitItem[]>;
  };

  how_it_works: {
    heading: string;
    description?: string;
    steps: Array<{
      id: string;
      title: string;
      description: string;
      icon?: AssetReference;
      destination?: LinkDestination;
    }>;
  };

  eligibility: {
    heading: string;
    description?: string;
    requirements: Array<{ id: string; text: string }>;
    exclusions: Array<{ id: string; text: string }>;
    governedDisclosure?: ContentValue<RichTextDocument>;
  };

  rewards_perks: {
    heading: string;
    description?: string;
    manualFallback: BenefitItem[];
    unavailableMessage?: string;
  };

  community_impact: {
    heading: string;
    narrative: RichTextDocument;
    allocationDescription?: string;
    manualMetrics: StatisticItem[];
  };

  statistics_proof: {
    heading?: string;
    items: StatisticItem[];
  };

  testimonials: {
    heading?: string;
    items: ContentValue<Array<{
      id: string;
      quote: string;
      author: string;
      role?: string;
      organization?: string;
      image?: AssetReference;
      consentReference?: string;
    }>>;
  };

  logo_strip: {
    heading?: string;
    logos: Array<{
      id: string;
      asset: AssetReference;
      accessibleLabel: string;
      destination?: LinkDestination;
    }>;
  };

  faq: {
    heading: string;
    introduction?: string;
    items: ContentValue<Array<{
      id: string;
      question: string;
      answer: RichTextDocument;
    }>>;
  };

  signup_form: {
    heading: string;
    description?: string;
    submitLabel: string;
    successHeading: string;
    successMessage: string;
    successDestination?: LinkDestination;
  };

  lead_contact_form: {
    heading: string;
    description?: string;
    submitLabel: string;
    successMessage: string;
  };

  cta_banner: {
    heading: string;
    body?: string;
    primaryCta: CallToAction;
    secondaryCta?: CallToAction;
    image?: AssetReference;
  };

  rich_content: {
    content: ContentValue<RichTextDocument>;
  };

  media_text: {
    heading: string;
    body: RichTextDocument;
    media: MediaContent;
    mediaPlacement: "left" | "right";
  };

  contact_information: {
    heading: string;
    profile: ContentValue<ContactProfile>;
  };

  legal_disclosure: {
    document: ContentValue<LegalDocumentContent>;
    attribution?: string;
  };
};
```

The form content contracts control presentation only. Field definitions, verification, consent enforcement, submissions, spam controls, and notification routing belong to the referenced `signup_flow` or `contact_flow` application resource and its dedicated public API.

## 10. Content library

```ts
type SiteContentEntry = {
  id: string;
  siteId: string;
  entryType:
    | "contact_profile"
    | "social_links"
    | "benefit"
    | "testimonial"
    | "faq"
    | "media"
    | "legal_document"
    | "cta_destination"
    | "distributor_profile";
  name: string;
  currentVersionId?: string;
  archivedAt?: string;
};

type SiteContentEntryVersion = {
  id: string;
  entryId: string;
  versionNumber: number;
  schemaVersion: number;
  value: Record<string, unknown>;
  createdByUserId: string;
  createdAt: string;
};
```

The entry row is mutable identity and lifecycle metadata; each value is an immutable, validated version. `currentVersionId` is nullable only during transactional creation and must exist for an active entry. Draft references pin both entry and entry-version IDs. Editing a library entry creates a new version but does not silently change any draft. An explicit **adopt latest content** operation updates selected references and increments the site draft revision. Published snapshots also materialize the effective value and provenance.

Archival or version-retention is blocked while a draft or supported published version references the entry version. The builder shows every usage path before replacement or archival.

## 11. Theme model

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
    headingFont: string;
    bodyFont: string;
    scale: string;
    headingWeight: number;
    bodyWeight: number;
  };
  shape: {
    radius: "none" | "small" | "medium" | "large";
    buttonStyle: "square" | "rounded" | "pill";
    cardStyle: "flat" | "bordered" | "elevated";
  };
  spacing: { density: "compact" | "comfortable" | "spacious" };
};
```

Theme fields also support inheritance/locked metadata. Renderer components consume semantic tokens. Fonts come from an approved catalog; raw CSS and customer scripts are prohibited.

## 12. Presets and capability profiles

```ts
type SitePreset = {
  key: string;
  version: number;
  siteType: SiteType;
  name: string;
  description: string;
  vertical?: string;
  status: "draft" | "active" | "retired";
  defaultTheme: SiteTheme;
  navigation: NavigationItem[];
  pages: PagePreset[];
  allowedSectionTypes: SectionTypeKey[];
  requiredCapabilities: string[];
};

type PagePreset = Omit<SitePage, "id" | "sections"> & {
  sections: Array<{
    type: SectionTypeKey;
    definitionVersion: number;
    variant: string;
    content?: Record<string, unknown>;
  }>;
};
```

Applying a preset generates stable page/section/item UUIDs and materializes editable content. The site stores preset key/version as provenance. Updating or retiring a preset never mutates existing drafts or published versions automatically.

A site capability profile determines allowed/required page types, allowed section types, supported bindings, default preset, and available publishing policies. It replaces scattered `siteType === ...` conditions.

## 13. Draft and published document models

### 13.1 Draft

```ts
type SiteDraft = {
  id: string;
  siteId: string;
  revision: number;
  schemaVersion: number;
  document: SiteDocument;
  basedOnPublishedVersionId?: string;
  updatedByUserId: string;
  updatedAt: string;
};
```

- One draft per site.
- Updates include expected revision and fail with `409` on stale state.
- The resulting full document is normalized and validated transactionally.
- Structural operations save immediately; ordinary field changes may debounce.
- Draft content is never sourced from localStorage or a preview query string.

### 13.2 Published snapshot

```ts
type PublishedSiteSnapshot = {
  schemaVersion: number;
  siteType: SiteType;
  presetProvenance?: { key: string; version: number; appliedAt: string };
  moderationProvenance: {
    policyVersionId: string;
    submissionId?: string;
    decisionId?: string;
  };
  document: SiteDocument;
  resolvedContent: Record<string, ResolvedContentProvenance>;
  assetManifest: Array<{
    assetId: string;
    storageBucket: string;
    objectKey: string;
    objectVersion?: string;
    checksum: string;
    deliveryPath: string;
  }>;
  bindingManifest: Array<{
    pageId: string;
    sectionId: string;
    fieldPath: string;
    behavior: "snapshot" | "dynamic";
    binding: DataBinding;
    snapshotValue?: unknown;
  }>;
};

type ResolvedContentProvenance = {
  mode: "local" | "library" | "inherited" | "locked";
  sourceResourceId?: string;
  sourceVersionId?: string;
  sourcePath?: string;
};
```

At publication:

- The exact moderation-policy version and any submission/decision are recorded as provenance.
- Local, library, inherited, and locked editorial values are resolved and snapshotted.
- Asset references are validated and materialized into an immutable storage-object manifest. Public origins and signed URLs are resolved at delivery time and are not snapshot identity.
- Operational bindings snapshot by default. A dynamic binding requires an explicit registry allowlist, a public DTO, an authorization-free public resolver, bounded latency, cache/freshness behavior, and a defined degraded result.
- The exact effective document is stored in `site_versions.document`.
- A canonical serialization hash is stored in `site_versions.content_hash` for integrity checks, cache identity, and deterministic republish comparisons.
- Published versions are never updated.

Publication makes structure, editorial content, source versions, and asset identity reproducible. Allowlisted dynamic operational values may vary by request time; the snapshot records that exception and its resolver contract rather than claiming those values are immutable.

## 14. Relational reference projections

JSONB cannot provide foreign keys for every embedded asset/content/binding reference. The site service extracts usages whenever a draft is saved or a version is published.

| Table | Important columns | Purpose |
|---|---|---|
| `site_asset_usages` | site, draft XOR version, asset FK, page ID, section ID, field path | Prevent unsafe deletion and list asset usage |
| `site_content_entry_usages` | site, draft XOR version, content-entry-version FK, page ID, section ID, field path | Prevent version removal and support impact/replacement UI |
| `site_governed_package_usages` | site, draft XOR version, governed-package-version FK, page ID, section ID, field path | Protect and analyze inherited/locked upstream references |
| `site_binding_usages` | site, draft XOR version, binding type/path, reference kind, exactly one typed source FK, page ID, section ID, snapshot/dynamic | Validate scope/publication and drive invalidation |

Each usage row has a check constraint requiring exactly one of `draft_id` or `version_id`. A binding produces one usage per referenced source; typed nullable columns cover approved source classes and an exactly-one-target check prevents unchecked polymorphic IDs. Draft usages are replaced in the same transaction as a successful revision update. Published usages are immutable with their version.

## 15. Relational tables

| Table | Role |
|---|---|
| `sites` | Stable ownership, lifecycle, preset provenance, and published-version pointer |
| `site_drafts` | One optimistic-concurrency JSONB working document |
| `site_versions` | Immutable published JSONB snapshots |
| `site_assets` | Supabase Storage metadata, ownership, validation, and lifecycle |
| `site_content_entries` | Reusable content identity and lifecycle |
| `site_content_entry_versions` | Immutable validated content values |
| `governed_site_packages` | Partner-owned governed theme/content identity and lifecycle |
| `governed_site_package_drafts` | One optimistic-concurrency governed-content proposal |
| `governed_site_package_versions` | Immutable upstream values referenced by inherited/locked fields |
| `site_asset_usages` | Relational asset reference projection |
| `site_content_entry_usages` | Relational library reference projection |
| `site_governed_package_usages` | Relational governed-field reference projection |
| `site_binding_usages` | Relational operational-binding projection |
| `route_claims` | Globally coherent primary slugs, aliases, reservations, and tombstones |
| `route_claim_events` | Append-only claim, redirect, release, cooldown, and reassignment history |
| `moderation_policies` / `moderation_policy_versions` | Shared, versioned direct-versus-Partner-reviewed rules |
| `moderation_submissions` / `site_moderation_snapshots` | Shared workflow plus exact site-specific submitted revision and immutable payload |
| `site_preview_grants` | Optional nonce hash, user, site/revision, expiry, and revocation |
| `custom_domains` | Exact hostname, provider verification/TLS state, primary routing |
| `domain_events` | Append-only domain lifecycle |

## 16. Validation invariants

Validation returns page, section, item, and field paths so the editor can focus the problem.

Blocking validation includes:

- Unknown site schema version, section type, definition version, or variant.
- Required page or governed section missing.
- Duplicate/invalid/reserved page path.
- Disallowed section on the current site/page type.
- Section count, placement, or item-limit violation.
- Content or appearance schema failure.
- Broken/cross-tenant asset or pinned content-entry version.
- Invalid page, anchor, action, or external link.
- Missing signup/contact flow binding.
- Inaccessible, draft, inactive, or unsafe operational binding.
- Modified locked/governed content or missing legal version/effective date.
- Missing/stale field-ownership target, upstream version, or source path.
- Unsafe rich text or executable content.
- Required accessibility failure such as missing meaningful-image alternative text.

## 17. Schema and renderer evolution

- `SiteDocument.schemaVersion` versions the overall document.
- `SectionInstance.definitionVersion` versions each section contract.
- Draft migrations are deterministic, idempotent functions and may run eagerly on open or in a background job.
- Published versions remain immutable and are never migrated in place.
- Renderers support all published definition versions inside the declared retention window.
- Removing old renderer support requires republishing or materializing a supported archived representation first.
- Preset versioning is independent of site-document and section-definition versioning.

## 18. Publishing and moderation transaction

Publishing or approving a fixed submitted revision:

1. Authorizes the actor and locks/revision-checks the draft/review payload.
2. Validates the full effective document and capability profile.
3. Resolves inheritance, library content, assets, and bindings.
4. Creates the immutable published snapshot and usage projections.
5. Inserts `site_versions` with the next version number.
6. Updates the site's published pointer in the same transaction.
7. Inserts the accountability audit event and cache-invalidation outbox jobs; the immutable version row is the publication history.
8. Commits before external cache/domain notifications.

Failed validation or database work leaves the current published pointer unchanged. Rollback creates a new version from a prior snapshot rather than moving the pointer backward silently.

## 19. Domain and routing boundary

- Only an active verified hostname resolves to a published site.
- Unknown, pending, failed, and disabled hostnames fail closed.
- Custom hosts cannot reach admin, API, auth, preview, or cardholder-app routes.
- Exact-host resolution maps to stable site ID and published version; it never synthesizes a Distributor.
- Primary-domain changes and aliases preserve paths/query strings and invalidate routing/metadata caches.
- Provider DNS instructions remain provider-authoritative.

## 20. Remaining product decisions

- Exact first-release section variants and their stable keys.
- Whether Partner sites use the same initial catalog or a smaller capability profile.
- Exact fields that are inherited, overrideable, or locked.
- Which binding types are snapshot versus dynamic.
- Approved font catalog, asset limits, and accessibility publish blockers.
- Initial navigation nesting depth.
- Direct versus moderated publishing defaults by tenant cohort.
- Historical renderer support window.
