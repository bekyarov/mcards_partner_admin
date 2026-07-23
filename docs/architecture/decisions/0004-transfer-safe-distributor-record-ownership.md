# ADR 0004: Keep Distributor-Owned Records Independent of Current Agency

- Status: Accepted
- Date: July 16, 2026
- Source: [Distributor Transfers and Multi-Organization Membership](../../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)

## Context

Copying the current Agency ID onto every Distributor-owned record would require mass updates during a transfer and could rewrite historical meaning.

## Decision

Distributor-owned mutable state stores only the stable Distributor organization ID. Agency-owned state stores the Agency ID. Historical facts store immutable Distributor ID, attributed Agency ID, and occurrence time where Agency reporting requires attribution.

## Alternatives considered

- Copy current `agency_id` to every tenant row.
- Resolve all historical Agency attribution from the current relationship.

## Consequences

- Transfers do not rewrite Distributor-owned tables.
- Current and historical access require explicit relationship/history policies.
- Earlier site/domain schemas containing copied Agency ownership must be revised.

