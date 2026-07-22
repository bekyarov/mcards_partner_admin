# ADR 0008: Keep the Root-Level Project Layout

- Status: Proposed
- Date: July 16, 2026
- Source: [Architecture Documentation Map](../README.md)

## Context

The current Next.js project already uses root-level `app`, `components`, and `lib`. The target needs stronger module boundaries, but moving every file under `src/` would create broad churn without enforcing those boundaries.

## Decision

Keep root-level `app/` and introduce root-level `modules/`, `platform/`, `integrations/`, `db/`, `workers/`, and `tests/`. Migrate capabilities incrementally as they become production-backed.

## Alternatives considered

- Move the entire project under `src/` immediately.
- Retain the current broad `lib/` and feature-mixed `components/` layout.

## Consequences

- Git history and active routes experience less churn.
- Architecture enforcement must come from directory responsibility and import rules, not a `src/` boundary.
- Existing broad folders are retired gradually rather than renamed wholesale.
