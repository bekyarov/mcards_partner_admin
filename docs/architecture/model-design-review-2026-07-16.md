# Staff-Plus Data and Site Model Design Review

## Status

- Review date: July 16, 2026
- Review result: **Conditionally approved after the revisions recorded below**
- Canonical models reviewed:
  - [Data Architecture, Persistence, and Ownership](04-data-architecture-persistence-and-ownership.md)
  - [Site Builder, Sections, Publishing, and Domains](08-site-builder-publishing-and-domains.md)
- Source decisions checked:
  - [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md)
  - [Site Builder Architecture and Publishing](../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md)
  - [Distributor Transfers and Multi-Organization Membership](../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)

## 1. Executive verdict

The architecture has the right macro shape: a modular monolith, stable organization identity, time-bound governance, server-side Supabase/Drizzle access, versioned customer-facing content, and explicit provider boundaries. The first proposed model was directionally sound but not yet safe to implement because several concepts had two writable representations or referenced mutable state without pinning a version.

The revised model is suitable as the logical baseline. It now follows four non-negotiable rules:

1. Every identity, relationship, ordering, and current pointer has one authority.
2. Evidence and published facts are immutable; corrections append or publish a new version.
3. Projections are explicitly rebuildable and never masquerade as historical truth.
4. JSONB is a typed aggregate boundary, not an escape hatch from relational integrity.

Approval remains conditional on resolving the launch gates in section 9 and proving the constraints with migrations and invariant tests.

## 2. Severity scale

| Severity | Meaning |
|---|---|
| P0 | Correctness, isolation, audit, or silent-publication defect that blocks implementation |
| P1 | High-cost operability or evolution defect that should be fixed before its module ships |
| P2 | Optimization or ergonomics issue that may be deferred with an explicit owner and trigger |

## 3. Findings and dispositions

| ID | Severity | Finding | Failure mode | Revision |
|---|---|---|---|---|
| M-01 | P0 | Organization and site slugs were split between root and alias tables | A primary value could collide with an alias or tombstone because PostgreSQL cannot enforce uniqueness across unrelated tables | Replaced with one durable `route_claims` namespace and append-only transition history |
| M-02 | P0 | Site library references pinned only the mutable entry ID | Editing a library entry silently changed an already-reviewed draft without changing its revision | Added immutable `site_content_entry_versions`; every draft reference pins an entry version and adoption is explicit |
| M-03 | P0 | Operational data could be represented by `ContentValue.mode = bound` and by `SectionInstance.bindings` | Resolvers, validation, caching, and publication could disagree about the authoritative binding | Removed bound content values; named section bindings are the only operational binding representation |
| M-04 | P0 | Consent and transaction rows were described as append-only while carrying mutable state/correction fields | Withdrawals, reversals, and provider corrections could overwrite the evidence needed for audit and historical reports | Introduced append-only consent events and transaction facts with current-state projections |
| M-05 | P0 | Several current pointers were not specified as same-aggregate references | A root could point to another root's version while satisfying a simple FK | Required composite same-aggregate FKs for published/current version pointers |
| M-06 | P0 | Transaction-local RLS context could be mistaken for authentication against server compromise | Any code using the runtime role can set its own GUC values | Documented the trust boundary: RLS catches missing tenant predicates; trusted policy, narrow grants, and repositories remain primary controls |
| M-07 | P1 | Program configuration used a separate root/draft/version family per configuration type | Publication, migration, moderation, and indexing behavior would drift across near-identical implementations | Consolidated into a closed, typed configuration root/draft/version store with per-type domain schemas |
| M-08 | P1 | One feature row pinned one entitlement even though multiple grants may contribute | Transfers, platform grants, and Partner grants could produce arbitrary or lossy provenance | Separated immutable grants, effective entitlement projections, contributing-source rows, and typed effective limits |
| M-09 | P1 | Site root, document, and page structures duplicated draft pointers, site type, preset, and ordering | Concurrent or partial writes could leave contradictory state | Removed the redundant draft pointer, mutable-document site metadata, and numeric page order |
| M-10 | P1 | Field ownership existed only as section-local path metadata | Theme/page inheritance needed a second model and reorder-sensitive paths were hard to validate | Added one root-level ownership list keyed by stable page/section IDs and relative JSON pointers |
| M-11 | P1 | Bindings allowed arbitrary filters and sort fields | Cache keys and authorization behavior could change without a schema/version change | Replaced the generic binding object with a closed discriminated union |
| M-12 | P1 | Published asset identity included a `publicUrl` | Domain/CDN changes would make URL look like content identity and impair portability | Snapshot immutable storage identity, object version/checksum, and delivery path; resolve origin at delivery |
| M-13 | P1 | “Reproducible publication” included unrestricted dynamic bindings | Live operational values can vary even when the published version is unchanged | Snapshot by default; allow dynamic resolvers only through an explicit public, cached, degraded-mode contract |
| M-14 | P1 | Outbox, webhook, idempotency, and notification envelopes were broad JSON/body holders | Retried work could become a durable copy of PII, tokens, or unbounded payloads | Made envelopes versioned, bounded, reference-oriented, schema-owned, and retention-limited |
| M-15 | P1 | Custom role templates were modeled before assignment and ownership semantics were defined | Tenant role keys, privilege ceilings, and role copying would be ambiguous | Ship platform-managed roles first; retain owner-aware schema compatibility for a later custom-role design |
| M-16 | P2 | Current governing Partner was cached on the Distributor profile | Transfer writes could leave the cache inconsistent with temporal governance | Removed the cache until profiling demonstrates a material query need |
| M-17 | P2 | Generic publication events duplicated immutable versions and audit | Multiple histories would drift and complicate incident reconstruction | Version rows own published state; audit owns accountability; workflow rows own moderation state |
| M-18 | P1 | The site contract exposed published offers but the persistence catalog had no offer authority | Site implementation would invent an integration-time model or bind directly to provider-shaped campaign data | Added versioned offer/perk aggregates, typed eligibility references, campaign-to-offer-version joins, and version-aware site selection |
| M-19 | P0 | Signup/contact bindings and a generic metric-set ID had no declared aggregate owner | Public forms could accept fields or consent policy unrelated to the reviewed site, and metric resolution had no enforceable source | Added immutable signup/contact-flow versions with submission provenance; public metrics use registered keys over analytics projections |
| M-20 | P0 | Inherited/locked site fields named abstract Partner sources with no versioned authority | Upstream changes could not be pinned, reviewed, referenced by FK, or reproduced | Added Partner-owned governed-site package drafts/versions and a relational usage projection |
| M-21 | P1 | Site publishing policy/review tables duplicated cross-resource moderation policy/submission tables | Policy and approval states could disagree for the same publication | Retained one versioned moderation policy/workflow and added a typed site snapshot child keyed by submission |

