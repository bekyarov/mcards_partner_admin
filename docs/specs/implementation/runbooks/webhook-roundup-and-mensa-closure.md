# Webhook, Round-Up, and Mensa Closure

## Scope and ownership

This runbook covers Mensa M06 Webhooks v2 subscription desired state and CRUD,
D10-gated delivery processing, D14-gated round-up intent, and the cumulative
Mensa provider-write audit. Platform Integrations owns webhook registration,
secret references, rollout, reconciliation, and recovery. Finance owns D14.
Security owns secret-manager policy and any future signed-delivery contract.

Stop webhook mutations with `mcards.commands.webhook_subscriptions`. There is
no delivery-processing flag path while D10 is unresolved. Round-up writes have
no dispatcher even if `mcards.commands.roundups` is configured.

## Webhook prerequisites and safe data

- The actor has `platform.integrations.manage`.
- The connection is active and has Webhooks read/write capabilities.
- The event type is both in the pinned create vocabulary and the connection's
  runtime `supported_event_types`.
- The callback is public HTTPS without embedded credentials or a local/private
  host.
- Basic Auth and HMAC use separate server-side secret references.

Persist and communicate subscription/version/command IDs, connection,
provider webhook UUID, callback URL, event type, status, content hash, secret
reference names, and request IDs. Never persist or expose resolved Basic Auth
or HMAC values. Provider responses are projected through a schema that strips
secret fields.

## CRUD, idempotency, and read-back

Every create/update/delete captures an immutable desired-state version and
one-attempt command. Update/delete require the current optimistic revision and
a reconciled provider UUID.

- Create/update read the exact webhook after the write and compare URL, name,
  originator, status, and event type.
- Delete reads the exact UUID; an authoritative provider 404 is the matching
  result.
- Reusing an idempotency key with the same input returns the original command.
  Different input fails closed.
- No mutation is automatically retried after timeout.

On ambiguity, inspect the provider webhook by UUID or bounded list. Record
manual matched/divergent evidence through the shared recovery API. A manually
matched create requires the provider UUID. Matched recovery advances the local
subscription status; divergence leaves it `ambiguous`. Do not edit immutable
versions or command history.

## D10 delivery boundary

Subscription CRUD does not imply delivery support. No inbound mCards webhook
route exists. Do not add one until the signed envelope, canonical bytes,
signature headers/algorithm, timestamp/replay window, retry/ordering,
subscriber response, rotation overlap, and dead-letter contracts are approved.
Reject any proposal to process unsigned payloads or infer a signature scheme.

## D14 round-up boundary

Lyra reads remain available. M06 can record mapped program- or card-scoped
intent with `accountingPolicyState: unresolved`. The runtime registers no
round-up write operation. Do not publish until accounting-position ownership,
fees, precision, caps, failure/reversal, idempotency, and lookup semantics are
approved.

## Mensa audit and closure

Run the cumulative command inventory test. Every registered Mensa write must
have a phase, server flag, authoritative read-back, ambiguity recovery,
dispatcher state, and existing runbook. The audit must also prove that Currency
restriction, round-up, and webhook-delivery mutation paths are absent.

Close an incident or release with command/version IDs, zero-or-one dispatch
evidence, supported-event observation, redacted secret-reference evidence,
authoritative read-back/manual reconciliation, final local/provider state,
flag/cohort, migration/test results, and confirmation that D10/D13/D14 paths
remained unreachable.
