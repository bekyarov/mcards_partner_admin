# mCards Connections, Mappings, and Job Recovery

## Ownership and boundary

- Owner: platform operations.
- Required permissions: `platform.integrations.manage` for connection,
  mapping, validation, launch, and provider-work commands;
  `platform.jobs.manage` for queue recovery.
- Local identity, organization governance, entitlement, and permission state
  remains authoritative. A successful provider probe never creates or widens
  local access.
- Persist only an `env:MCARDS_*` credential reference. Credential values may
  be resolved only by the server-side adapter and must never appear in API
  responses, logs, audit metadata, screenshots, or evidence references.

## Connection activation

1. Create a draft for the intended `uat` or `production` environment.
2. Confirm its exact hostname appears in that environment's server allowlist.
   Wildcards, paths, credentials, redirects, and cross-environment hosts are
   rejected.
3. Configure the referenced server environment variable out of band.
4. Run the connection health check. Use only its safe category, status code,
   provider correlation ID, and operator guidance.
5. Activate only after the latest health result is `healthy`. There can be at
   most one active mCards connection per environment.

Do not copy a token into a persisted field to work around a missing reference.
Do not point a production connection at a UAT or staging hostname.

## Credential rotation

1. Provision a new `env:MCARDS_*` variable without removing the current one.
2. Submit the new reference through credential rotation.
3. Rotation increments the credential version, disables the connection,
   degrades its active mappings, blocks launch readiness, and suspends affected
   live launch state.
4. Run a health check with the new reference, activate the connection, and
   revalidate every affected mapping set.
5. Re-evaluate launch readiness and explicitly restore go-live.
6. Remove the old secret only after all read-back evidence succeeds.

Retirement is allowed only for a draft or disabled connection with no active or
degraded mapping.

## Mapping validation

A mapping version must contain exactly one Distributor, at least one
distributor card, and exactly one primary distributor card. Marketer, currency,
currency provider, and gateway references are connection-scoped and optional.

Validation uses purpose-built reads:

- Distributor and Marketer detail establish reference existence and identity.
- Admin Distributor/card reference lists verify Marketer → Distributor and
  Distributor → card ancestry.
- Currency-to-card reference reads verify currency association.
- Gateway detail verifies a mapped card is syndicated to the gateway.
- Currency-provider detail verifies the provider reference; no stronger parent
  relationship is asserted because the pinned contract exposes none.

`relationship_mismatch` is a blocking result. Never override it by editing
validation state. Correct the UUIDs or provider relationship and revalidate.
Use the provider correlation ID when available. Validation records the last
attempt, last success, safe category, guidance, and per-resource checks.

## Manual provider resource work

Distributor, distributor-card, and currency creation are observable manual
work items. The application does not call undocumented provider creation
operations.

1. Create a work item against an active connection and local Distributor.
2. Perform provider work through the approved provider/operator channel.
3. Move the item through `in_progress` or `blocked` as appropriate.
4. Complete it only with the provider UUID and a non-secret evidence reference.
5. Create a new mapping version and validate the returned UUID.

Open work items block launch readiness. Completion does not automatically
create a mapping or grant access.

## Safe error categories

| Category | Operator action |
|---|---|
| `configuration` | Verify environment, exact host, and server credential reference. |
| `authentication` | Rotate/correct the credential reference and health-check. |
| `authorization` | Confirm the credential has the documented read role. |
| `not_found` | Confirm UUID and environment; do not invent a replacement. |
| `relationship_mismatch` | Correct provider ancestry or mapping references. |
| `timeout` / `unavailable` | Check provider health and retry after recovery. |
| `provider_error` | Investigate with the provider correlation ID. |
| `malformed_response` | Compare with the pinned contract and stop rollout. |
| `unexpected` | Inspect safe evidence and escalate before retrying. |

## Job recovery

- A job can have only one current lease. An unexpired processing lease must
  never be stolen or dispatched twice.
- Retryable failures use bounded exponential backoff and dead-letter at the
  configured attempt ceiling.
- A non-retryable failure dead-letters immediately.
- An expired lease is recovered to `pending` when attempts remain, otherwise
  to `dead_letter`; the abandoned attempt receives an explicit outcome.
- Manual retry is available only from `dead_letter`, requires a reason and
  idempotency key, preserves prior attempts, increments the manual-retry count,
  and extends—not resets—the attempt ceiling.

Before manual retry:

1. inspect job type, aggregate, safe payload classification, attempt history,
   last error, and lease;
2. prove no downstream side effect completed, or prove the handler's
   idempotency key makes redispatch safe;
3. correct the cause;
4. record the reason and requested additional attempt allowance;
5. verify one new claim and an authoritative downstream read-back.

Use stuck-job recovery only for expired leases. If a worker may still be
running, stop and investigate rather than forcing concurrent execution.

## Launch readiness and closure evidence

Go-live requires:

- active local Distributor, exactly one current governing Agency, and exactly
  one active Distributor owner;
- confirmed mapping association and a fresh `valid` or already `active`
  validation result;
- active, healthy connection;
- exactly one mapped Distributor and one primary card;
- no provider-write-blocking transfer reconciliation;
- no pending entitlement review;
- no open manual provider work.

Degraded mappings never satisfy go-live. Preserve the readiness run ID,
validation run ID, audit correlation ID, provider correlation IDs, mapping
version, job attempt IDs, and non-secret evidence references when closing an
incident.
