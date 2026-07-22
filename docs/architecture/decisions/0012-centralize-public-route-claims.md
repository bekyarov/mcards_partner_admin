# ADR 0012: Centralize Public Route Claims

- Status: Proposed
- Date: July 16, 2026
- Sources: [Data Architecture](../04-data-architecture-persistence-and-ownership.md), [Custom Domains](../../specs/custom-domains-public-sites-2026-07-15_12-32-39_EEST.md)

## Context

Storing a current slug on an organization or site and historical aliases in another table cannot prevent a new primary slug from colliding with an existing alias or tombstone. Handle release, redirect, cooldown, and reuse also need one auditable policy boundary.

## Decision

Use one `route_claims` row for each normalized value within a named namespace. The row records its current target and routing kind and remains the unique reservation through active, alias, released, cooldown, tombstone, and policy-approved reassignment states. Append every transition to `route_claim_events`.

Custom-domain hostnames remain in their domain lifecycle aggregate because verification and TLS state are materially different, but they follow the same no-cross-table-alias principle within the hostname namespace.

## Alternatives considered

- Current slug columns plus separate alias tables.
- Partial unique indexes in each resource table.
- Application-only collision checks.

## Consequences

- PostgreSQL enforces collision freedom with one unique `(namespace, normalized_value)` constraint.
- Route mutation requires a transaction, authorization, transition event, and cache invalidation.
- Namespace normalization, reserved words, cooldown, and reassignment policy must be defined before public routing ships.

