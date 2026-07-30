# Architecture Decision Records

This directory contains concise decisions that apply across multiple architecture documents.

## Status values

- Proposed: under review and not yet binding.
- Accepted: current target architecture.
- Superseded: replaced by a later ADR, which must be linked.
- Deprecated: retained for history but no longer recommended.

## ADR format

Each ADR records context, decision, alternatives, consequences, sources, and status. Feature detail remains in the numbered architecture documents and source specifications.

## Initial records

1. [0001 — Use a modular monolith](0001-use-a-modular-monolith.md)
2. [0002 — Use unified organizations and time-bound governance](0002-unified-organizations-and-time-bound-governance.md)
3. [0003 — Authorize through organization memberships](0003-organization-membership-authorization.md)
4. [0004 — Keep Distributor-owned records independent of current Agency](0004-transfer-safe-distributor-record-ownership.md)
5. [0005 — Split PostgreSQL and mCards system-of-record responsibilities](0005-postgresql-and-mcards-system-of-record-boundaries.md)
6. [0006 — Use a transactional outbox and idempotent workers](0006-transactional-outbox-and-idempotent-workers.md)
7. [0007 — Publish immutable customer-facing versions](0007-immutable-published-versions.md)
8. [0008 — Keep the root-level project layout](0008-keep-root-level-project-layout.md)
9. [0009 — Use Supabase through server-side Drizzle](0009-supabase-postgres-storage-and-server-side-drizzle.md)
10. [0010 — Use typed versioned program configurations](0010-use-typed-versioned-program-configurations.md)
11. [0011 — Use versioned site documents and pinned references](0011-use-versioned-site-documents-and-pinned-references.md)
12. [0012 — Centralize public route claims](0012-centralize-public-route-claims.md)
13. [0013 — Use versioned Distributor verticals](0013-use-versioned-distributor-verticals.md)
