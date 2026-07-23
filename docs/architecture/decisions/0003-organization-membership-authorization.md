# ADR 0003: Authorize Through Organization Memberships

- Status: Accepted
- Date: July 16, 2026
- Sources: [Backend Architecture](../../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Transfer and Membership Specification](../../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)

## Context

One user may administer multiple Agencies and Distributors with different responsibilities. A global role cannot express organization scope, selected Distributor access, or transfer-safe direct membership.

## Decision

Attach role templates and access scopes to organization memberships. Recompute authorization from the current membership, governance relationship, permissions, entitlements, and resource policy on protected requests.

## Alternatives considered

- Global `users.role` authorization.
- Storing one selected role permanently in the session.

## Consequences

- Users can switch organizations without duplicate identities.
- Direct and inherited access remain distinguishable and auditable.
- Request context and membership indexes become critical infrastructure.

