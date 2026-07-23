# Activity, Currency, and Round-up Reads

## Scope

This runbook covers mapped Distributor transactions, locations, terminals,
merchant categories, provider campaign activity, Currency v2 resources,
balances/restrictions, and read-only round-up state.

## Diagnosis

1. Identify the local Distributor, active mapping set, connection, operation
   key, request IDs, bounded page, and requested time window.
2. Confirm transaction/location/campaign calls carry a server-resolved mapped
   Distributor or program identifier. Confirm Currency calls validate currency
   ↔ program association and issued-card ancestry.
3. Distinguish a successful empty page from partial coverage, stale data,
   throttling, timeout, malformed response, or provider error.
4. Check signs and units: transaction and balance amounts are decimal strings;
   round-up monetary fields ending in `_cents` are minor units. Never infer a
   currency for a missing/unknown currency code.
5. Round-up state is read-only in Lyra. Configuration commands remain disabled.

## Recovery and closure

- Reject windows over 93 days and pages over 100 records; split operator
  investigations into bounded requests.
- On ancestry mismatch, stop the surface and reconcile the active mapping. Do
  not expose the provider-visible child.
- On partial/provider failure, retain source, scope, request evidence, and
  coverage text. Never replace the result with zero activity.
- Close with the mapping/connection IDs, operation and request IDs, exact
  window/page, safe error or first-success time, and authoritative read-back.
