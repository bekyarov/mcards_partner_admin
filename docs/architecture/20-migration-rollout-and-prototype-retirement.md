# Migration, Rollout, and Prototype Retirement

## Status

- Status: Working architecture outline
- Primary sources: [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md), [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md)

## Purpose

Define how the fixture/localStorage prototype becomes a durable production system without a risky repository-wide rewrite or ambiguous dual sources of truth.

## Established decisions

- Migrate by vertical production slice, beginning with membership → application approval → Distributor creation → owner invitation → authenticated dashboard.
- Move files when their capability becomes production-backed; avoid a cosmetic big-bang folder restructure.
- During migration, every route or capability has one explicitly declared source of truth.
- Feature flags operate at organization/cohort level and include rollback criteria.
- Fixture data becomes explicit test/demo seeds or is discarded; it is not silently imported into production.
- Prototype role switchers, browser persistence, simulated verification, and unknown-tenant fallbacks are removed before GA.

## Migration stages per capability

```text
inventory → target schema/API → backfill/import if needed → shadow verification
→ flagged production read → production write → reconciliation → fallback removal
```

## Required controls

- Dry-run migration reports and invariant checks.
- Reversible or compensating migration steps.
- Dual-read/write only when time-boxed, observable, and owned.
- Reconciliation between old projection, new database state, and external provider state.
- Cohort metrics, support readiness, stop conditions, and rollback.
- Removal issue and deadline for every compatibility adapter.

## Deep-dive work remaining

- Inventory every fixture, localStorage key, prototype hook, fallback, and current route dependency.
- Map each item to its target module, schema, API, flag, and removal milestone.
- Define demo-tenant seeding separately from real migration.
- Define legacy global-role conversion and organization membership verification.
- Define customer/data cutover order, communication, and support plan.
- Define GA proof that no critical production path reads prototype state.
