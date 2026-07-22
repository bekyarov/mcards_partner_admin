# ADR 0005: Split PostgreSQL and mCards System-of-Record Responsibilities

- Status: Accepted
- Date: July 16, 2026
- Source: [Backend Architecture](../../specs/backend-architecture-2026-07-15_11-13-12_EEST.md)

## Context

The Network Builder owns configuration and workflow, while mCards already owns operational card and financial facts. Allowing both systems to mutate the same resource independently would create drift.

## Decision

Use PostgreSQL for organizations, access, workflow, configuration, publication, moderation, engagement intent, mappings, audit, and jobs. Treat mCards as authoritative for issued-card operational state, balances, balance mutations, and settled activity. Document one owner for every ambiguous lifecycle.

## Alternatives considered

- Make PostgreSQL authoritative for all mCards resources.
- Treat mCards as the source for Network Builder drafts and workflow.

## Consequences

- External mappings, webhooks, freshness, reconciliation, and degraded modes are required.
- Provider calls stay server-side.
- Campaign and similar hybrid lifecycles require explicit publication ownership rules.

