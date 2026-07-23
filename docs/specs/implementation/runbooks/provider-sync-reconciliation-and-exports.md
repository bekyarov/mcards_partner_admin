# Provider Sync, Reconciliation, Metrics, and Exports

## Scope and ownership

This runbook covers Lyra L06 transaction scopes, `updated_since` polling,
watermarks, append-only facts, current projections, reconciliation findings,
declared metrics, and bounded asynchronous CSV exports. Platform Operations
owns sync recovery. Local Analytics owners own metric interpretation and
export approval.

## Data invariants

- A sync scope is bound to one local Distributor, connection, operation,
  namespace, and provider resource.
- Cards transaction polling uses `updated_since`, a configured overlap, a
  maximum 31-day window, at most 100 rows per page, and a page-count bound.
- Replay identity is the SHA-256 of connection, operation, provider resource,
  provider event, and provider version.
- Facts are append-only. Corrections, status changes, reversals, and late
  observations append a new fact; only the current projection is replaceable.
- Distributor, occurrence-time attributed Agency, governance relationship,
  connection, provider identity, occurrence time, and source version are
  preserved on the fact.
- Metrics state their time-zone, currency, dimension, late-event, freshness,
  and bounded-coverage policies.
- CSV exports use only authorized local projections, are capped at 10,000
  rows, mask provider event identities, contain no raw payload/PII, expire
  within 24 hours, and are audited.

## Sync diagnosis

1. Locate the scope and latest run using Distributor, scope ID, or job ID.
2. Compare `last_attempt_at`, `last_success_at`, `last_failure_at`, watermark,
   lag, run status, page count, replay count, and coverage statement.
3. Use the outbox attempt record to distinguish configuration,
   authentication, throttling, malformed response, and provider availability.
4. A failed or partial run is not zero activity. Leave its prior current
   projection intact and show stale/degraded state.
5. Check that the issued-card lineage is still active on the same connection
   before retrying.

## Retry and replay

- Safe read failures may use the bounded outbox retry policy.
- Manual retry uses the existing audited job recovery workflow.
- The overlap window intentionally re-observes records. A healthy replay
  increases `replay_count` without increasing fact or projection counts.
- Do not advance a watermark after a failed run.
- An older late version may append historical evidence but cannot replace a
  newer current projection.

## Reconciliation

Periodic bounded snapshots compare provider and local current records:

- `missing`: provider record has no local current projection;
- `extra`: local current projection is absent from the bounded provider
  snapshot;
- `divergent`: identity exists on both sides but version/status/amount/currency
  differs;
- `malformed`: the provider record cannot supply required identity/version
  facts.

Record the window and its completeness before acting. A bounded provider page
cannot prove that an otherwise valid local row is globally extra.

## Export recovery

1. Confirm owner organization, audience, requested Distributor IDs, window,
   row limit, requesting user, and local export permission.
2. For Agency exports, recheck that every Distributor is currently governed;
   provider relationships are irrelevant to access.
3. Retry only a pending/processing failed job with the same aggregate.
4. Verify row count, truncation flag, coverage statement, SHA-256, masked event
   IDs, and expiry.
5. Expired artifacts are cleared and cannot be reconstructed without a new
   authorized request.

## Closure evidence

Retain scope/run/job/export IDs, request IDs, operation keys, windows,
watermarks, counts, coverage, reconciliation totals, artifact hash, expiry,
and the successful recovery read-back. Do not retain credentials, raw provider
payloads, PII, or generated CSV contents in tickets.
