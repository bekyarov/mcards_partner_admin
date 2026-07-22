# ADR 0004: Keep Distributor-Owned Records Independent of Current Partner

- Status: Accepted
- Date: July 16, 2026
- Source: [Distributor Transfers and Multi-Organization Membership](../../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)

## Context

Copying the current Partner ID onto every Distributor-owned record would require mass updates during a transfer and could rewrite historical meaning.

## Decision

Distributor-owned mutable state stores only the stable Distributor organization ID. Partner-owned state stores the Partner ID. Historical facts store immutable Distributor ID, attributed Partner ID, and occurrence time where Partner reporting requires attribution.

## Alternatives considered

- Copy current `partner_id` to every tenant row.
- Resolve all historical Partner attribution from the current relationship.

## Consequences

- Transfers do not rewrite Distributor-owned tables.
- Current and historical access require explicit relationship/history policies.
- Earlier site/domain schemas containing copied Partner ownership must be revised.

