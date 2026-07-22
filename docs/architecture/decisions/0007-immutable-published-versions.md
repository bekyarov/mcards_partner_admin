# ADR 0007: Publish Immutable Customer-Facing Versions

- Status: Accepted
- Date: July 16, 2026
- Source: [Site Builder Architecture and Publishing](../../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md)

## Context

Public output must not change while an administrator edits a draft, and moderation, rollback, caching, and audit require reproducible content.

## Decision

Maintain one mutable versioned draft. Publishing validates an exact revision and creates an immutable snapshot. Public rendering uses only the published pointer. Rollback republishes a previous snapshot as a new version.

## Alternatives considered

- Render public pages directly from the working draft.
- Overwrite one mutable published record.

## Consequences

- Failed publishing leaves the current public version unchanged.
- Storage and renderers must support retained schema versions.
- Preview, cache invalidation, moderation, and version history become explicit workflows.

