# 0013 — Use versioned Distributor verticals

- Status: Accepted
- Date: 2026-07-30

## Context

The Distributor prototype represented Retail, Hospitality, Membership,
Nonprofit, Celebrity, Church, School, and Sports Team as a closed TypeScript
union. The production architecture retained only a nullable free-text
`distributor_profiles.vertical` field. That field could not safely drive
terminology or user experience, and adding a new value required a code
deployment.

Verticals affect Lyra presentation and recommended setup, but they do not own
provider data, entitlements, published program configuration, or sites.

## Decision

Use a platform-owned, typed, versioned vertical catalog:

- `vertical_catalog` owns stable keys, lifecycle state, and the current
  published version.
- `vertical_versions` stores schema-validated definitions. Published versions
  are immutable.
- Every Distributor profile pins both a vertical key and a published version
  ID.
- New and updated definitions move through draft and publish states.
  Publication changes the catalog default but never silently changes existing
  Distributor assignments.
- Rollout is a separate permissioned, idempotent, audited operation.
- Retirement prevents new assignments while existing pinned assignments
  remain renderable.

A definition may control presentation metadata, terminology, semantic
navigation labels, bounded experience-profile keys, and references to
registered recommendations. It may not contain arbitrary React component
names, routes, permissions, provider identifiers, or executable behavior.

The effective experience follows this ownership order:

1. Product code defines supported capabilities and renderers.
2. The pinned vertical version supplies defaults and selects supported
   experience profiles.
3. Distributor-owned published configuration may customize allowed fields.
4. Entitlements and permissions independently determine whether a capability
   is available.

mCards remains authoritative for provider-side Distributor and card-program
data. A Lyra vertical is local experience metadata and is never inferred from
or written back to the provider.

## Consequences

- The prototype experiences can be reproduced without hard-coded
  type-conditionals.
- New vertical catalog entries and copy changes do not require schema changes.
- Existing Distributors remain stable when a catalog definition changes.
- Schema evolution requires a new parser version and migration path.
- New experience-profile keys still require product code, tests, and a normal
  deployment; catalog data cannot introduce executable behavior.
