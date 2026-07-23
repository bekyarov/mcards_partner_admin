# Distributor Governance Transfer

## Scope and authority

This runbook covers Distributor governance-transfer approval, scheduled
execution, local atomic failure, and post-transfer reconciliation. Local
organization IDs, governance periods, memberships, entitlement grants, and
transfer events are authoritative. No mCards resource, credential, or
relationship may determine governance.

Agency owners review their own side of a transfer. A platform administrator may
execute a documented override or close a reconciliation item. Platform support
has read-only history and diagnostics.

## Before approval

1. Confirm the source relationship is the single active governance period for
   the stable Distributor ID.
2. Confirm the target Agency is active and distinct from the source.
3. Review history-sharing policy and the requested effective time.
4. Resolve every blocking preflight result. An enabled feature with
   `requires_review` transfer treatment blocks approval.
5. At target approval, preserve the immutable execution snapshot and its hash.
   Never edit the snapshot or transfer identity.

## Execution and failure

Execution obtains the Distributor advisory lock, reruns current-governance,
target-status, entitlement, and snapshot-drift preflight, and performs the local
governance and entitlement transition in one transaction. A failure before
commit leaves the old governance period active.

Scheduled execution is driven by the idempotent transfer outbox job. After
exhausted attempts, the transfer enters `failed` with a bounded error code.
Inspect the failed attempt and current preflight, correct the dependency, and
use the platform retry command. Retry schedules a new idempotent execution job;
it does not recreate or directly edit a governance relationship.

## Post-transfer reconciliation

The source period ends and target period begins at the same instant using
half-open intervals. Direct Distributor memberships and Distributor-owned IDs
remain unchanged. Entitlement grants apply their declared treatment:

- `retain`: preserve the grant and provenance;
- `revoke`: append a revocation event;
- `inherit_from_target`: revoke the old grant and issue a target-derived grant;
- `requires_review`: move to pending review and block provider writes.

Mapping, Marketer, webhook, credential, published-configuration, provider-job,
and launch-state items receive explicit reconciliation results. Operational
mCards mappings become degraded and a live/ready launch returns to
`mapping_required` until revalidated. Provider writes remain fail-closed while
any blocking item is unresolved.

To close an item, independently perform the named recovery, read it back from
its authoritative source, then record a bounded reason and evidence reference.
Recording evidence does not itself mutate a provider.

## Diagnostics and closure evidence

Use transfer ID and request correlation ID. Inspect:

- immutable status events and approvals;
- execution snapshot/hash and latest preflight timestamps;
- source/target relationship boundary;
- entitlement events and effective projections;
- reconciliation component status and safe details;
- outbox attempts and dead-letter state;
- append-only command audit events.

Close the incident only when there is exactly one active governance period,
direct membership IDs are unchanged, all blocking reconciliation items are
resolved, the provider-write guard allows execution, and launch/mapping
read-back matches the approved target state.
