# Provider Degraded Mode

## Trigger

Use this runbook when an mCards request times out, returns elevated errors, violates its response contract, reaches a local circuit/stop condition, or produces materially stale projections.

## Immediate actions

1. Identify the environment, connection, API family, local organization, mapped parent, operation key, correlation ID, and last successful request.
2. Do not expose credentials, raw PII, or an unredacted provider response.
3. Disable affected provider commands through their server-side feature flag when the failure could produce ambiguity or duplicates.
4. Keep local identity, governance, drafts, sites, applications, audit, help, and support available.
5. Mark provider-backed state stale or unavailable; never replace an error with an empty collection or zero balance.
6. Inspect connection health, allowed host, credential reference resolution, mapping state, timeout/rate-limit category, sync cursor, and recent job attempts.
7. Use an authoritative mapped read to reconcile when service recovers.

## Recovery

- Reads may resume after contract-valid successful probes and acceptable error/latency signals.
- Commands resume only after outstanding ambiguous operations are reconciled.
- Replay only operations whose retry class explicitly permits it.
- Record incident window, affected mappings, freshness impact, reconciliation result, flag changes, and follow-up.

## Stop conditions

- cross-tenant or cross-connection data;
- credential or PII exposure;
- unexplained mutation;
- duplicate external effect;
- incorrect money units or balance;
- contract-invalid response that could be misinterpreted.
