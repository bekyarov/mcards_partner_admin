# ADR 0010: Use Typed Versioned Program Configurations

- Status: Proposed
- Date: July 16, 2026
- Source: [Data Architecture](../04-data-architecture-persistence-and-ownership.md)

## Context

Brand, card-product, app, benefit-program, and currency configuration all require stable identity, optimistic drafts, immutable published versions, moderation, migration, and impact analysis. A separate root/draft/version table family for every type would duplicate infrastructure and allow publication semantics to drift.

## Decision

Use `program_configurations`, `program_configuration_drafts`, and `program_configuration_versions` with a closed configuration-type discriminator. Each type has a module-owned domain object and Zod schema. Extract integrity-sensitive references into typed relational rows with real foreign keys.

This is a typed aggregate store, not EAV: the allowed types are closed, the document contract is selected by the root type, and core relationships and query dimensions remain relational.

## Alternatives considered

- A separate root/draft/version table family per configuration type.
- One untyped JSON configuration table accepting arbitrary keys.
- Fully normalized relational columns for every versioned document field.

## Consequences

- Publication, moderation, concurrency, migration, and history infrastructure is shared.
- Type-specific repositories still expose typed domain APIs rather than a generic JSON CRUD service.
- Cross-row type/pointer invariants and reference extraction require explicit constraints and tests.
- A configuration type with materially different lifecycle or scale may later earn a dedicated aggregate through a migration.