## 4. Canonical source-of-truth matrix

| Concern | Authoritative model | Derived or historical companion |
|---|---|---|
| Partner/Distributor identity | `organizations` | Type-specific profile row |
| Current governance | `organization_relationships` at transaction time | Transfer workflow and immutable historical attribution |
| Public handle or alias | `route_claims` | `route_claim_events` |
| Direct user access | Current `organization_memberships` plus role/scope joins | Audit and access reviews |
| Feature rights | `entitlement_grants` | `effective_entitlements`, sources, and limits projections |
| Distributor selection | `distributor_features` | Effective entitlement validation |
| Program configuration | `program_configurations` | One draft and immutable versions |
| Site identity/lifecycle | `sites` | Route claims and domains |
| Editable site content | Unique `site_drafts` row | Reference-usage projections |
| Public site content | `sites.published_version_id` to immutable `site_versions` | Audit and outbox invalidation |
| Reusable editorial content | `site_content_entries` identity plus pinned immutable version | Current-version pointer and usage projection |
| Operational section data | Named typed section bindings | Snapshot/dynamic binding manifest |
| Offer/perk value and eligibility | `offers` plus immutable `offer_versions` | Typed reference usages and provider mapping |
| Campaign audience/message/schedule | `campaigns` plus immutable `campaign_versions` | Pinned offer versions, deliveries, and status events |
| Public signup behavior | `signup_flows` plus immutable versions | Enrollment source provenance and verification/consent evidence |
| Public lead/contact behavior | `contact_flows` plus immutable versions | Lead submission, contact, consent, and transactional notification records |
| Partner-governed site values | `governed_site_packages` plus immutable versions | Stable-ID/path ownership metadata and site usage projections |
| Publication approval | Versioned `moderation_policies` and `moderation_submissions` | Module-owned immutable submission snapshot and append-only decisions |
| Consent evidence | Append-only consent events | Effective consent projections |
| Provider transaction history | `transaction_streams` plus immutable `transaction_facts` | `transaction_current` and analytics projections |
| External work intent | Transactional `outbox_jobs` | Attempts, provider events, and reconciliation state |

## 5. Aggregate and transaction boundaries

### 5.1 Site draft save

One database transaction must:

1. Lock or compare-and-swap the site draft revision.
2. Normalize and validate the entire typed document.
3. Validate pinned content versions, assets, field-ownership targets, and typed bindings in tenant scope.
4. Replace draft usage projections.
5. Increment the revision and commit.

