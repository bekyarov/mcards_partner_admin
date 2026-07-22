# ADR 0011: Use Versioned Site Documents and Pinned References

- Status: Proposed
- Date: July 16, 2026
- Sources: [Site Builder Architecture and Publishing](../../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md), [Site Builder Architecture](../08-site-builder-publishing-and-domains.md)

## Context

The builder edits ordered pages and sections as one coherent revision. Relational rows per section would complicate atomic validation and ordering, while unversioned library references could change reviewed drafts without a revision. Assets, reusable content, and operational sources still need referential integrity and impact analysis.

## Decision

Store one typed JSONB `SiteDocument` in the mutable draft and an effective immutable snapshot in each published version. Pages, sections, and items use stable IDs; array position is the sole order. Pin reusable content to immutable entry versions. Represent operational data only through typed named bindings. Extract asset, content-version, and binding usages into relational projections in the same transaction as a draft save or publication.

## Alternatives considered

- Mutable SQL rows for pages and sections.
- One opaque or unvalidated JSON document.
- References to the mutable head of a content-library entry.
- Both field-level and section-level representations of operational bindings.

## Consequences

- Draft save and publication are atomic aggregate operations with optimistic concurrency.
- JSONB cannot be queried as the only reference index; usage projections and invariant tests are mandatory.
- Library edits require explicit adoption into a new site revision.
- Published editorial content is reproducible; explicitly allowlisted dynamic operational bindings retain a documented time-varying contract.

