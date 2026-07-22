# Ledger, Currency, Transactions, and Analytics

## Status

- Status: Working architecture outline
- Primary sources: [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Transfer Specification](../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md), [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md)

## Purpose

Define operational facts, balance mutations, custom-currency integration, transaction search, historical attribution, aggregates, dashboards, and exports.

## Established decisions

- mCards is authoritative for balances, balance mutations, issued-card state, and settled transaction/activity facts.
- The local transaction mirror uses stable provider transaction streams and append-only facts. Status changes, reversals, and corrections never overwrite prior facts; a replaceable current projection supports operational queries.
- Historical facts retain immutable Distributor, attributed Partner, and occurrence time so transfers do not rewrite portfolio history.
- Sensitive balance adjustments require explicit permission, validation, idempotency, audit, and separation of duties where policy requires it.
- Analytics use declared metric contracts and freshness rather than fixture calculations.
- Exports are asynchronous, scoped, expiring, and audited.

## Data paths

```text
mCards webhook/poll → deduplication → normalized fact → reconciliation
                                             ├── operational query
                                             └── aggregate refresh → dashboard/export
```

## Deep-dive work remaining

- Define per-provider fact contracts, version/event keys, ordering, correction/reversal semantics, and replay fixtures.
- Define Currency API command semantics, balance ledger entries, and reconciliation.
- Define metric catalog, dimensions, time zones, currencies, late events, and backfills.
- Define operational versus analytical stores and aggregate refresh strategy.
- Define historical access after transfer, especially PII versus aggregate visibility.
- Define export formats, limits, encryption, expiry, and delivery.