If any projection cannot be extracted, the document write fails. Projections are not eventually consistent with the draft.

### 5.2 Site publication

One database transaction validates a fixed revision, resolves editorial values and approved bindings, inserts the immutable version and usages, advances the same-site published pointer, writes audit, and enqueues invalidation. External cache or domain calls occur only after commit. Rollback republishes a prior snapshot as a new version.

### 5.3 Transaction ingestion

One database transaction deduplicates the provider event, creates or resolves the transaction stream, inserts an immutable fact, and advances `transaction_current` only if the provider-specific ordering resolver says the fact wins. Reconciliation can rebuild the pointer from facts.

### 5.4 Governance transfer

Transfer completion locks the Distributor and relevant governance rows, closes the old half-open interval, opens the new interval without overlap, applies explicit history/entitlement policy, writes audit, and enqueues provider work. Distributor-owned records are not reparented.

### 5.5 Route-claim transition

Claim, alias, release, cooldown, tombstone, or reassignment locks the unique route-claim row, verifies namespace/target rules, updates its current routing state, appends a transition event, and enqueues cache invalidation atomically.

## 6. PostgreSQL and Drizzle enforcement requirements

Ordinary keys, checks, and indexes belong in Drizzle schema declarations. Reviewed custom SQL migrations are required where clarity or capability demands it:

- GiST exclusion constraints for non-overlapping governance and membership intervals.
- Composite same-root foreign keys for version pointers.
- Partial unique indexes for pending/current resources.
- Exactly-one-target checks for typed reference projections.
- RLS helpers, policies, grants, safe `search_path`, and forced RLS.
- Insert-only grants or immutable-row triggers for facts, published versions, and audit.
- Security-invoker views and any projection-refresh functions.

Every custom constraint needs a positive migration test and at least one negative test that proves an invalid cross-tenant, overlapping, cross-aggregate, or mutation case fails in PostgreSQL—not only in TypeScript.

## 7. Scale and operability review

- Tenant-leading indexes and keyset pagination are correct defaults.
- Avoid speculative table partitioning. Add it only after retention volume, vacuum pressure, or query plans justify the operational cost.
- Do not add a current-Partner cache until measured query cost justifies maintaining it transactionally.
- JSONB documents need schema version, bounded size, Zod validation, and preferably a canonical content hash on immutable versions.
- High-volume facts need provider identity, occurrence time, receipt time, and deterministic late-event ordering.
- Projections need owner, freshness timestamp/watermark, resolver version, replay procedure, and mismatch metric.
- Every queue needs lease recovery, bounded retries, dead-letter handling, idempotency, and age/error SLOs.

## 8. Explicitly rejected alternatives

- One mutable “published” row.
- A SQL row per site section in the initial builder.
- One giant tenant JSON document containing relationships and operational state.
- One independent table family for every structurally identical configuration type.
- Generic `resource_type/resource_id` references in core domain tables where a real FK is possible.
- Copied current Partner ownership on Distributor records.
- Browser-to-database domain access with a second authentication model.
- Treating RLS session variables as proof that server code is trustworthy.

## 9. Launch gates and open decisions

These do not require changing the overall topology, but the owning module cannot ship without them:

| Gate | Owner | Required decision or proof |
|---|---|---|
| Entitlement resolution | Program configuration | Precedence, deny semantics, limit merge, validity, transfer behavior, and deterministic algorithm version |
| Provider transaction ordering | Ledger/integrations | Per-provider sequence/version rules, correction/reversal semantics, and replay fixtures |
| Dynamic site bindings | Sites/program modules | Initial allowlist, DTO, cache key, freshness, timeout, degraded output, and privacy review |
| Field ownership | Sites/governance | Exact inheritable and lockable fields, upstream source identity/version, and override transition rules |
| Route lifecycle | Organizations/sites | Namespace inventory, normalization, reserved words, redirect behavior, cooldown, and reassignment authorization |
| Custom roles | Identity/access | Explicitly remain disabled or complete permission-ceiling and owner/lifecycle design |
| Retention | Security/legal/module owners | Durations for facts, consent evidence, webhooks, idempotency, audit, assets, versions, imports, and exports |
| Constraint verification | Data/platform | Empty-to-current migration, negative invariant suite, RLS matrix, and restore rehearsal |

## 10. Final recommendation

Proceed with schema implementation in vertical slices, beginning with organizations/governance/access and the application-approval transaction. Do not generate the entire catalog as one migration. For each slice, implement the aggregate, constraints, repository policy, audit/outbox boundary, seeds, negative tenant tests, and replay/reconciliation story before adding the next module.
