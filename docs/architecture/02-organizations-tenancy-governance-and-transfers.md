# Organizations, Tenancy, Governance, and Transfers

## Status

- Status: Working architecture outline
- Canonical source: [Distributor Transfers and Multi-Organization Membership](../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)
- Related source: [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## Purpose

Define stable Partner and Distributor identities, governance relationships, tenant ownership, access implications, transfers, and historical visibility.

## Established decisions

- `Organization` has exactly two domain types: Partner and Distributor.
- A Distributor is not permanently nested under a Partner.
- An active time-bound `governs` relationship connects a Partner to a Distributor.
- A Distributor has at most one active governing Partner.
- A transfer changes governance without changing the Distributor ID, route claim, direct memberships, or Distributor-owned data.
- Direct Distributor access survives a transfer; inherited Partner access follows the active relationship.
- Partner-owned records retain Partner ownership; Distributor-owned records store Distributor ownership only.
- Historical facts store immutable Distributor, attributed Partner, and occurrence time.
- Organization deletion is archival rather than cascading.

## Core model

```text
organizations
organization_profiles
organization_relationships
distributor_transfers
transfer_approvals
transfer_preflight_results
transfer_history_policies
```

## Transfer state model

```text
draft → requested → source_approved → target_approved
      → scheduled → executing → completed

requested/scheduled → cancelled
executing → failed
```

Execution locks the Distributor and active governance relationship, changes the relationship atomically, records immutable history, and queues entitlement, cache, notification, and integration work after commit. The initial model resolves current governance from the indexed relationship and does not maintain a duplicate current-Partner pointer.

## Tenant-resolution rules

- Distributor routes resolve a stable `route_claims` value to Distributor/site identity and never encode the current Partner.
- Partner-scoped queries resolve governance at the requested current or historical time.
- Current operational access and historical reporting access are distinct policies.
- Current Partner access to Distributor PII must not be inferred from historical attribution alone.

## Deep-dive work remaining

- Finalize table columns, exclusion/partial indexes, locks, and temporal query helpers.
- Define transfer approval authority, override rules, and scheduling windows.
- Define preflight contracts for entitlements, moderation, jobs, billing, domains, and mCards mappings.
- Finalize default and configurable historical visibility policies.
- Define cache invalidation and failure recovery after the governance transaction commits.
