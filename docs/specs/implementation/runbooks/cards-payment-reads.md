# Cards and Payment Read Operations

## Scope and ownership

- Owner: platform integrations operations.
- Applies to Cards v1 issued-card, transaction, account, and linked-bank reads,
  plus Payment v2 account and gateway discovery.
- Local identity, organization access, governance, and permissions remain
  authoritative. Provider credentials and visibility never grant access.

## Diagnostic sequence

1. Capture the operation key, local request ID, provider request ID,
   connection, mapping set, last attempt, and last success.
2. Verify the active mapping and exact connection. Check that the program is in
   the mapping and that every issued card, account, transaction, and gateway
   validates through its provider parent path.
3. Inspect provider-resource links by their complete namespace. Never compare
   or copy an identifier between `cards.*` and `payment.*` namespaces.
4. Check bounded page/window inputs and distinguish empty, partial, stale,
   throttled, malformed, timeout, and provider-error states.
5. For linked-bank detail, verify the actor has the explicit critical
   `distributor.linked_bank.read` permission. Broad admin roles do not receive
   it by default.

## Recovery

- Parent mismatch or ownership conflict: stop the affected capability, retain
  safe evidence, and reconcile against the active mapped program. Do not
  rewrite a resource link into another tenant or connection.
- Provider failure: follow the bounded read retry policy. Never represent the
  failure as an empty account or transaction list.
- Contract mismatch: preserve the operation and correlation facts, compare
  against the pinned contract, and keep the projection degraded until reviewed.
- Permission denial: correct local role or elevation state only through the
  local access workflow; provider credentials are not a workaround.

## Closure evidence

Record the namespaced resource lineage, mapping/connection IDs, permission
decision, safe request evidence, bounded coverage, authoritative read-back, and
first successful timestamp. Exclude account secrets, unrestricted PII, and raw
linked-bank payloads.
