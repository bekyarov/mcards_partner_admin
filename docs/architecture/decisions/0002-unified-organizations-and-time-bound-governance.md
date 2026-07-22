# ADR 0002: Use Unified Organizations and Time-Bound Governance

- Status: Accepted
- Date: July 16, 2026
- Source: [Distributor Transfers and Multi-Organization Membership](../../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)

## Context

Partners govern networks of Distributors, but a Distributor may transfer without losing its identity, team, configuration, cardholders, or history.

## Decision

Represent Partner and Distributor as stable organizations. Connect them with a time-bound `governs` relationship. A Distributor has at most one active governing Partner.

## Alternatives considered

- Permanent `partner_id` ownership on the Distributor.
- Recreating or cloning a Distributor during transfer.

## Consequences

- Routes and identities remain stable through transfer.
- Current Partner resolution becomes a temporal relationship query.
- Authorization, entitlements, jobs, and historical reporting must understand governance time.

