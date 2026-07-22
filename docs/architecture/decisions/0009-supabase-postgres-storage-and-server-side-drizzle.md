# ADR 0009: Use Supabase Postgres and Storage Through Server-Side Drizzle

- Status: Proposed
- Date: July 16, 2026
- Source: [Data Architecture](../04-data-architecture-persistence-and-ownership.md)

## Context

The project already uses Better Auth, Drizzle, Postgres.js, and Supabase. Direct browser database access through Supabase would introduce a second JWT and authorization model because Better Auth sessions do not automatically populate Supabase `auth.uid()`.

## Decision

Use Supabase for managed Postgres, backups, and Storage. Access application data through authenticated server-side application services and Drizzle. Disable the Data API initially, keep application tables in non-exposed schemas, and use repository scoping plus selected RLS policies with transaction-local Better Auth request context. Use server-authorized signed Storage operations.

Use a pooled runtime connection and a separate direct/session migration connection. Drizzle is the single production migration authority.

## Alternatives considered

- Replace Better Auth with Supabase Auth.
- Maintain both Better Auth and Supabase Auth identities.
- Expose domain tables through the Data API with broad service-role access.
- Run all application traffic as the Supabase `postgres` owner.

## Consequences

- The application has one authentication and authorization model.
- Browser code cannot query domain tables directly without a future explicit API/JWT design.
- Runtime roles, transaction context, grants, RLS tests, signed Storage flows, and separate migration credentials are required.
- Supabase Realtime is deferred until a capability justifies and designs its authentication model.
