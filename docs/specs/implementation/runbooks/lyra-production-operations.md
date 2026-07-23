# Lyra Production Operations

## Supported production surfaces

Lyra production surfaces are:

- Distributor cardholders, Cards/Payment, activity, campaigns, currency,
  round-ups, analytics, sync diagnostics, reconciliation, and exports;
- Agency transfer-aware portfolio, recent activity, bounded exports, and
  approved Marketer distribution diagnostics;
- Platform connection health, provider topology, webhook desired state,
  Agency mappings, synchronization, reconciliation, and job recovery.

All identity, governance, permissions, scopes, PII decisions, and transfer
history policies remain locally authoritative.

## Source and coverage rules

- Read-through mCards results show source operation, request evidence,
  freshness, mapped scope, and bounded coverage.
- Upstream Distributor statistics are source facts exposed through the
  provider-insights diagnostic. They are not labeled as local KPIs.
- Local analytics use the declared metric catalog and current projections from
  append-only facts.
- Empty is shown only after a successful bounded read. Provider failure,
  missing mapping, stale watermark, partial pagination, and malformed data have
  distinct degraded states and never become zero.

## Incident triage

1. Identify audience, local organization, local permission, page/API, request
   ID, operation key, connection, and mapping version.
2. Confirm local access before inspecting provider evidence.
3. Classify the failure as authorization, local mapping/lineage, provider
   transport/contract, synchronization/freshness, reconciliation, or export.
4. Use the capability runbook:
   - [mCards read adapters](mcards-read-adapters.md)
   - [Cards and Payment reads](cards-payment-reads.md)
   - [Activity, Currency, and round-up reads](activity-currency-roundup-reads.md)
   - [Provider distribution and Webhook diagnostics](provider-distribution-and-webhook-diagnostics.md)
   - [Provider sync, reconciliation, metrics, and exports](provider-sync-reconciliation-and-exports.md)
5. Stop only the affected connection/scope/surface. Do not weaken tenant or
   permission enforcement to restore visibility.

## Transfer-aware reporting

Current Distributor access follows the active local governance relationship.
Historical portfolio rows use immutable occurrence-time attribution:

- a source Agency sees old attributed history only when
  `source_retains_historical_access` is true;
- a target Agency receives pre-transfer history only when
  `target_receives_full_history` is true;
- current governance never rewrites old fact attribution;
- exports are intentionally limited to the Agency's current governed scope.

## Legacy route retirement

The raw `/api/mcards/*` auth, campaign, cardholder, card, and location proxies
were removed at L07 after modern tenant-authorized replacement APIs, executable
migrations, operation coverage, security scans, and production build evidence.
Unknown legacy paths now receive the framework's ordinary not-found response.
Do not recreate a generic provider proxy.

## Release and rollback

Before release, run executable clean and upgrade migrations, all tests,
type-check, lint, production build, implementation-document validation,
operation coverage, proxy-absence, tenant/PII/export/replay/transfer tests, and
`git diff --check`.

Rollback is capability-scoped:

- pause sync scopes and worker jobs without deleting facts;
- disable an unhealthy connection;
- retire an incorrect Agency mapping;
- leave append-only facts and audit evidence intact;
- restore UI availability only after authoritative read-back passes.

## Closure evidence

Record the commands and counts, route/operation coverage, migration ledger,
tenant/PII outcomes, degraded-state exercise, transfer-policy result, export
masking/expiry result, and remaining external contract gates. Never claim
signed webhook delivery or enable a contract-gated write.
